/* Padrón · Mando en un navegador sin pantalla (tamaño Pixel 7), con el directorio y dos municipios simulados.
   Correr: node plataforma/pruebas/mando.e2e.js   (las claves son inventadas aquí, solo para la prueba; la entrada con Google se simula) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { crear } = require('./simulador');
const RAIZ = path.join(__dirname, '..', 'mando');
const EA = 'https://script.google.com/macros/s/' + 'A'.repeat(30) + '/exec', EB = 'https://script.google.com/macros/s/' + 'B'.repeat(30) + '/exec';
const A = crear(), B = crear();
A.instalar_('Ayuntamiento de Atlixco', ''); B.instalar_('Ayuntamiento de Chiautzingo', '');
A.ponConfig_('URL_EXEC', EA); B.ponConfig_('URL_EXEC', EB);
A.agrega_('Solicitudes', { id: 'S-VIEJA0001', beneficiario_id: 'X', area: 'DIF', fecha: '2020-01-01', descripcion: 'x', estatus: 'Recibida' });
A.creaUsuario_(null, 'Rosa Pérez', 'capturista', ['DIF']);
const registroDe = S => { S.cache.registro = null; S.registro_(true); return JSON.parse(Object.values(S.archivos).find(f => f.nombre === 'Padrón · registro.json').contenido); };
/* Directorio simulado: como plataforma/directorio/Directorio.gs (entrada con Google: pase de un uso → sesión; solo huellas). */
let PASE = '', SES = []; const bita = [];
const H = c => crypto.createHash('sha256').update('sal|' + c).digest('base64');
const ficha = () => crypto.randomBytes(32).toString('hex');
const dir = d => {
  if (d.a === 'estado') return { ok: true, google: true };
  if (d.a === 'canjear') { if (!PASE || H(d.pase) !== PASE) return { ok: false, paseMalo: true }; PASE = ''; const s = ficha(); SES.push(H(s)); return { ok: true, ses: s }; }
  if (!SES.includes(H(d.ses))) return { ok: false, sesionMala: true };
  if (d.a === 'salir') { SES = SES.filter(x => x !== H(d.ses)); return { ok: true }; }
  if (d.a === 'lista') return { ok: true, municipios: [A, B].map((S, i) => Object.assign({ id: 'REG' + i + 'xxxxxxxxxx', cuenta: 'cid.m' + i + '@ejemplo.mx', ajeno: false, oculto: false }, registroDe(S))),
    versiones: [], vigente: '', accesos: ['cid.m0@ejemplo.mx', 'cid.m1@ejemplo.mx'], bitacora: bita.slice().reverse() };
  if (d.a === 'anotar') { bita.push({ f: '2026-12-02 10:00', t: d.texto }); return { ok: true }; }
  return { ok: false };
};
let n = 0, fallas = 0;
const ok = (c, t) => { n++; if (c) console.log('ok   ' + t); else { fallas++; console.log('FALLA ' + t); } };
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer(async (q, r) => {
  let f = q.url.split('?')[0]; if (f === '/') f = '/index.html';
  if (f === '/api/directorio/entrar') { const p = ficha(); PASE = H(p); r.statusCode = 302; r.setHeader('location', '/#pase=' + p); return r.end(); } /* Google ya comprobó la cuenta del CID */
  if (f === '/api/directorio') { let b = ''; for await (const c of q) b += c; r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify(dir(JSON.parse(b)))); }
  const p = path.join(RAIZ, path.normalize(f)); if (!p.startsWith(RAIZ) || !fs.existsSync(p)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TIPOS[path.extname(p)] || 'text/plain'); r.end(fs.readFileSync(p));
}).listen(8098, async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 412, height: 915 } }), pg = await ctx.newPage(), errs = [], abiertas = [];
  pg.on('pageerror', e => errs.push(e.message));
  await ctx.route(/\/api\/[A-Za-z0-9_-]{20,}$/, async rt => { /* en localhost, apiDe() manda a /api/<id> */
    const id = rt.request().url().split('/').pop(), S = id === 'A'.repeat(30) ? A : id === 'B'.repeat(30) ? B : null;
    rt.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: S ? S.doPost({ postData: { contents: rt.request().postData() } }).contenido : '{"ok":false}' });
  });
  await ctx.route('https://script.google.com/**', rt => { abiertas.push(rt.request().url()); rt.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<p>app</p>' }); });
  const t = ms => pg.waitForTimeout(ms), txt = () => pg.textContent('#app');
  await pg.goto('http://localhost:8098/'); await t(400);
  ok((await txt()).includes('Entra con tu cuenta de Google') && !(await pg.$('#f_pin')), 'primera vez: pide entrar con Google (sin PIN ni clave de directorio)');
  await pg.click('text=Entrar con Google'); await t(2500);
  ok(!pg.url().includes('pase='), 'el pase no se queda en la dirección');
  const bov = await pg.evaluate(() => localStorage.getItem('pm_boveda2'));
  ok(bov && SES.length === 1 && !bov.includes(SES[0]), 'la sesión queda cifrada en el celular (el directorio guarda solo su huella)');
  ok(dir({ a: 'canjear', pase: '0'.repeat(64) }).paseMalo === true, 'un pase usado o inventado no entra');
  ok((await txt()).includes('Ayuntamiento de Atlixco') && (await txt()).includes('Nuevo'), 'los municipios instalados aparecen solos como «Nuevo»');
  await pg.click('text=Ayuntamiento de Atlixco'); await t(300);
  await pg.fill('#f_clave', 'clave-mando-atlixco-1'); await pg.fill('#f_clave2', 'clave-mando-atlixco-1');
  await pg.click('text=Guardar'); await t(2500);
  ok(!JSON.stringify(A.props).includes('clave-mando-atlixco-1'), 'el municipio guarda solo la huella de la clave de mando');
  const ini = await txt();
  ok(ini.includes('1 solicitud vencida') && ini.includes('beneficiario'), 'la tarjeta muestra números, lo vencido y lo que requiere atención');
  ok(/1\s*vencidos/.test((await pg.textContent('.tot')).replace(/\s+/g, ' ')), 'totales de todos los municipios');
  ok(ini.indexOf('Atlixco') < ini.indexOf('Chiautzingo'), 'lo más urgente va primero');
  await pg.click('a.mun'); await t(1500);
  ok(abiertas.some(u => u.startsWith(EA + '?u=')), '«Entrar» abre la app del municipio con un acceso temporal');
  await pg.click('[data-a="menu"]'); await t(300);
  await pg.click('[data-a="verPersonas"]'); await t(1500);
  ok((await txt()).includes('Rosa Pérez') && (await txt()).includes('Captura'), 'Personas por tipo');
  const antes = abiertas.length;
  await pg.click('[data-a="comoRol"][data-v$="|consulta"]'); await t(1500);
  const u = abiertas[abiertas.length - 1] || '', tok = u.split('u=').pop();
  ok(abiertas.length > antes && A.post({ token: tok, a: 'login' }).usuario.soloLectura === true, '«Ver como» un tipo abre su vista solo para mirar');
  await pg.click('[data-a="enlWa"]'); await t(200);
  ok((await txt()).includes('El anterior deja de servir'), '«WhatsApp» pide un segundo toque porque cambia el enlace');
  await pg.click('text=Volver'); await t(200); await pg.click('[data-a="menu"]'); await t(300);
  await pg.click('[data-a="verBitacora"]'); await t(1500);
  const bi = await txt();
  ok(bi.includes('Entró a la app de mando') && bi.includes('Vio la app como'), 'la bitácora del municipio muestra entradas y «ver como»');
  for (const esquema of ['light', 'dark']) {
    await pg.emulateMedia({ colorScheme: esquema }); await pg.goto('http://localhost:8098/'); await t(400);
    await t(2500); /* la sesión sigue: entra directo */
    const ancho = await pg.evaluate(() => document.documentElement.scrollWidth);
    ok(ancho <= 412, 'Pixel 7 ' + esquema + ': sin desbordarse a lo ancho');
    if (process.env.CAPTURAS) await pg.screenshot({ path: path.join(process.env.CAPTURAS, 'mando-' + esquema + '.png'), fullPage: true });
  }
  await pg.click('[data-a="menu"]'); await t(300); await pg.click('[data-a="salir"]'); await t(1500);
  ok((await txt()).includes('Entra con tu cuenta de Google') && SES.length === 0, '«Salir de Mando» cierra la sesión en el directorio');
  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); srv.close();
  console.log('\n' + (n - fallas) + ' de ' + n + ' pruebas pasaron.');
  process.exit(fallas ? 1 : 0);
});
