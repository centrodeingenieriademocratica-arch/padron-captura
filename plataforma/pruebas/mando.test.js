/* Pruebas del servidor para la app de mando del CID (Pieza común 1.2, orden 36e). Correr: node plataforma/pruebas/mando.test.js
   La clave de prueba es inventada aquí y solo vive en esta prueba (el servidor guarda solo su huella). */
const assert = require('assert');
const { crear } = require('./simulador');

let n = 0, fallas = 0;
function prueba(nombre, f) {
  n++;
  try { f(); console.log('ok   ' + nombre); } catch (e) { fallas++; console.log('FALLA ' + nombre + '\n      ' + e.message); }
}
const S = crear();
const adm = S.instalar_('Ayuntamiento de Prueba', '').token;
const cap = S.post({ token: adm, a: 'crearUsuario', nombre: 'Rosa Pérez', rol: 'capturista', areas: ['DIF'] });
const CLAVE = 'prueba-' + Math.random().toString(36).slice(2) + '-larga';
const AP = 'aparatoprueba01', OTRO = 'aparatoprueba02';
const M = (a, extra) => S.post(Object.assign({ a, clave: CLAVE, d: AP }, extra || {}));
const registro = () => JSON.parse(Object.values(S.archivos).find(f => f.nombre === 'Padrón · registro.json').contenido);

prueba('al instalar deja su registro en su Drive, compartido solo para leer con la cuenta del CID', () => {
  const r = registro(), f = Object.values(S.archivos).find(x => x.nombre === 'Padrón · registro.json');
  assert.strictEqual(r.app, 'Padrón'); assert.strictEqual(r.municipio, 'Ayuntamiento de Prueba');
  assert.strictEqual(r.clave, 'falta'); assert.strictEqual(r.ventana, true);
  assert.deepStrictEqual(f.lectores, ['cid@ejemplo.mx']);
  assert.ok(!/token|huella|clave_/i.test(f.contenido.replace('"clave":"falta"', '')), 'el registro no lleva claves');
});
prueba('sin clave puesta, la app de mando no entra', () => assert.strictEqual(M('resumen').ok, false));
prueba('clave corta no se acepta', () => assert.strictEqual(S.post({ a: 'fijarClave', nueva: 'corta' }).ok, false));
prueba('con la ventana abierta se pone la clave; solo se guarda su huella y la ventana se cierra', () => {
  assert.ok(S.post({ a: 'fijarClave', nueva: CLAVE, d: AP }).ok);
  assert.ok(!JSON.stringify(S.props).includes(CLAVE), 'la clave no se guarda');
  assert.ok(!JSON.stringify(S.hojas).includes(CLAVE), 'la clave no va a la hoja');
  assert.strictEqual(S.post({ a: 'fijarClave', nueva: 'otra-clave-muy-larga-1' }).cerrada, true);
  assert.strictEqual(registro().clave, 'lista');
});
prueba('resumen: números, vencidos, cargador y versión', () => {
  const r = M('resumen');
  assert.ok(r.ok); assert.ok(/^F\d/.test(r.version));
  ['beneficiarios', 'entregas_mes', 'solicitudes_vencidas', 'eventos_vencidos', 'usuarios', 'alertas'].forEach(k => assert.ok(k in r, 'falta ' + k));
  assert.ok(r.cargador && 'horas' in r.cargador); assert.ok(Array.isArray(r.atencion));
});
prueba('la entrada al mando queda en la bitácora del municipio', () => {
  assert.ok(S.hojas.Bitacora.datos.some(f => f[2] === 'entro_mando'));
});
prueba('freno: 5 claves equivocadas pausan SOLO ese aparato y dejan alerta', () => {
  for (let i = 0; i < 5; i++) assert.strictEqual(S.post({ a: 'resumen', clave: 'equivocada-123456', d: OTRO }).ok, false);
  assert.strictEqual(S.post({ a: 'resumen', clave: CLAVE, d: OTRO }).pausa, true);
  assert.ok(M('resumen').ok, 'el aparato de Javier sigue entrando');
  assert.ok(M('resumen').alertas >= 1);
  assert.ok(M('resumen').atencion[0].t === 'alerta');
});
prueba('personas: sin enlaces ni huellas, por tipo', () => {
  const r = M('personas');
  assert.ok(r.ok); assert.ok(r.lista.some(p => p.nombre === 'Rosa Pérez' && p.tipo === 'Captura'));
  assert.ok(!JSON.stringify(r).includes('token'));
});
prueba('«Enlace» crea uno nuevo y el anterior deja de servir', () => {
  const r = M('enlace', { id: cap.id, via: 'wa' });
  assert.ok(r.ok && /Rosa/.test(r.texto));
  assert.strictEqual(S.post({ token: cap.token, a: 'login' }).error, 'enlace');
  const nuevo = r.enlace.split(/[=\/-]/).pop();
  assert.ok(S.post({ token: nuevo, a: 'login' }).ok);
});
prueba('«Ver como» una persona: su misma vista, solo para mirar, y queda en la bitácora', () => {
  const r = M('pase', { modo: 'persona', id: cap.id });
  assert.ok(r.ok && r.soloVer);
  const t = r.url.split(/[=\/-]/).pop(), l = S.post({ token: t, a: 'login' });
  assert.ok(l.ok && l.usuario.soloLectura && l.usuario.rol === 'capturista');
  assert.deepStrictEqual(l.usuario.areas, ['DIF']);
  assert.strictEqual(S.post({ token: t, a: 'sync', ops: [] }).error, 'solo_lectura');
  assert.ok(S.hojas.Bitacora.datos.some(f => f[2] === 'ver_como'));
});
prueba('«Ver como» por tipo de usuario, para todos los tipos', () => {
  ['admin', 'responsable', 'capturista', 'consulta'].forEach(rol => {
    const r = M('pase', { modo: 'rol', rol }), l = S.post({ token: r.url.split(/[=\/-]/).pop(), a: 'login' });
    assert.ok(l.ok && l.usuario.rol === rol && l.usuario.soloLectura, rol);
  });
});
prueba('«Entrar como administrador»: acceso completo y temporal, a nombre del mando', () => {
  const r = M('pase', { modo: 'admin' }), t = r.url.split(/[=\/-]/).pop();
  const l = S.post({ token: t, a: 'login' });
  assert.ok(l.ok && l.usuario.rol === 'admin' && !l.usuario.soloLectura);
  assert.ok(S.post({ token: t, a: 'usuarios' }).ok);
  assert.ok(!S.hojas.Usuarios.datos.some(f => /Padrón · Mando/.test(f[1])), 'no crea usuarios en la hoja');
});
prueba('sin clave de mando no hay pase ni personas', () => {
  assert.strictEqual(S.post({ a: 'pase', modo: 'admin', clave: 'otra-clave-muy-larga-2', d: 'aparatoprueba03' }).ok, false);
  assert.strictEqual(S.post({ a: 'pase', modo: 'admin' }).ok, false);
});
prueba('bitácora para el mando: la más nueva primero, con nombres legibles', () => {
  const r = M('bitacora');
  assert.ok(r.ok && r.lista.length); assert.ok(r.lista.some(x => x.ev === 'Alerta de seguridad' && x.alerta));
});
prueba('freno general: cambiar el id del aparato en cada intento no sirve para adivinar la clave', () => {
  const C = crear(); C.instalar_('Otro', ''); assert.ok(C.post({ a: 'fijarClave', nueva: CLAVE }).ok);
  for (let i = 0; i < 20; i++) C.post({ a: 'resumen', clave: 'equivocada-123456', d: 'aparatoazar' + String(i).padStart(4, '0') });
  assert.strictEqual(C.post({ a: 'resumen', clave: CLAVE, d: 'aparatonuevo999' }).pausa, true);
  assert.ok(C.hojas.Bitacora.datos.some(f => f[2] === 'alerta_seguridad' && /varios aparatos/.test(f[8])));
});
prueba('nuevaClaveDeMando borra la huella y abre 15 minutos', () => {
  S.nuevaClaveDeMando();
  assert.strictEqual(M('resumen').ok, false);
  assert.ok(S.post({ a: 'fijarClave', nueva: CLAVE }).ok);
  assert.ok(M('resumen').ok);
});
prueba('la app sigue igual para quien captura (token en el cuerpo)', () => {
  assert.ok(S.post({ token: adm, a: 'login' }).ok);
});

console.log('\n' + (n - fallas) + ' de ' + n + ' pruebas pasaron.');
if (fallas) process.exit(1);
