/* © Centro de Ingeniería Democrática. Bóveda de Padrón · Mando (Pieza común 1.2 de Timón): las claves (de directorio y de mando de cada municipio)
   viven SOLO en este celular, cifradas con el PIN del dueño (PBKDF2 + AES-GCM, del propio navegador).
   Sin el PIN no se pueden leer. Nunca viajan a otro lado más que al servidor de su propio municipio (o al directorio).
   Se usa desde admin.js. Expone self.Boveda. */
(function () {
  'use strict';
  var K = 'pm_boveda', ITER = 310000, LLAVE = null, DATOS = null;
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(a) { var s = ''; new Uint8Array(a).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function deb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function derivar(pin, sal) {
    return crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({name: 'PBKDF2', salt: sal, iterations: ITER, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
    });
  }
  function guardar() {
    var iv = crypto.getRandomValues(new Uint8Array(12)), g = JSON.parse(ls(K));
    return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, LLAVE, enc.encode(JSON.stringify(DATOS))).then(function (c) {
      g.iv = b64(iv); g.c = b64(c); ls(K, JSON.stringify(g));
    });
  }
  self.Boveda = {
    existe: function () { return !!ls(K); },
    abierta: function () { return !!DATOS; },
    /* Crea la bóveda con un PIN nuevo. */
    crear: function (pin, datos) {
      var sal = crypto.getRandomValues(new Uint8Array(16));
      ls(K, JSON.stringify({v: 1, sal: b64(sal), iter: ITER, fallos: 0}));
      return derivar(pin, sal).then(function (k) { LLAVE = k; DATOS = datos || {dir: '', mun: {}}; return guardar(); });
    },
    /* Abre con el PIN. Tras 10 PIN equivocados seguidos se borra (las claves se vuelven a escribir). */
    abrir: function (pin) {
      var g = JSON.parse(ls(K) || 'null'); if (!g) return Promise.reject(new Error('sin bóveda'));
      return derivar(pin, deb64(g.sal)).then(function (k) {
        return crypto.subtle.decrypt({name: 'AES-GCM', iv: deb64(g.iv)}, k, deb64(g.c)).then(function (t) {
          LLAVE = k; DATOS = JSON.parse(dec.decode(t)); g.fallos = 0; ls(K, JSON.stringify(Object.assign(JSON.parse(ls(K)), {fallos: 0}))); return true;
        }, function () {
          g.fallos = (g.fallos || 0) + 1;
          if (g.fallos >= 10) { ls(K, null); return 'borrada'; }
          ls(K, JSON.stringify(g)); return 10 - g.fallos;
        });
      });
    },
    cerrar: function () { LLAVE = null; DATOS = null; },
    olvidarTodo: function () { LLAVE = null; DATOS = null; ls(K, null); },
    dir: function () { return DATOS ? DATOS.dir : ''; },
    ponDir: function (c) { DATOS.dir = c; return guardar(); },
    clave: function (id) { return DATOS && DATOS.mun[id] || ''; },
    ponClave: function (id, c) { if (c) DATOS.mun[id] = c; else delete DATOS.mun[id]; return guardar(); },
    cuantas: function () { return DATOS ? Object.keys(DATOS.mun).length : 0; }
  };
})();
