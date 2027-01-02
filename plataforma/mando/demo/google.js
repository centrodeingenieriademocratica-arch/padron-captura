/* © Centro de Ingeniería Democrática. Demo de Padrón · Mando: imitación de Google Apps Script DENTRO del navegador.
   Imita solo lo que usa el servidor del padrón (hojas, propiedades, caché, candado, utilidades y un Drive chico), igual que
   plataforma/pruebas/simulador.js. No habla con Google ni con nadie: todo queda en este navegador. Expone self.GoogleDemo. */
(function () {
  'use strict';
  /* SHA-256 síncrono (Apps Script calcula huellas sin esperar; la del navegador espera). */
  var K = [], H0 = [];
  (function () { var n = 2, c = 0; function frac(x) { return (x - Math.floor(x)) * 4294967296 | 0; }
    while (c < 64) { var p = true; for (var i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (c < 8) H0[c] = frac(Math.pow(n, 1 / 2)); K[c] = frac(Math.pow(n, 1 / 3)); c++; } n++; } })();
  function utf8(s) { return Array.from(new TextEncoder().encode(String(s))); }
  function sha256(bytes) {
    var m = bytes.slice(), l = m.length * 8; m.push(0x80); while (m.length % 64 !== 56) m.push(0);
    for (var i = 7; i >= 0; i--) m.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    var h = H0.slice(), w = new Array(64);
    for (var o = 0; o < m.length; o += 64) {
      for (var t = 0; t < 16; t++) w[t] = (m[o + t * 4] << 24) | (m[o + t * 4 + 1] << 16) | (m[o + t * 4 + 2] << 8) | m[o + t * 4 + 3];
      for (t = 16; t < 64; t++) { var a = w[t - 15], b = w[t - 2];
        var s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3), s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0; }
      var A = h[0], B = h[1], C = h[2], D = h[3], E = h[4], F = h[5], G = h[6], HH = h[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7)), ch = (E & F) ^ (~E & G);
        var t1 = (HH + S1 + ch + K[t] + w[t]) | 0, S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
        var t2 = (S0 + ((A & B) ^ (A & C) ^ (B & C))) | 0; HH = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0; }
      h[0] = (h[0] + A) | 0; h[1] = (h[1] + B) | 0; h[2] = (h[2] + C) | 0; h[3] = (h[3] + D) | 0; h[4] = (h[4] + E) | 0; h[5] = (h[5] + F) | 0; h[6] = (h[6] + G) | 0; h[7] = (h[7] + HH) | 0;
    }
    var out = []; h.forEach(function (x) { out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); }); return out;
  }
  function b64(bytes) { var s = ''; bytes.forEach(function (x) { s += String.fromCharCode(x & 255); }); return btoa(s); }
  function deb64(s) { return Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = crypto.getRandomValues(new Uint8Array(1))[0] % 16; return (c === 'x' ? r : (r & 3) | 8).toString(16); }); }

  /* Como Google Sheets: ' al inicio se quita; = o + al inicio sería fórmula. */
  function comoHoja(x) { return typeof x !== 'string' ? x : x[0] === "'" ? x.slice(1) : /^[=+]/.test(x) ? '#ERROR!' : x; }
  function Rango(h, r, c, nr, nc) { this.h = h; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
  Rango.prototype.getRow = function () { return this.r; };
  Rango.prototype.getValues = function () { var out = []; for (var i = 0; i < this.nr; i++) { var f = this.h.datos[this.r - 1 + i] || [], v = []; for (var j = 0; j < this.nc; j++) { var x = f[this.c - 1 + j]; v.push(x === undefined || x === null ? '' : x); } out.push(v); } return out; };
  Rango.prototype.setValue = function (x) { var f = this.h.datos[this.r - 1] || (this.h.datos[this.r - 1] = []); f[this.c - 1] = comoHoja(x); return this; };
  Rango.prototype.createTextFinder = function (t) { return new Buscador(this, String(t)); };
  function Buscador(rg, t) { this.rg = rg; this.t = t.toLowerCase(); this.entera = false; }
  Buscador.prototype.matchEntireCell = function (b) { this.entera = b; return this; };
  Buscador.prototype.matchCase = function () { return this; };
  Buscador.prototype.findAll = function () { var self_ = this, out = []; this.rg.getValues().forEach(function (f, i) { f.forEach(function (x, j) { var s = String(x).toLowerCase(); if (self_.entera ? s === self_.t : s.indexOf(self_.t) >= 0) out.push(new Rango(self_.rg.h, self_.rg.r + i, self_.rg.c + j, 1, 1)); }); }); return out; };
  Buscador.prototype.findNext = function () { return this.findAll()[0] || null; };
  function Hoja(n, datos) { this.n = n; this.datos = datos || []; }
  Hoja.prototype.getName = function () { return this.n; };
  Hoja.prototype.getLastRow = function () { return this.datos.length; };
  Hoja.prototype.getLastColumn = function () { return Math.max.apply(null, [0].concat(this.datos.map(function (f) { return f.length; }))); };
  Hoja.prototype.appendRow = function (f) { this.datos.push(f.map(comoHoja)); };
  Hoja.prototype.getRange = function (r, c, nr, nc) { return new Rango(this, r, c, nr || 1, nc || 1); };
  Hoja.prototype.setFrozenRows = function () {};

  /* estado = {hojas:{nombre:[[...]]}, props:{}, archivos:{}} (lo que se guarda en este navegador). */
  self.GoogleDemo = function (estado, exec) {
    var hojas = {}, cache = {};
    Object.keys(estado.hojas).forEach(function (n) { hojas[n] = new Hoja(n, estado.hojas[n]); });
    var libro = { getSheetByName: function (n) { return hojas[n] || null; },
      insertSheet: function (n) { hojas[n] = new Hoja(n); estado.hojas[n] = hojas[n].datos; return hojas[n]; },
      getOwner: function () { return {getEmail: function () { return 'municipio.demo@ejemplo.mx'; }}; },
      getEditors: function () { return ['municipio.demo@ejemplo.mx', 'cid.demo@ejemplo.mx'].map(function (e) { return {getEmail: function () { return e; }}; }); } };
    var A = estado.archivos;
    function archivo(id) { return {getId: function () { return id; }, setContent: function (t) { A[id].contenido = t; },
      getBlob: function () { return {getDataAsString: function () { return A[id].contenido; }}; }, addViewer: function () {}}; }
    return {
      SpreadsheetApp: {getActive: function () { return libro; }, getUi: function () { throw new Error('sin UI'); }},
      PropertiesService: {getScriptProperties: function () { var p = estado.props; return {getProperty: function (k) { return k in p ? p[k] : null; }, setProperty: function (k, v) { p[k] = String(v); }, deleteProperty: function (k) { delete p[k]; }}; }},
      CacheService: {getScriptCache: function () { return {get: function (k) { return cache[k] || null; }, put: function (k, v) { cache[k] = v; }, remove: function (k) { delete cache[k]; }}; }},
      LockService: {getScriptLock: function () { return {waitLock: function () {}, releaseLock: function () {}}; }},
      Utilities: {getUuid: uuid, DigestAlgorithm: {SHA_256: 'sha256'}, Charset: {UTF_8: 'utf8'}, sleep: function () {},
        computeDigest: function (alg, s) { return sha256(typeof s === 'string' ? utf8(s) : s); },
        base64Encode: function (b) { return b64(typeof b === 'string' ? utf8(b) : b); }, base64Decode: deb64,
        newBlob: function (bytes, tipo, nombre) { return {bytes: bytes, tipo: tipo, nombre: nombre}; },
        formatDate: function (d, tz) { return new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(d); }},
      DriveApp: {createFile: function (nombre, contenido) { var id = 'F' + Object.keys(A).length + 'demoxxxxxx'; A[id] = {nombre: nombre, contenido: contenido}; return archivo(id); },
        getFileById: function (id) { if (!A[id]) throw new Error('no existe'); return archivo(id); },
        getFolderById: function () { throw new Error('sin carpeta'); },
        createFolder: function () { return {getId: function () { return 'CARPETA'; }, createFile: function () { return {getId: function () { return 'FOTO'; }}; }}; }},
      ContentService: {MimeType: {JSON: 'json'}, createTextOutput: function (s) { return {setMimeType: function () { return this; }, contenido: s}; }},
      HtmlService: {XFrameOptionsMode: {ALLOWALL: 'ALLOWALL'}, createHtmlOutput: function (s) { var o = {contenido: s, setTitle: function () { return o; }, addMetaTag: function () { return o; }, setXFrameOptionsMode: function () { return o; }, setFaviconUrl: function () { return o; }}; return o; }},
      ScriptApp: {getService: function () { return {getUrl: function () { return exec; }}; }},
      UrlFetchApp: {fetch: function () { return {getResponseCode: function () { return 404; }, getContentText: function () { return ''; }}; }},
      Logger: {log: function () {}},
      console: console
    };
  };
})();
