/* © Centro de Ingeniería Democrática. Bóveda de Padrón · Mando (Pieza común de Timón): la sesión (de la entrada con Google) y las claves de mando de
   cada municipio viven SOLO en este celular, cifradas (AES-GCM del propio navegador) con una llave que se crea aquí y que
   el navegador guarda sin dejarla sacar (no exportable, en IndexedDB). Desde el 2-dic-2026 ya no hay PIN: quien abre
   Mando es la cuenta de Google del CID. Nunca viajan a otro lado más que al servidor de su propio municipio (o al directorio).
   Se usa desde admin.js. Expone self.Boveda. */
(function () {
  'use strict';
  var DEMO = !!self.PADRON_DEMO, K = DEMO ? 'pm_demo_boveda2' : 'pm_boveda2', VIEJA = DEMO ? 'pm_demo_boveda' : 'pm_boveda', LLAVE = null, DATOS = null; // la demo no toca la bóveda real
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(a) { var s = ''; new Uint8Array(a).forEach(function (x) { s += String.fromCharCode(x); }); return btoa(s); }
  function deb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function base() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(DEMO ? 'padron-mando-demo' : 'padron-mando', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('llaves'); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    });
  }
  function tx(modo, f) {
    return base().then(function (db) {
      return new Promise(function (ok, no) {
        var t = db.transaction('llaves', modo), x = f(t.objectStore('llaves'));
        t.oncomplete = function () { ok(x && x.result); }; t.onerror = function () { no(t.error); };
      });
    });
  }
  function llave() {
    return tx('readonly', function (s) { return s.get('boveda'); }).then(function (k) {
      if (k) return k;
      return crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']).then(function (n) {
        return tx('readwrite', function (s) { s.put(n, 'boveda'); }).then(function () { return n; });
      });
    });
  }
  function guardar() {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, LLAVE, enc.encode(JSON.stringify(DATOS))).then(function (c) {
      ls(K, JSON.stringify({v: 2, iv: b64(iv), c: b64(c)}));
    });
  }
  self.Boveda = {
    abierta: function () { return !!DATOS; },
    /* Abre (o crea) la bóveda de este celular. La de antes (con PIN) ya no se puede leer sin PIN: se borra. */
    abrir: function () {
      ls(VIEJA, null);
      return llave().then(function (k) {
        LLAVE = k; var g = JSON.parse(ls(K) || 'null');
        if (!g) { DATOS = {ses: '', mun: {}}; return true; }
        return crypto.subtle.decrypt({name: 'AES-GCM', iv: deb64(g.iv)}, k, deb64(g.c)).then(function (t) {
          DATOS = JSON.parse(dec.decode(t)); DATOS.mun = DATOS.mun || {}; return true;
        }, function () { DATOS = {ses: '', mun: {}}; ls(K, null); return true; });
      });
    },
    olvidarTodo: function () { DATOS = {ses: '', mun: {}}; ls(K, null); return tx('readwrite', function (s) { s.delete('boveda'); }).then(function () { LLAVE = null; return llave().then(function (k) { LLAVE = k; }); }); },
    ses: function () { return DATOS ? DATOS.ses || '' : ''; },
    ponSes: function (s) { DATOS.ses = s || ''; return guardar(); },
    clave: function (id) { return DATOS && DATOS.mun[id] || ''; },
    ponClave: function (id, c) { if (c) DATOS.mun[id] = c; else delete DATOS.mun[id]; return guardar(); },
    cuantas: function () { return DATOS ? Object.keys(DATOS.mun).length : 0; }
  };
})();
