/* Demo de Padrón · Mando (mando/demo/) en un navegador sin pantalla, tamaño Pixel 7. Correr: node plataforma/pruebas/demo.e2e.js
   Revisa también que mando/demo/servidor.js esté al día con servidor/Codigo.gs (node plataforma/herramientas/demo.js). */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..', 'mando'), { salida } = require('../herramientas/demo');
let n = 0, fallas = 0;
const ok = (c, t) => { n++; if (c) console.log('ok   ' + t); else { fallas++; console.log('FALLA ' + t); } };
ok(fs.readFileSync(path.join(RAIZ, 'demo', 'servidor.js'), 'utf8') === salida, 'demo/servidor.js está al día con Codigo.gs');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const salidas = [];
const srv = http.createServer((q, r) => {
  let f = q.url.split('?')[0]; if (f.endsWith('/')) f += 'index.html';
  const p = path.join(RAIZ, path.normalize(f)); if (!p.startsWith(RAIZ) || !fs.existsSync(p)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TIPOS[path.extname(p)] || 'text/plain'); r.end(fs.readFileSync(p));
}).listen(8097, async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 412, height: 915 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await ctx.route(u => !u.href.startsWith('http://127.0.0.1:8097/') && !/fonts\.(googleapis|gstatic)/.test(u.href), rt => { salidas.push(rt.request().url()); rt.abort(); });
  const t = ms => pg.waitForTimeout(ms), txt = () => pg.textContent('body');
  await pg.goto('http://127.0.0.1:8097/demo/'); await t(1500);
  ok((await txt()).includes('Cómo probar la demo'), 'la primera vez sale la guía para los actores de prueba');
  await pg.click('[data-demo="cerrar"]'); await t(200);
  ok((await txt()).includes('Entra con tu cuenta de Google'), 'pide entrar con Google (simulado)');
  await pg.click('text=Entrar con Google'); await t(3000);
  const ini = await txt();
  ok(ini.includes('San Isidro') && ini.includes('Santa Clara') && ini.includes('Valle Verde'), 'aparecen los 3 ayuntamientos inventados');
  ok(/vencid/i.test(ini) && /persona/i.test(ini), 'las tarjetas muestran números, lo vencido y lo que requiere atención');
  ok(ini.indexOf('San Isidro') < ini.indexOf('Santa Clara'), 'lo más urgente va primero');
  ok(!(await pg.evaluate(() => localStorage.getItem('pm_boveda2'))), 'la demo no toca la bóveda de la app real');
  await pg.click('a.mun'); await t(1500);
  ok((await txt()).includes('En la app real'), '«Entrar» explica qué abriría en la app real');
  await pg.click('[data-demo="cerrar"]'); await t(200);
  await pg.click('[data-a="menu"]'); await t(400); await pg.click('[data-a="verPersonas"]'); await t(1500);
  ok((await txt()).includes('Lucía Ramírez'), '«Personas» del ayuntamiento');
  await pg.click('[data-demo="comentar"]'); await t(200);
  await pg.fill('#demo-txt', 'Prueba de comentario'); await pg.click('[data-demo="guardar"]'); await t(300);
  ok((await txt()).includes('Tus comentarios (1)') && (await txt()).includes('Prueba de comentario'), 'se guarda un comentario con su pantalla');
  await pg.click('[data-demo="cerrar"]'); await t(200);
  await pg.reload(); await t(2500);
  ok((await txt()).includes('San Isidro'), 'al volver a abrir sigue dentro, con lo hecho');
  for (const esquema of ['light', 'dark']) {
    await pg.emulateMedia({ colorScheme: esquema }); await t(300);
    ok(await pg.evaluate(() => document.documentElement.scrollWidth) <= 412, 'Pixel 7 ' + esquema + ': sin desbordarse a lo ancho');
    if (process.env.CAPTURAS) await pg.screenshot({ path: path.join(process.env.CAPTURAS, 'demo-' + esquema + '.png'), fullPage: true });
  }
  ok(!salidas.filter(u => !/^https:\/\/wa\.me/.test(u)).length, 'no sale nada a internet' + (salidas.length ? ': ' + salidas.join(' ') : ''));
  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close(); srv.close();
  console.log('\n' + (n - fallas) + ' de ' + n + ' pruebas pasaron.');
  process.exit(fallas ? 1 : 0);
});
