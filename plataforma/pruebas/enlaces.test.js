/* Prueba de la dirección corta (plataforma/enlaces). Correr: node plataforma/pruebas/enlaces.test.js */
const assert = require('assert'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.join(__dirname, '..', 'enlaces');
require(path.join(dir, 'armar.js'));
const sitio = JSON.parse(fs.readFileSync(path.join(dir, 'sitios.json'), 'utf8'))[0];
const html = fs.readFileSync(path.join(dir, 'publico', sitio.sitio, 'index.html'), 'utf8');
const unico = fs.readFileSync(path.join(dir, 'publico', 'cid-padron', sitio.ruta, 'index.html'), 'utf8');
const portada = fs.readFileSync(path.join(dir, 'publico', 'cid-padron', 'index.html'), 'utf8');
const manif = JSON.parse(fs.readFileSync(path.join(dir, 'publico', 'cid-padron', sitio.ruta, 'manifest.json'), 'utf8'));
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.route('https://corta.test/**', r => r.fulfill({ contentType: 'text/html', body: html }));
  await p.route('https://script.google.com/**', r => r.fulfill({ contentType: 'text/html', body: 'app' }));
  const casos = [['/ana-kbuyhm336jc37v4ggcqp', 'KBUYHM336JC37V4GGCQP'], ['/KBUYHM336JC37V4GGCQP', 'KBUYHM336JC37V4GGCQP'],
    ['/?u=kbuyhm336jc37v4ggcqp', 'KBUYHM336JC37V4GGCQP'], ['/', 'KBUYHM336JC37V4GGCQP' /* recordado: instalada abre sin código */], ['/ana-abc', null]];
  for (const [ruta, codigo] of casos) {
    await p.goto('https://corta.test' + ruta);
    const src = await p.evaluate(() => { const f = document.getElementById('app'); return f ? f.src : null; });
    assert.strictEqual(src, codigo ? sitio.exec + '?u=' + codigo : null, ruta);
    console.log('ok   ' + ruta);
  }
  assert.ok(html.indexOf('og:title') > 0 && html.indexOf(sitio.municipio) > 0);
  // Sitio único cid-padron.web.app/<ruta>/ (orden 38) con manifiesto e ícono (orden 39)
  await p.route('https://cid-padron.test/**', r => {
    const u = new URL(r.request().url());
    r.fulfill({ contentType: 'text/html', body: u.pathname.startsWith('/' + sitio.ruta) ? unico : portada });
  });
  const r = '/' + sitio.ruta;
  const casosU = [[r + '/ana-kbuyhm336jc37v4ggcqp', 'KBUYHM336JC37V4GGCQP'], [r + '/', 'KBUYHM336JC37V4GGCQP' /* recordado */],
    [r + '/?u=zzzzzzzzzzzzzzzzzzzz', 'ZZZZZZZZZZZZZZZZZZZZ'], [r + '/ana-abc', null], ['/', null], ['/otro/ana-kbuyhm336jc37v4ggcqp', null]];
  for (const [ruta, codigo] of casosU) {
    await p.goto('https://cid-padron.test' + ruta);
    const src = await p.evaluate(() => { const f = document.getElementById('app'); return f ? f.src : null; });
    assert.strictEqual(src, codigo ? sitio.exec + '?u=' + codigo : null, 'único ' + ruta);
    console.log('ok   único ' + ruta);
  }
  assert.strictEqual(manif.short_name, 'Padrón'); assert.strictEqual(manif.start_url, r + '/'); assert.strictEqual(manif.theme_color, '#132a4e');
  assert.deepStrictEqual(manif.icons.map(i => i.sizes + ' ' + i.purpose), ['192x192 any', '512x512 any', '192x192 maskable', '512x512 maskable']);
  for (const i of manif.icons.concat([{ src: '/img/padron-180.png' }])) assert.ok(fs.existsSync(path.join(dir, 'publico', 'cid-padron', i.src)), i.src);
  assert.ok(unico.indexOf('apple-touch-icon" sizes="180x180"') > 0 && unico.indexOf('apple-mobile-web-app-title" content="Padrón"') > 0);
  assert.ok(portada.indexOf('script.google.com') < 0, 'la portada no lleva direcciones /exec');
  const fb = JSON.parse(fs.readFileSync(path.join(dir, 'firebase.json'), 'utf8'));
  assert.deepStrictEqual(fb.hosting.map(h => h.target), ['cid-padron', sitio.sitio]);
  console.log('ok   manifiesto, íconos y firebase.json');
  await b.close(); console.log('\nDirección corta: todas las pruebas pasaron.');
})().catch(e => { console.log('FALLA ' + e.message); process.exit(1); });
