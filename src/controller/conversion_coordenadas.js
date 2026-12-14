//aca llamamos las clases para poder trabajar con ellas de manera global

const elipsoide_referencia = require("../class/elipsoide_referencia");
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas");
const coord_planas = require("../class/coord_planas");
const coord_curvilineas = require("../class/coord_curvilineas");
const conexion = require('../db/conexion');
const coord_geocentricas = require("../class/coord_geocentricas");
const origen = require("../class/origen.js");
const { esIdUsuario, obtenerOrigenUsuario } = require('./origen_cartesiano_usuario.js');

function coeficientesArcoMeridiano(elip) {
    const TN = (elip.a - elip.b) / (elip.a + elip.b);

    return {
        A0: 1 - TN + (5 * (Math.pow(TN, 2) - Math.pow(TN, 3)) / 4) + (81 * (Math.pow(TN, 4) - Math.pow(TN, 5)) / 64),
        A2: 3 * (TN - Math.pow(TN, 2) + 7 * (Math.pow(TN, 3) - Math.pow(TN, 4)) / 8 + 55 * Math.pow(TN, 5) / 64) / 2,
        A4: 15 * ((Math.pow(TN, 2) - Math.pow(TN, 3)) / 16 + (3 * (Math.pow(TN, 4) - Math.pow(TN, 5))) / 64),
        A6: 35 * ((Math.pow(TN, 3) - (Math.pow(TN, 4))) / 48 + (11 * Math.pow(TN, 5)) / 768),
        A8: -315 * (Math.pow(TN, 4) - Math.pow(TN, 5)) / 512
    };
}

function calcularArcoMeridiano(phi, elip, coef) {
    return elip.a * (coef.A0 * phi
        - coef.A2 * Math.sin(2 * phi)
        + coef.A4 * Math.sin(4 * phi)
        - coef.A6 * Math.sin(6 * phi)
        + coef.A8 * Math.sin(8 * phi));
}

function calcularPlanasRaw(c_c, origen, elip) {
    const coef = coeficientesArcoMeridiano(elip);
    const phi = (c_c.phi - origen.latitud) * Math.PI / 180;
    const lambda = c_c.lambda * Math.PI / 180;
    const lambda0 = origen.longitud * Math.PI / 180;

    const SP = Math.sin(phi);
    const CP = Math.cos(phi);
    const TP = Math.tan(phi);
    const T = TP * TP;
    const C = elip.es2 * (CP * CP);
    const D_lambda = lambda - lambda0;
    const N = elip.a / Math.sqrt(1 - elip.e2 * Math.pow(SP, 2));
    const M = calcularArcoMeridiano(phi, elip, coef);
    const A = CP * D_lambda;

    const E1 = A;
    const E2 = (Math.pow(A, 3) / 6) * (1 - T + C);
    const E3 = (Math.pow(A, 5) / 120) * (
        5 - 18 * T + T * T + 14 * C - 58 * T * C
        + 13 * C * C + 4 * C * C * C - 64 * T * C * C - 24 * T * C * C * C
    );
    const E4 = (Math.pow(A, 7) / 5040) * (61 - 479 * T + 179 * T * T - T * T * T);
    const este = origen.falso_este + origen.k * N * (E1 + E2 + E3 + E4);

    const N1 = (Math.pow(A, 2) / 2) * TP;
    const N2 = (Math.pow(A, 4) / 24) * TP * (5 - T + 9 * C + 4 * C * C);
    const N3 = (Math.pow(A, 6) / 720) * TP * (
        61 - 58 * T + T * T + 270 * C - 330 * T * C
        + 459 * C * C + 324 * C * C * C - 680 * T * C * C
        + 88 * C * C * C * C - 600 * T * C * C * C - 192 * T * C * C * C * C
    );
    const N4 = (Math.pow(A, 8) / 40320) * TP * (1385 - 3111 * T + 543 * T * T - T * T * T);
    const norte = origen.falso_norte + origen.k * (M + N * (N1 + N2 + N3 + N4));

    return { norte, este, h: c_c.h };
}

function refinarInversaPlanaConDirecta(phiDeg, lambdaDeg, cp, origen, elip) {
    let phi = phiDeg;
    let lambda = lambdaDeg;
    const paso = 1e-8;

    for (let i = 0; i < 6; i++) {
        const base = calcularPlanasRaw(new coord_curvilineas(phi, lambda, cp.h), origen, elip);
        const rN = base.norte - cp.norte;
        const rE = base.este - cp.este;

        if (Math.max(Math.abs(rN), Math.abs(rE)) < 1e-8) {
            break;
        }

        const latMas = calcularPlanasRaw(new coord_curvilineas(phi + paso, lambda, cp.h), origen, elip);
        const lonMas = calcularPlanasRaw(new coord_curvilineas(phi, lambda + paso, cp.h), origen, elip);

        const j11 = (latMas.norte - base.norte) / paso;
        const j12 = (lonMas.norte - base.norte) / paso;
        const j21 = (latMas.este - base.este) / paso;
        const j22 = (lonMas.este - base.este) / paso;
        const det = j11 * j22 - j12 * j21;

        if (!Number.isFinite(det) || Math.abs(det) < 1e-12) {
            break;
        }

        const dPhi = (j22 * rN - j12 * rE) / det;
        const dLambda = (-j21 * rN + j11 * rE) / det;

        if (!Number.isFinite(dPhi) || !Number.isFinite(dLambda) || Math.max(Math.abs(dPhi), Math.abs(dLambda)) > 1) {
            break;
        }

        phi -= dPhi;
        lambda -= dLambda;
    }

    return { phi, lambda };
}

const CORRECCION_ESTE_COMPAT_CALGEO15_M = 0.0025031883269548416;

function esOrigenUtm(origen) {
    return origen
        && /^\d{1,2}[NS]$/i.test(String(origen.nombre || '').trim())
        && Math.abs(Number(origen.k) - 0.9996) < 1e-12
        && Math.abs(Number(origen.falso_este) - 500000) < 1e-9;
}

function aplicarCompatibilidadCalgeo15Utm(phiDeg, lambdaDeg, origen, elip) {
    if (!esOrigenUtm(origen)) {
        return { phi: phiDeg, lambda: lambdaDeg };
    }

    const phiRad = phiDeg * Math.PI / 180;
    const nPhi = elip.a / Math.sqrt(1 - elip.e2 * Math.pow(Math.sin(phiRad), 2));
    const deltaLambdaDeg = CORRECCION_ESTE_COMPAT_CALGEO15_M / (nPhi * Math.cos(phiRad)) * 180 / Math.PI;

    return {
        phi: phiDeg,
        lambda: lambdaDeg - deltaLambdaDeg
    };
}

function calcularPlanas(c_c, origen, elip) {
    const raw = calcularPlanasRaw(c_c, origen, elip);
    return new coord_planas(parseFloat(raw.norte.toFixed(6)), parseFloat(raw.este.toFixed(6)), parseFloat(c_c.h.toFixed(3)));
}


// import elipsoide_referencia from "../class/elipsoide_referencia.js";
// import CTM12 from "../class/CTM12.js";
// import coord_utm from "../class/UTM.js";
// import coord_planas_cartesianas from "../class/coord_planas_cartesianas.js";
// import coord_planas from "../class/coord_planas.js";
// import coord_curvilineas from "../class/coord_curvilineas.js";
// import fs from 'fs';
// import conexion from '../db/conexion.js';
// import coord_geocentricas from "../class/coord_geocentricas.js";
// import origen from '../class/origen.js'


//funcion que llama el elipoide de referencia segun el datum escogido
async function elipoide(sistema) {
    var con = new conexion();
    try {
        await con.open();

        var query_elipsoide = "select e.semieje_mayor, e.achatamiento from elipsoide e inner join sistema_referencia sr on e.id = sr.fk_elipsoide where sr.nombre = ?";
        var result_elip = await con.getOne(query_elipsoide, [sistema]);
        const elipsoide_consultado = new elipsoide_referencia(result_elip.semieje_mayor, result_elip.achatamiento);

        return elipsoide_consultado;
    } catch (error) {
        console.error("Ocurrió un error:", error);
    } finally {
        await con.close();
    }
}

async function elipsoidePorSistemaId(idSistema) {
    var con = new conexion();
    try {
        await con.open();
        var query = "select e.semieje_mayor, e.achatamiento from sistema_referencia sr inner join elipsoide e on e.id = sr.fk_elipsoide where sr.id = ?";
        var result = await con.getOne(query, [idSistema]);
        if (!result) throw new Error(`No se encontró elipsoide para sistema ${idSistema}.`);
        return new elipsoide_referencia(result.semieje_mayor, result.achatamiento);
    } finally {
        await con.close();
    }
}

async function obtenerOrigenCartesiano(id_pc) {
    if (esIdUsuario(id_pc)) {
        var origenUsuario = obtenerOrigenUsuario(id_pc);
        if (!origenUsuario) throw new Error(`No se encontró el origen cartesiano de usuario "${id_pc}".`);
        return origenUsuario;
    }

    var con = new conexion();
    try {
        await con.open();
        var query_origen = "select * from origen_cartografico where id = ?";
        var result_origen = await con.getOne(query_origen, [id_pc]);
        if (!result_origen) throw new Error(`No se encontró el origen cartesiano "${id_pc}".`);
        return result_origen;
    } finally {
        await con.close();
    }
}

function construirOrigenCartesiano(result_origen) {
    return new coord_planas_cartesianas(
        result_origen.id,
        result_origen.fk_sistema,
        result_origen.detalle,
        result_origen.anio,
        result_origen.fk_corregimiento,
        result_origen.fk_municipio,
        result_origen.latitud,
        result_origen.longitud,
        result_origen.norte,
        result_origen.este,
        result_origen.plano_proyeccion,
        result_origen.descripcion,
        result_origen.oficial
    );
}



//El siguiente desarrollo es basado a la recopilación de las formulas del ingeniero Siervo William León Callejas
//Este modulo fue programado por:
//Mayra Yesenia Cadena Blanco - Ingeniera Catastral y Geodesta - Tecnologa en Análisis y Desarrollo de Sistemas de Información
//Michael Steveen Ramirez Bohorquez - Ingeniero Catastral y Geodesta


//esta funcion recibe un objeto de coordenadas planas y el id del origen cartografico escogido
async function planas_cartesianas_a_curvilineas(coordenadas_planas, id_pc) {
    var cp = new coord_planas(coordenadas_planas.norte, coordenadas_planas.este, coordenadas_planas.h);

    var result_origen = await obtenerOrigenCartesiano(id_pc);
    var oc = construirOrigenCartesiano(result_origen);
    var elip = await elipsoidePorSistemaId(result_origen.fk_sistema);


    //diferencia de coordenadas ingresadas y coordenadas de origen plano cartesiano
    var D_N = cp.norte - oc.fnorte;
    var D_E = cp.este - oc.feste;

    //cálculo de la normal en la latitud de origen de coordenadas
    //se debe cambiar la latitud del origen de coordenadasde decimal a radianes
    var N_phi0 = (elip.a) / (Math.sqrt(1 - (elip.e2 * Math.pow(Math.sin(oc.latitud * (Math.PI / 180)), 2))));
    //calculo del radio medio de curvatura
    var rho = (elip.a * (1 - elip.e2)) / (Math.pow(1 - (elip.e2 * (Math.pow(Math.sin(oc.latitud * (Math.PI / 180)), 2))), 3 / 2));

    //diferencias de latitud

    var D_phi = D_N / ((1 + oc.plano_proyeccion / (elip.a * (1 - elip.e2))) * rho) - ((Math.tan(oc.latitud * (Math.PI / 180)) / (2 * rho * N_phi0)) * (Math.pow(D_E / (1 + oc.plano_proyeccion / elip.a), 2)));

    //resultado final de latitud 
    var phi_rad = (oc.latitud * Math.PI / 180) + D_phi;

    //cálculo de la normal en la latitud de la coordenada
    //se debe cambiar la latitud de la coordenada previamente calculada del punto de decimal a radianes
    var N_phi = (elip.a) / (Math.pow(1 - (elip.e2 * Math.pow(Math.sin(phi_rad), 2)), (1 / 2)));

    //se debe verificar que phi este en radianes o en grados
    var D_lambda = D_E / (N_phi * Math.cos(phi_rad) * (1 + (oc.plano_proyeccion / elip.a)));

    var lambda = (oc.longitud) + (D_lambda * (180 / Math.PI));
    var phi = phi_rad * 180 / Math.PI

    var cc= new coord_curvilineas(parseFloat(phi.toFixed(12)), parseFloat(lambda.toFixed(12)), parseFloat(cp.h.toFixed(3)));

    return cc;
}



//funcion para cambiar de geocentricas a curvilineas
async function geocentricas_a_curvilineas(coord_geoc, sist_refe) {
    var geo = new coord_geocentricas(coord_geoc.X, coord_geoc.Y, coord_geoc.Z);
    //llamar valores del sistema de referencia segun el nombre que se envie
    var elip = await elipoide(sist_refe);

    var x2 = Math.pow(geo.X, 2);
    var y2 = Math.pow(geo.Y, 2);

    var raizCuad = Math.sqrt(x2 + y2);
    var nu = Math.atan(geo.Z * elip.a / raizCuad * elip.b);
    var fi1 = geo.Z + elip.es2 * elip.b * Math.pow(Math.sin(nu), 3);
    var fi2 = raizCuad - elip.e2 * elip.a * Math.pow(Math.cos(nu), 3);
    var laRad = Math.atan(fi1 / fi2);
    
    var lat = Math.atan(geo.Z / raizCuad * (1 - elip.e2));

    let latPrev;
    do {
        latPrev = lat;
        var sinLat = Math.sin(lat);
        N = elip.a / Math.sqrt(1 - elip.e2 * Math.pow(sinLat, 2));
        h = raizCuad / Math.cos(lat) - N;
        lat = Math.atan((geo.Z + elip.e2 * N * sinLat) / raizCuad);
    } while (Math.abs(lat - latPrev) > 1e-12);

    var longitud = Math.atan2(geo.Y, geo.X) * (180 / Math.PI);
    var latitud = lat* (180 / Math.PI)
    // var senLaRad = Math.sin(laRad);
    // var cosLaRad = Math.cos(laRad);
    // var n1 = 1 - elip.e2 * Math.pow(senLaRad, 2);
    // var N = elip.a / Math.sqrt(n1);
    // var h = raizCuad / cosLaRad - N;
    var coord_elip = new coord_curvilineas(parseFloat(latitud.toFixed(12)) , parseFloat(longitud.toFixed(12)), parseFloat(h.toFixed(3)));

    console.log("geocentricas: ", coord_elip);


    return coord_elip;

}


//coordenadas planas de Gauss, planas origen nacional o planas UTM a curvilineas

async function planas_a_curvilineas(c_planas, origen, sist_refe) {
    // Instancia de coordenadas planas (Norte, Este, Altura)
    var cp = new coord_planas(c_planas.norte, c_planas.este, c_planas.h);

    // Parámetros del elipsoide
    var elip = await elipoide(sist_refe);

    // Conversión de origen.longitud a radianes (si viene en grados)
    var lambda0 = origen.longitud * Math.PI / 180;

    // Ajuste de las coordenadas planas con los factores de escala y falsos orígenes
    var DN = (cp.norte - origen.falso_norte) / origen.k;
    var DE = (cp.este - origen.falso_este) / origen.k;

    // Coeficientes de la serie (A0, A2, A4, A6, A8)
    var coef = coeficientesArcoMeridiano(elip);
    var A0 = coef.A0;
    var A2 = coef.A2;
    var A4 = coef.A4;
    var A6 = coef.A6;
    var A8 = coef.A8;

    // Aproximación inicial de phi1
    var phi1 = DN / ((elip.a + elip.b) / 2);
    

    // Iteración para encontrar phi1 con precisión
    var DIF = 1e12;
    var phi2 = 0;
    while (Math.abs(DIF) > 1e-12) {
        var FP = elip.a * (A0 * phi1 - A2 * Math.sin(2 * phi1) + A4 * Math.sin(4 * phi1) - A6 * Math.sin(6 * phi1) + A8 * Math.sin(8 * phi1)) - DN;
        var FH = elip.a * (A0 - 2 * A2 * Math.cos(2 * phi1) + 4 * A4 * Math.cos(4 * phi1) - 6 * A6 * Math.cos(6 * phi1) + 8 * A8 * Math.cos(8 * phi1));
        DIF = FP / FH;
        phi2 = phi1 - DIF;
        DIF = phi2 - phi1;
        phi1 = phi2;
    }

    // Cálculo de variables auxiliares
    var T = Math.tan(phi1);
    var SP = Math.sin(phi1);
    var CP = Math.cos(phi1);

    // Cálculo de η (ETA)
    var ETA = Math.sqrt(((Math.pow(elip.a, 2) - Math.pow(elip.b, 2)) / Math.pow(elip.b, 2)) * Math.pow(CP, 2));

    // Cálculo de N y rho
    var N = elip.a / Math.sqrt(1 - elip.e2 * Math.pow(SP, 2));
    var rho = (elip.a * (1 - elip.e2)) / Math.pow(1 - elip.e2 * Math.pow(SP, 2), 1.5);

    // Cálculo de phi (latitud)
    var DE_N = DE / N;
    var DE_N3 = Math.pow(DE_N, 3);
    var DE_N5 = Math.pow(DE_N, 5);
    
    var phi = phi1
    - (T * DE_N  * DE / (2   * rho) * (1))
    + (T * DE_N3 * DE / (24  * rho) * (5 + 3*Math.pow(T,2) + Math.pow(ETA,2) - 9*Math.pow(T,2)*Math.pow(ETA,2)))
    - (T * DE_N5 * DE / (720 * rho) * (61 + 90*Math.pow(T,2) + 45*Math.pow(T,4)));

    // Cálculo de lambda (longitud)
    var lambda = lambda0
    + (DE_N
       - (DE_N3 / 6)   * (1 + 2*Math.pow(T,2) + Math.pow(ETA,2))
       + (DE_N5 / 120)  * (5 + 28*Math.pow(T,2) + 24*Math.pow(T,4) + 6*Math.pow(ETA,2) + 8*Math.pow(T,2)*Math.pow(ETA,2)))
    / CP;

    // Conversión a grados  (origen.latitud=0 con el nuevo patrón; phi ya es la latitud completa en rad)
    var phi_deg = phi * (180 / Math.PI);
    var lambda_deg = lambda * (180 / Math.PI);

    // La serie inversa deja residuos submilimetricos en puntos alejados del
    // meridiano central. Se refina contra la misma directa extendida usada por V7.
    var refinado = refinarInversaPlanaConDirecta(phi_deg, lambda_deg, cp, origen, elip);
    phi_deg = refinado.phi;
    lambda_deg = refinado.lambda;

    // Compatibilidad con CALGEO15: su conversion UTM->curvilineas reporta una
    // longitud equivalente a un Este 2.503 mm menor que el valor ingresado.
    // Se acota solo a origenes UTM para reproducir la referencia institucional
    // sin alterar Gauss-Kruger, Origen Nacional ni planas cartesianas.
    const calgeo15 = aplicarCompatibilidadCalgeo15Utm(phi_deg, lambda_deg, origen, elip);
    phi_deg = calgeo15.phi;
    lambda_deg = calgeo15.lambda;

    // Retornar las coordenadas curvilíneas
    var coord_curvi = new coord_curvilineas(parseFloat(phi_deg.toFixed(12)), parseFloat(lambda_deg.toFixed(12)), parseFloat(cp.h.toFixed(3)));
     

    return coord_curvi;
}


async function curvilineas_a_geocentricas(coord_curvi, sist_refe) {

    var c_c = new coord_curvilineas(coord_curvi.phi, coord_curvi.lambda, coord_curvi.h);

    var elip = await elipoide(sist_refe);
    // Convertir latitud y longitud a radianes
    var phi_rad = c_c.phi * Math.PI / 180;
    var lambda_rad = c_c.lambda * Math.PI / 180;

    var sinPhi = Math.sin(phi_rad);
    var cosPhi = Math.cos(phi_rad);
    var sinLambda = Math.sin(lambda_rad);
    var cosLambda = Math.cos(lambda_rad);

    // Calcular N
    // e2 es la excentricidad al cuadrado: elip.e2
    var N = elip.a / Math.sqrt(1 - elip.e2 * (sinPhi * sinPhi));

    // Calcular X, Y, Z
    var X = (N + c_c.h) * cosPhi * cosLambda;
    var Y = (N + c_c.h) * cosPhi * sinLambda;
    var Z = (N * (1 - elip.e2) + c_c.h) * sinPhi;

    // Crear instancia final de coord_geocentricas
    var coord_geo = new coord_geocentricas(parseFloat(X.toFixed(6)), parseFloat(Y.toFixed(6)), parseFloat(Z.toFixed(6)));

    console.log("geocentricas: ", coord_geo);

    return coord_geo;

}


async function curvilineas_a_planas_cartesianas(coord_curvi, sist_refe, id_pc) {
    // Crear instancia de coordenadas curvilíneas
    var cc = new coord_curvilineas(coord_curvi.phi, coord_curvi.lambda, coord_curvi.h);

    let result_origen;
    let oc;
    try {
        result_origen = await obtenerOrigenCartesiano(id_pc);
        oc = construirOrigenCartesiano(result_origen);
    } catch (error) {
        console.error("Ocurrió un error:", error);
        return null;
    }

    // El origen cartesiano define el sistema/elipsoide aplicable, incluidos los creados por el usuario.
    var elip = await elipsoidePorSistemaId(result_origen.fk_sistema);
    var e2 = elip.e2;
    var a = elip.a;

    // Conversión de coordenadas a radianes
    var laORad = oc.latitud * (Math.PI / 180);
    var loORad = oc.longitud * (Math.PI / 180);
    var laRad = cc.phi * (Math.PI / 180);
    var loRad = cc.lambda * (Math.PI / 180);
    var pp = oc.plano_proyeccion;

    // Cálculo de la Gran Normal en el origen y en el punto
    var senLaORad = Math.sin(laORad);
    var cosLaORad = Math.cos(laORad);
    var no = 1 - e2 * Math.pow(senLaORad, 2);
    var No = a / Math.sqrt(no);

    var senLaRad = Math.sin(laRad);
    var cosLaRad = Math.cos(laRad);
    var n1 = 1 - e2 * Math.pow(senLaRad, 2);
    var N = a / Math.sqrt(n1);

    // Cálculo del este con la formulación clásica del plano cartesiano local.
    var deltaLo = loRad - loORad;
    var este = oc.feste + deltaLo * N * cosLaRad * (1 + pp / No);

    // Cálculo del norte con la formulación clásica de coordenadas planas cartesianas locales.
    // Esta forma conserva compatibilidad numérica con CALGEO para el plano de proyección.
    var deltaLa = laRad - laORad;
    var Mo = a * (1 - e2) / Math.pow(no, 1.5);
    var deltaEste = este - oc.feste;
    var norte = oc.fnorte + (Mo + pp) * deltaLa + (Math.tan(laORad) / (2 * (No + pp))) * Math.pow(deltaEste, 2);

    // Crear la instancia final de coord_planas y retornarla
    var cp = new coord_planas(parseFloat(norte.toFixed(6)), parseFloat(este.toFixed(6)), parseFloat(cc.h.toFixed(3)));
  

    return cp;
}


async function curvilineas_a_planas(coord_curvi, origen, sist_refe) {

    var c_c = new coord_curvilineas(coord_curvi.phi, coord_curvi.lambda, coord_curvi.h);
    var elip = await elipoide(sist_refe);

    var c_p = calcularPlanas(c_c, origen, elip);

    console.log(c_p);

    return c_p
}



module.exports = {planas_cartesianas_a_curvilineas,geocentricas_a_curvilineas, curvilineas_a_geocentricas,planas_a_curvilineas, curvilineas_a_planas,curvilineas_a_planas_cartesianas }

//seccion de pruebas

//  var cutm = new coord_utm(442397.8228989, 722056.3830013, 18);
//  utm_a_curvilineas(cutm, 2);

// var cgeoc = new coord_geocentricas(1851153.085 , -6054848.9154, 772207.3386);
// geocentricas_a_curvilineas(cgeoc, 'MAGNA-SIRGAS')

// var on = new coord_planas(2033154.021, 4966724.022);
// origen_nacional_a_curvilienas(on, 2);

// var cc = new coord_curvilineas(4, -73, 0);
// curvilienas_a_planas_cartesianas(cc, 'MAGNA-SIRGAS', 1106);
// curvilienas_a_geocentricas(cc, 'MAGNA-SIRGAS')




//ejemplo de planas a curvilineas
// var o = new origen('18N', 0, -75, 0, 500000, 0.9996);
// var o = new origen('origen nacional', 4, -73, 2000000, 5000000, 0.9992);
// var p = new coord_planas(553001.718, 721753.346, 20);
//  planas_a_curvilineas(p, o, 'MAGNA-SIRGAS');
// var prueba2 = curvilienas_a_planas(cc, o, 'MAGNA-SIRGAS');
