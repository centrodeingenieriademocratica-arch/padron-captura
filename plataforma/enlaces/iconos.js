/* Saca los 5 PNG del ícono del Padrón (sección 10 del estándar): 180 (iPhone), 192, 512 y maskable 192 y 512.
   Uso: node plataforma/enlaces/iconos.js   (necesita playwright). Fuente única: img/padron-icono.svg.
   En el maskable el objeto va más chico (80 %) para que Android no lo corte; el fondo marino sigue a sangre. */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const dir = path.join(__dirname, 'img'), svg = fs.readFileSync(path.join(dir, 'padron-icono.svg'), 'utf8');
const datos = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
const salida = [['padron-180.png', 180, 1], ['padron-192.png', 192, 1], ['padron-512.png', 512, 1],
  ['padron-maskable-192.png', 192, 0.8], ['padron-maskable-512.png', 512, 0.8]];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ deviceScaleFactor: 1 });
  for (const [nombre, lado, escala] of salida) {
    await p.setViewportSize({ width: lado, height: lado });
    const s = Math.round(lado * escala), m = Math.round((lado - s) / 2);
    await p.setContent('<html><body style="margin:0;background:#132a4e"><img src="' + datos + '" style="position:absolute;left:' + m + 'px;top:' + m + 'px;width:' + s + 'px;height:' + s + 'px"></body></html>');
    await p.waitForFunction(() => document.images[0].complete);
    await p.screenshot({ path: path.join(dir, nombre), omitBackground: false });
    console.log('ok ' + nombre);
  }
  await b.close();
})().catch(e => { console.log('FALLA ' + e.message); process.exit(1); });
