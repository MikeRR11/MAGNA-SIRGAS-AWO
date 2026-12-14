
const conexion = require('../db/conexion.js');
const origen = require('../class/origen.js');
const coord_curvilineas = require('../class/coord_curvilineas.js');
const coord_planas = require('../class/coord_planas.js');

async function origen_nacional(sist_refe) {
    var con =  new conexion();
    var o;
    try{
        await con.open();
        var query = `SELECT on2.*, e.semieje_mayor, e.achatamiento
                     FROM origen_nacional on2
                     JOIN sistema_referencia sr ON sr.id = on2.fk_sistema
                     JOIN elipsoide e ON e.id = sr.fk_elipsoide
                     WHERE sr.nombre = ?`;
        var res = await con.getOne(query, [sist_refe]);

        const a_e    = res.semieje_mayor;
        const f_e    = 1 / res.achatamiento;
        const b_e    = a_e * (1 - f_e);
        const TN     = (a_e - b_e) / (a_e + b_e);
        const TN2    = TN**2, TN3 = TN**3, TN4 = TN**4, TN5 = TN**5;
        const cc0    = 1 - TN + (5*(TN2-TN3)/4) + (81*(TN4-TN5)/64);
        const cc2    = 3*(TN - TN2 + 7*(TN3-TN4)/8 + 55*TN5/64) / 2;
        const cc4    = 15*((TN2-TN3)/16 + 3*(TN4-TN5)/64);
        const cc6    = 35*((TN3-TN4)/48 + 11*TN5/768);
        const cc8    = -315*(TN4-TN5) / 512;
        const phi0   = res.latitud * Math.PI / 180;
        const S_phi0 = a_e * (cc0*phi0 - cc2*Math.sin(2*phi0) + cc4*Math.sin(4*phi0)
                              - cc6*Math.sin(6*phi0) + cc8*Math.sin(8*phi0));
        const N0     = res.norte - res.escala * S_phi0;

        o = new origen(res.nombre, 0, res.longitud, N0, res.este, res.escala);

        // Valores oficiales (sin reducir) — solo para mostrar al usuario los
        // "parámetros aplicados". El cálculo de coordenadas usa latitud=0 y
        // N0 (falso norte reducido al ecuador) a propósito; eso es correcto
        // para la fórmula, pero no son los parámetros publicados por el IGAC.
        o.latitud_real = res.latitud;
        o.falso_norte_real = res.norte;

    }catch (error) {
        console.error("Ocurrió un error:", error);
        return null;
    } finally {
        await con.close();
    }

    return o;

}

async function gauss_kruger(nombre, sist_refe) {
    var con =  new conexion();
    var sistema, gauss;
    if(sist_refe == 'BOGOTÁ'){
        sistema = 1;
    }else{
        sistema = 2;
    }

    try{
        await con.open();
        var query = "select * from origenes_gauss where nombre = ? and fk_sistema = ?";
        var parametros = [nombre, sistema]
        var res = await con.getOne(query, parametros);

         gauss = new origen(res.nombre, 0, res.longitud, res.norte_0, res.este, 1);

        // Valores oficiales (sin reducir) — ver comentario equivalente en origen_nacional().
        gauss.latitud_real = res.latitud;
        gauss.falso_norte_real = res.norte;

    }catch (error) {
        console.error("Ocurrió un error:", error);
        return null;
    } finally {
        await con.close();
    }


    return gauss;
}

async function origen_UTM(cc) {
    var c = new coord_curvilineas(cc.phi, cc.lambda);

    var zona = Math.ceil((c.lambda + 180)/6);
    var hemisferio = c.phi >= 0 ? "N": "S";
    var longitud = -180 + 6 * (zona-1)+3;
    var falso_este = 500000;
    var falso_norte = hemisferio == "N" ? 0 : 10000000;

    var o =  new origen(`${zona}${hemisferio}`, 0, longitud, falso_norte, falso_este, 0.9996);


    console.log(o)
    return o;
}

async function origen_UTM_planas_a_curvilienas(zona, hemisferio) {

    var falso_este = 500000;
    var falso_norte = hemisferio == 'N' ? 0 : 10000000;

    var longitud = -180 + 6 * (zona-1)+3;

    var o =  new origen(`${zona}${hemisferio}`, 0, longitud, falso_norte, falso_este, 0.9996);


    console.log(o)
    return o;
}



module.exports = {origen_nacional, gauss_kruger, origen_UTM , origen_UTM_planas_a_curvilienas}
