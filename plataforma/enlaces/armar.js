/* Arma las direcciones del padrón para Firebase Hosting, proyecto «cid-enlaces» (cuenta del CID).
   Uso: node armar.js   → crea publico/ y firebase.json. Después: firebase deploy --only hosting
   1) Sitio único cid-padron.web.app (orden 38 del Arquitecto): https://cid-padron.web.app/<ruta>/<nombre>-<código>,
      con manifiesto e ícono propios por ayuntamiento (orden 39), para instalarla en el celular.
   2) Sitios viejos por ayuntamiento (cid-padron-<municipio>.web.app): se siguen armando, porque los enlaces
      ya entregados no cambian de dirección. Un ayuntamiento nuevo solo usa el sitio único («sitio» vacío).
   Ayuntamiento nuevo: agregar su renglón en sitios.json (ruta, municipio, dirección /exec) y volver a correr esto. */
const fs = require('fs'), path = require('path');
const aqui = __dirname, sitios = JSON.parse(fs.readFileSync(path.join(aqui, 'sitios.json'), 'utf8'));
const plantilla = fs.readFileSync(path.join(aqui, 'plantilla.html'), 'utf8');
const UNICO = 'cid-padron', ORIGEN = 'https://' + UNICO + '.web.app';
const ICONOS = ['padron-180.png', 'padron-192.png', 'padron-512.png', 'padron-maskable-192.png', 'padron-maskable-512.png'];
const SEGURIDAD = [
  { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'X-Frame-Options', value: 'DENY' }];
/* Sin Permissions-Policy: la app vive en un marco de *.googleusercontent.com y necesita ubicación y cámara. */
const llenar = (v) => Object.keys(v).reduce((h, k) => h.split('{{' + k + '}}').join(v[k]), plantilla);
const escribir = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
const valido = (s) => /^[a-z0-9-]+$/.test(s.ruta || '') && /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(s.exec || '') && s.municipio;
fs.rmSync(path.join(aqui, 'publico'), { recursive: true, force: true });

// 1) Sitio único cid-padron.web.app
const base = path.join(aqui, 'publico', UNICO), rewrites = [], lista = [];
for (const n of ICONOS) { fs.mkdirSync(path.join(base, 'img'), { recursive: true }); fs.copyFileSync(path.join(aqui, 'img', n), path.join(base, 'img', n)); }
for (const s of sitios) {
  if (!valido(s)) throw new Error('Renglón inválido en sitios.json: ' + JSON.stringify(s.ruta || s.sitio));
  if (lista.indexOf(s.ruta) >= 0) throw new Error('Ruta repetida: ' + s.ruta);
  lista.push(s.ruta);
  const r = '/' + s.ruta + '/';
  escribir(path.join(base, s.ruta, 'index.html'), llenar({ MUNICIPIO: s.municipio, EXEC: s.exec, RUTA: s.ruta, ORIGEN,
    ICONO: '/img/padron-192.png', ICONO180: '/img/padron-180.png', MANIFIESTO: '\n<link rel="manifest" href="' + r + 'manifest.json">' }));
  escribir(path.join(base, s.ruta, 'manifest.json'), JSON.stringify({
    name: 'Padrón de beneficiarios · ' + s.municipio, short_name: 'Padrón', lang: 'es', id: r, start_url: r, scope: r,
    display: 'standalone', background_color: '#132a4e', theme_color: '#132a4e',
    icons: [{ src: '/img/padron-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/img/padron-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/img/padron-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/img/padron-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 2) + '\n');
  fs.copyFileSync(path.join(aqui, 'img', 'padron-192.png'), path.join(base, s.ruta, 'icono.png')); // favicon que pide el servidor (URL_CORTA/icono.png)
  rewrites.push({ source: '/' + s.ruta + '/**', destination: '/' + s.ruta + '/index.html' }, { source: '/' + s.ruta, destination: '/' + s.ruta + '/index.html' });
}
// Portada: no lista ayuntamientos ni enlaces; solo dice que se abre con el enlace personal.
escribir(path.join(base, 'index.html'), llenar({ MUNICIPIO: 'CID', EXEC: 'https://script.google.com/macros/s/sin-servidor/exec', RUTA: '', ORIGEN,
  ICONO: '/img/padron-192.png', ICONO180: '/img/padron-180.png', MANIFIESTO: '' }).replace("var EXEC = 'https://script.google.com/macros/s/sin-servidor/exec';", 'return;'));
rewrites.push({ source: '**', destination: '/index.html' });
const hosting = [{ target: UNICO, public: 'publico/' + UNICO, cleanUrls: true, rewrites,
  headers: [{ source: '**', headers: SEGURIDAD.concat([{ key: 'Cache-Control', value: 'no-cache' }]) },
    { source: '/img/**', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] }] }];
const targets = {}; /* cid-padron vive en el proyecto cid-enlaces-2 (cid-enlaces llegó al tope de 36 sitios, 2-ene-2027) */

// 2) Sitios viejos (solo los renglones que traen «sitio»)
for (const s of sitios.filter(x => x.sitio)) {
  if (!/^[a-z0-9-]+$/.test(s.sitio)) throw new Error('Sitio inválido: ' + s.sitio);
  const dir = path.join(aqui, 'publico', s.sitio);
  escribir(path.join(dir, 'index.html'), llenar({ MUNICIPIO: s.municipio, EXEC: s.exec, RUTA: '', ORIGEN: 'https://' + s.sitio + '.web.app',
    ICONO: '/icono.png', ICONO180: '/icono.png', MANIFIESTO: '' }));
  fs.copyFileSync(path.join(aqui, 'icono.png'), path.join(dir, 'icono.png'));
  hosting.push({ target: s.sitio, public: 'publico/' + s.sitio, cleanUrls: true,
    rewrites: [{ source: '**', destination: '/index.html' }],
    headers: [{ source: '/', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }] });
  targets[s.sitio] = [s.sitio];
}
fs.writeFileSync(path.join(aqui, 'firebase.json'), JSON.stringify({ hosting }, null, 2) + '\n');
fs.writeFileSync(path.join(aqui, '.firebaserc'), JSON.stringify({ projects: { default: 'cid-enlaces' },
  targets: { 'cid-enlaces': { hosting: targets }, 'cid-enlaces-2': { hosting: { [UNICO]: [UNICO] } } } }, null, 2) + '\n');
console.log('Listo: ' + lista.map(r => ORIGEN + '/' + r + '/').concat(sitios.filter(x => x.sitio).map(s => 'https://' + s.sitio + '.web.app')).join(', '));
