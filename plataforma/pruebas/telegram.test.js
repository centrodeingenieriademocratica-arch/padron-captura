/* Pruebas de la entrada del asistente de Telegram (F1.12), con datos inventados. Correr: node plataforma/pruebas/telegram.test.js */
const assert = require('assert');
const { crear } = require('./simulador');

let n = 0, fallas = 0;
function prueba(nombre, f) {
  n++;
  try { f(); console.log('ok   ' + nombre); } catch (e) { fallas++; console.log('FALLA ' + nombre + '\n      ' + e.message); }
}
const S = crear();
const adm = S.instalar_('Ayuntamiento de Prueba', 'https://padron-prueba.web.app').token;
const cap = S.post({ token: adm, a: 'crearUsuario', nombre: 'Rosa Inventada', rol: 'capturista', areas: ['DIF'] }).token;
const CLAVE = 'clave-de-prueba-123';
let f = 0;
const folio = () => 'T2612291830-PR' + (++f);
const tg = (pedido, datos, quien, extra) => S.post(Object.assign({ version: 1, servicio: 'padron', accion: 'pedido', folio: folio(), pedido, datos: datos || {},
  cliente: { nombre: 'Enlace', municipio: 'Prueba', telegram: quien === undefined ? '1001' : quien }, clave: CLAVE }, extra || {}));
const codigo = token => S.post({ token, a: 'codigoTelegram' }).codigo;
const filas = h => { const d = S.hojas[h].datos, c = d[0]; return d.slice(1).map(x => Object.fromEntries(c.map((k, i) => [k, x[i]]))); };
const forma = r => ['estado', 'mensaje', 'falta', 'enlace', 'motivo'].forEach(k => assert.ok(k in r, 'falta ' + k));

prueba('apagada: sin clave todo se rechaza y va con Javier', () => {
  const r = tg('resumen'); forma(r);
  assert.strictEqual(r.estado, 'rechazado'); assert.ok(/apagada/.test(r.motivo));
});
prueba('la clave pide 12 caracteres y solo se guarda su huella', () => {
  assert.ok(/12/.test(S.fijaClaveTelegram_('corta')));
  assert.ok(/encendida/.test(S.fijaClaveTelegram_(CLAVE)));
  assert.ok(S.props.TG_CLAVE && S.props.TG_CLAVE.indexOf(CLAVE) < 0);
});
prueba('clave equivocada: rechazado y freno a los 5 intentos', () => {
  for (let i = 0; i < 5; i++) assert.strictEqual(tg('resumen', {}, '1001', { clave: 'otra-clave-equivocada' }).estado, 'rechazado');
  const r = tg('resumen');
  assert.ok(/pausa/.test(r.motivo), 'con la clave buena también espera');
  delete S.cache.tg_freno;
});
prueba('formato o servicio ajeno: rechazado', () => {
  assert.strictEqual(tg('resumen', {}, '1001', { servicio: 'discurso' }).estado, 'rechazado');
  assert.strictEqual(tg('resumen', {}, '1001', { version: 2 }).estado, 'rechazado');
});
prueba('sin identificador de Telegram no hace cambios', () => assert.strictEqual(tg('resumen', {}, '').estado, 'rechazado'));
prueba('Telegram sin ligar: pide el código de la app', () => {
  const r = tg('resumen'); assert.strictEqual(r.estado, 'falta'); assert.deepStrictEqual(r.falta, ['codigo']);
});
prueba('código equivocado: lo vuelve a pedir', () => {
  const r = tg('resumen', { codigo: '000000' }); assert.strictEqual(r.estado, 'falta'); assert.ok(/no es válido/.test(r.mensaje));
});
prueba('capturista liga su Telegram y pide con su mismo rol (sin más permisos)', () => {
  const c = codigo(cap); assert.ok(/^\d{6}$/.test(c));
  const r = tg('alta_capturista', { codigo: c, nombre_capturista: 'Pedro Inventado', area: 'DIF', rol: 'Solo captura' }, '2002');
  assert.strictEqual(r.estado, 'rechazado'); assert.ok(/administrador/.test(r.mensaje));
  assert.strictEqual(S.props.TGU_2002 !== undefined, true);
  assert.strictEqual(tg('resumen', {}, '2002').estado, 'rechazado');
});
prueba('el código sirve una sola vez', () => {
  const c = codigo(adm);
  assert.strictEqual(tg('resumen', { codigo: c }, '1001').estado, 'listo');
  assert.strictEqual(tg('resumen', { codigo: c }, '3003').estado, 'falta');
});
prueba('resumen: solo números, sin datos de personas', () => {
  const r = tg('resumen'); assert.strictEqual(r.estado, 'listo'); assert.ok(/Así va el padrón de Ayuntamiento de Prueba/.test(r.mensaje));
});
let enlaceNuevo;
prueba('alta de capturista: falta un dato, luego listo con el mismo folio, repetido sin enlace y estado', () => {
  const fo = folio(), base = { version: 1, servicio: 'padron', accion: 'pedido', folio: fo, pedido: 'alta_capturista', cliente: { telegram: '1001' }, clave: CLAVE };
  const a = S.post(Object.assign({}, base, { datos: { nombre_capturista: 'Lupita Inventada', area: 'dif' } }));
  assert.strictEqual(a.estado, 'falta'); assert.deepStrictEqual(a.falta, ['rol']);
  const b = S.post(Object.assign({}, base, { datos: { nombre_capturista: 'Lupita Inventada', area: 'dif', rol: 'Revisa su área' } }));
  assert.strictEqual(b.estado, 'listo'); assert.ok(b.enlace.startsWith('https://padron-prueba.web.app/?u=')); enlaceNuevo = b.enlace;
  const u = filas('Usuarios').find(x => x.nombre === 'Lupita Inventada'); assert.ok(u, 'se creó'); assert.strictEqual(u.rol, 'responsable');
  const c = S.post(Object.assign({}, base, { datos: {} }));
  assert.strictEqual(c.estado, 'repetido'); assert.strictEqual(c.enlace, '');
  const e = S.post(Object.assign({}, base, { accion: 'estado' }));
  assert.strictEqual(e.estado, 'listo'); assert.strictEqual(e.enlace, ''); assert.ok(JSON.stringify(S.hojas.Operaciones.datos).indexOf(enlaceNuevo) < 0, 'el enlace no queda en la hoja');
  assert.strictEqual(S.post(Object.assign({}, base, { accion: 'cambio' })).estado, 'rechazado');
});
prueba('estado de un folio que no existe', () => assert.strictEqual(S.post({ version: 1, servicio: 'padron', accion: 'estado', folio: 'NOEXISTE1', clave: CLAVE }).estado, 'rechazado'));
prueba('área que no existe: la pide otra vez con la lista', () => {
  const r = tg('alta_capturista', { nombre_capturista: 'Juan Inventado', area: 'Marina', rol: 'Solo captura' });
  assert.strictEqual(r.estado, 'falta'); assert.deepStrictEqual(r.falta, ['area']); assert.ok(/DIF/.test(r.mensaje));
});
prueba('nada sale con un teléfono o una CURP', () => {
  const r = tg('alta_capturista', { nombre_capturista: 'Ana 2221234567', area: 'DIF', rol: 'Solo captura' });
  assert.strictEqual(r.estado, 'rechazado'); assert.ok(/dato personal/.test(r.motivo));
});
prueba('baja: varias coincidencias la pide completa; una sola la da de baja y su Telegram deja de servir', () => {
  const r = tg('baja_capturista', { nombre_capturista: 'inventad' });
  assert.strictEqual(r.estado, 'falta'); assert.ok(/varias personas/.test(r.mensaje));
  const b = tg('baja_capturista', { nombre_capturista: 'Rosa Inventada' });
  assert.strictEqual(b.estado, 'listo');
  assert.strictEqual(tg('resumen', {}, '2002').estado, 'falta', 'el Telegram de Rosa ya no entra');
  assert.ok(/no encontré/i.test(tg('baja_capturista', { nombre_capturista: 'Nadie Inventado' }).mensaje));
});
prueba('alta de apoyo, repetido y evento con fecha dd/mm/aaaa', () => {
  const a = tg('alta_apoyo', { apoyo: 'Cobijas invierno', area: 'DIF', unidad: 'piezas', cada_cuando: 'Una vez', evidencia: 'Foto' });
  assert.strictEqual(a.estado, 'listo', JSON.stringify(a));
  assert.strictEqual(tg('alta_apoyo', { apoyo: 'cobijas invierno', area: 'DIF', unidad: 'piezas', cada_cuando: 'Una vez', evidencia: 'Foto' }).estado, 'repetido');
  const f1 = tg('alta_evento', { apoyo: 'Cobijas', dia: '31/02/2027', sitio: 'Explanada' });
  assert.strictEqual(f1.estado, 'falta'); assert.deepStrictEqual(f1.falta, ['dia']);
  const e = tg('alta_evento', { apoyo: 'Cobijas', dia: '2/1/2027', sitio: 'Explanada de San Miguel' });
  assert.strictEqual(e.estado, 'listo', JSON.stringify(e));
  const ev = filas('Eventos').find(x => /Cobijas invierno/.test(x.nombre)); assert.ok(ev); assert.strictEqual(String(ev.fecha), '2027-01-02');
  assert.strictEqual(tg('alta_evento', { apoyo: 'Cobijas', dia: '2027-01-02', sitio: 'explanada de san miguel' }).estado, 'repetido');
});
prueba('formato: le dice dónde está en la app, sin recibir listas', () => {
  const r = tg('formato'); assert.strictEqual(r.estado, 'listo'); assert.ok(/Importar padrón de un área/.test(r.mensaje));
});
prueba('informes y fallas van con Javier', () => {
  assert.strictEqual(tg('informes', { apoyos_hoy: 'despensas' }, '').estado, 'rechazado');
  const r = tg('falla', { falla: 'no abre' }, ''); assert.strictEqual(r.estado, 'rechazado'); assert.ok(/falla/.test(r.motivo));
});
prueba('la bitácora anota lo pedido por Telegram', () => {
  const acc = filas('Bitacora').map(x => x.accion);
  ['telegram_encendido', 'telegram_ligado', 'telegram_alta_usuario', 'baja_usuario'].forEach(a => assert.ok(acc.indexOf(a) >= 0, 'falta ' + a));
});
prueba('la app y la app de mando siguen igual', () => {
  assert.ok(S.post({ token: adm, a: 'login' }).ok);
  assert.strictEqual(S.post({ clave: 'x', a: 'resumen', d: 'APARATO1' }).ok, false);
});
console.log('\n' + (n - fallas) + ' de ' + n + ' pruebas pasaron.');
process.exit(fallas ? 1 : 0);
