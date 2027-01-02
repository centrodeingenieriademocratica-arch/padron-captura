/* Padrón · Directorio (plataforma/directorio/Directorio.gs): entrada con la cuenta de Google del CID.
   Correr: node plataforma/pruebas/directorio.test.js   (Apps Script simulado; sin cuentas reales) */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), assert = require('assert');
function crear(activo, efectivo) {
  const props = {}, cache = {};
  const ctx = {
    console, JSON, Date, Math, String, Number, Object, Array, RegExp,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => activo }), getEffectiveUser: () => ({ getEmail: () => efectivo }) },
    Utilities: { getUuid: () => crypto.randomUUID(), sleep() {}, base64Encode: b => Buffer.from(b).toString('base64'), Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (_, t) => [...crypto.createHash('sha256').update(String(t), 'utf8').digest()] },
    HtmlService: { createHtmlOutput: h => { const o = { h, setTitle: () => o, addMetaTag: () => o }; return o; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Logger: { log() {} },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'directorio', 'Directorio.gs'), 'utf8'), ctx);
  ctx.anotar_ = () => {}; // la bitácora usa Drive; aquí no hace falta
  ctx.props = props;
  ctx.post = b => ctx.atender_(b);
  return ctx;
}
let n = 0;
const prueba = (t, f) => { f(); n++; console.log('ok   ' + t); };
const CID = 'cuenta.cid@ejemplo.mx';
const paseDe = D => { const h = D.entrar_().h; const m = /#pase=([a-f0-9]{64})/.exec(h); return m && m[1]; };

prueba('otra cuenta de Google no recibe pase', () => {
  const D = crear('otra@ejemplo.mx', CID);
  assert.ok(D.entrar_().h.includes('Solo la cuenta de Google del CID')); assert.ok(!D.props.PASE_DIR);
});
prueba('la cuenta del CID recibe un pase y vuelve a cid-padron-mando.web.app', () => {
  const D = crear(CID, CID); assert.ok(D.entrar_().h.includes('https://cid-padron-mando.web.app/#pase='));
});
prueba('el pase se cambia por una sesión una sola vez', () => {
  const D = crear(CID, CID), p = paseDe(D), r = D.post({ a: 'canjear', pase: p });
  assert.ok(r.ok && /^[a-f0-9]{64}$/.test(r.ses));
  assert.strictEqual(D.post({ a: 'canjear', pase: p }).paseMalo, true);
  assert.ok(!JSON.stringify(D.props).includes(r.ses) && !JSON.stringify(D.props).includes(p), 'solo se guardan huellas');
});
prueba('sin sesión o con sesión inventada no ve nada', () => {
  const D = crear(CID, CID);
  assert.strictEqual(D.post({ a: 'lista' }).sesionMala, true);
  assert.strictEqual(D.post({ a: 'lista', ses: 'a'.repeat(64) }).sesionMala, true);
  assert.strictEqual(D.post({ a: 'fijarClave', nueva: 'x'.repeat(20) }).sesionMala, true);
});
prueba('el pase vence a los 2 minutos', () => {
  const D = crear(CID, CID), p = paseDe(D), x = JSON.parse(D.props.PASE_DIR); x.hasta = Date.now() - 1; D.props.PASE_DIR = JSON.stringify(x);
  assert.strictEqual(D.post({ a: 'canjear', pase: p }).paseMalo, true);
});
prueba('«Salir» y «cerrarSesiones» cierran la sesión', () => {
  const D = crear(CID, CID), s = D.post({ a: 'canjear', pase: paseDe(D) }).ses;
  assert.ok(D.sesionBuena_(s)); assert.ok(D.post({ a: 'salir', ses: s }).ok); assert.ok(!D.sesionBuena_(s));
  const s2 = D.post({ a: 'canjear', pase: paseDe(D) }).ses; D.cerrarSesiones(); assert.ok(!D.sesionBuena_(s2));
});
prueba('máximo 5 sesiones a la vez', () => {
  const D = crear(CID, CID), L = [];
  for (let i = 0; i < 6; i++) L.push(D.post({ a: 'canjear', pase: paseDe(D) }).ses);
  assert.ok(!D.sesionBuena_(L[0]) && D.sesionBuena_(L[5]));
});
console.log('\n' + n + ' de ' + n + ' pruebas pasaron.');
