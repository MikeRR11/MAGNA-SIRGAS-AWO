// Etiqueta visible de un origen cartográfico (alias "o" = origen_cartografico).
//
// La tabla tiene orígenes distintos que comparten el mismo "detalle" dentro del
// mismo municipio/sistema/corregimiento (p. ej. MEDELLÍN: dátum Nutibara vs Las
// Cruces, o plano de proyección 1600 vs 1510 m). Los cálculos usan siempre el
// id, pero la lista mostraba textos idénticos y el usuario no podía distinguirlos.
//
// Solo cuando existe ambigüedad se agrega un sufijo con los parámetros que
// cambian el resultado (norte, plano de proyección) y el id. Sin ambigüedad la
// etiqueta es igual al detalle original (sin espacios sobrantes).
//
// Usa solo comillas simples para poder incrustarse en cadenas JS con comillas dobles.
const ETIQUETA_ORIGEN_SQL = `trim(o.detalle) || case when (select count(*) from origen_cartografico x where x.fk_municipio = o.fk_municipio and x.fk_sistema = o.fk_sistema and trim(x.detalle) = trim(o.detalle) and ifnull(x.fk_corregimiento, 0) = ifnull(o.fk_corregimiento, 0)) > 1 then ' [N ' || o.norte || ' | plano ' || o.plano_proyeccion || ' m | id ' || o.id || ']' else '' end`;

module.exports = { ETIQUETA_ORIGEN_SQL };
