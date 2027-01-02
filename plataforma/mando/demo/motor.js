/* © Centro de Ingeniería Democrática. Demo de Padrón · Mando, para los actores de prueba.
   · Tres ayuntamientos INVENTADOS corren el MISMO servidor del padrón (demo/servidor.js) dentro de este navegador,
     sobre la imitación de Apps Script (demo/google.js). El directorio también se imita aquí. Nada sale a Google ni a internet.
   · La app es la de producción (admin.js); aquí solo se le contesta. La entrada con Google se simula (en la real,
     solo pasa la cuenta de Google del CID). Las claves de mando de la demo se inventan al azar en este navegador.
   · Comentarios: botón 💬 en cada pantalla. Se guardan en este navegador y se mandan por WhatsApp o se copian.
   · Lo que se haga queda en este navegador (prefijo pm_demo) hasta tocar «Volver a empezar».
   Reglas de la casa: sin JS dentro del HTML, todo texto pasa por esc(). */
(function () {
  'use strict';
  var EST = 'pm_demo:estado', COM = 'pm_demo:comentarios';
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function azar(n) { var a = crypto.getRandomValues(new Uint8Array(n)), s = ''; a.forEach(function (x) { s += ('0' + x.toString(16)).slice(-2); }); return s; }
  function dia(d) { return new Date(Date.now() + d * 864e5).toISOString().slice(0, 10); }
  var EXEC = function (letra) { return 'https://script.google.com/macros/s/DEMO' + new Array(27).join(letra) + '/exec'; };

  /* ---------- Ayuntamientos inventados ---------- */
  var MUNIS = [
    {n: 'Ayuntamiento de San Isidro (demo)', l: 'S', gente: [['Lucía Ramírez', 'responsable', ['DIF']], ['Marco Flores', 'capturista', ['DIF']], ['Ana Torres', 'capturista', ['Desarrollo Social o Bienestar']], ['Contraloría', 'consulta', []]],
      ben: 48, revisar: 3, sol: [[-45, 'Recibida'], [-40, 'En proceso'], [-5, 'Recibida']], ev: [[-3, 'Abierto'], [6, 'Abierto']], ent: 63, entRev: 2},
    {n: 'Ayuntamiento de Santa Clara (demo)', l: 'C', gente: [['Jorge Medina', 'responsable', ['Salud']], ['Rosa Díaz', 'capturista', ['Salud']]],
      ben: 21, revisar: 0, sol: [[-8, 'Recibida']], ev: [[10, 'Abierto']], ent: 17, entRev: 0},
    {n: 'Ayuntamiento de Valle Verde (demo)', l: 'V', gente: [['Elena Cruz', 'capturista', ['Educación']]],
      ben: 0, revisar: 0, sol: [], ev: [], ent: 0, entRev: 0, nuevo: true}
  ];
  var NOMBRES = ['María', 'José', 'Guadalupe', 'Juan', 'Rosa', 'Pedro', 'Carmen', 'Luis', 'Teresa', 'Miguel', 'Isabel', 'Raúl'];
  var APELL = ['Hernández', 'García', 'Martínez', 'López', 'González', 'Pérez', 'Sánchez', 'Romero', 'Morales', 'Ortiz'];

  function nuevoEstado() {
    var est = {munis: [], dir: {pase: '', ses: [], bita: [], vigente: ''}};
    MUNIS.forEach(function (m) {
      var st = {hojas: {}, props: {}, archivos: {}}, exec = EXEC(m.l), S = self.PadronServidor(self.GoogleDemo(st, exec));
      S.instalar_(m.n, ''); S.ponConfig_('URL_EXEC', exec);
      m.gente.forEach(function (g) { S.creaUsuario_(null, g[0], g[1], g[2]); });
      for (var i = 0; i < m.ben; i++) S.agrega_('Beneficiarios', {id: 'B-DEMO' + i, tipo: 'persona', nombre: NOMBRES[i % 12] + ' ' + APELL[i % 10] + ' ' + APELL[(i * 3) % 10],
        localidad: 'Centro', estado: i < m.revisar ? 'Revisar' : 'Activo', activo: 'SI', alta_ts: dia(-i), area_alta: 'DIF', alta_por: 'demo'});
      m.sol.forEach(function (s, i) { S.agrega_('Solicitudes', {id: 'S-DEMO' + i, beneficiario_id: 'B-DEMO' + i, area: 'DIF', fecha: dia(s[0]), descripcion: 'Apoyo (demo)', estatus: s[1]}); });
      m.ev.forEach(function (e, i) { S.agrega_('Eventos', {id: 'E-DEMO' + i, nombre: 'Entrega de despensas (demo)', area: 'DIF', fecha: dia(e[0]), estado: e[1]}); });
      for (var j = 0; j < m.ent; j++) S.agrega_('Entregas', {id: 'T-DEMO' + j, beneficiario_id: 'B-DEMO' + (j % Math.max(1, m.ben)), fecha: dia(-j), cantidad: 1, unidad: 'despensa', area: 'DIF', capturista: 'demo', estado: j < m.entRev ? 'Revisar' : 'Entregada', ts: dia(-j)});
      if (!m.nuevo) {
        st.props.MAESTRA_OK = String(Date.now() - 2 * 36e5);
        var clave = 'demo-' + azar(12); S.doPost({postData: {contents: JSON.stringify({a: 'fijarClave', nueva: clave, d: 'demo'})}});
        est.munis.push({st: st, exec: exec, clave: clave});
      } else est.munis.push({st: st, exec: exec, clave: ''});
    });
    return est;
  }
  var E = null; try { E = JSON.parse(ls(EST) || 'null'); } catch (e) { E = null; }
  if (!E || !E.munis) { E = nuevoEstado(); guarda(); }
  function guarda() { ls(EST, JSON.stringify(E)); }
  /* Un ayuntamiento sin clave de mando la espera 30 minutos (estándar); en la demo esa ventana se reabre cada vez. */
  E.munis.forEach(function (m) { if (!m.clave) m.st.props.VENTANA_MANDO = String(Date.now() + 30 * 60000); });
  var SERV = E.munis.map(function (m) { return self.PadronServidor(self.GoogleDemo(m.st, m.exec)); });
  function servidorDe(url) { for (var i = 0; i < E.munis.length; i++) { var m = E.munis[i]; if (m.exec === url || '/api/' + /\/s\/([A-Za-z0-9_-]+)\/exec$/.exec(m.exec)[1] === url) return SERV[i]; } return null; }

  /* ---------- Directorio imitado (como plataforma/directorio/Directorio.gs: pase de un uso → sesión) ---------- */
  function registroDe(i) { var a = E.munis[i].st.archivos, k = Object.keys(a).filter(function (x) { return a[x].nombre === 'Padrón · registro.json'; })[0]; try { return JSON.parse(a[k].contenido); } catch (e) { return {}; } }
  function directorio(d) {
    var D = E.dir;
    if (d.a === 'estado') return {ok: true, google: true};
    if (d.a === 'canjear') { if (!D.pase || d.pase !== D.pase) return {ok: false, paseMalo: true}; D.pase = ''; var s = azar(32); D.ses = D.ses.concat(s).slice(-5); return {ok: true, ses: s}; }
    if (D.ses.indexOf(d.ses) < 0) return {ok: false, sesionMala: true};
    if (d.a === 'salir') { D.ses = D.ses.filter(function (x) { return x !== d.ses; }); return {ok: true}; }
    if (d.a === 'lista') {
      var mun = E.munis.map(function (m, i) {
        var r = registroDe(i), id = /\/s\/([A-Za-z0-9_-]+)\/exec$/.exec(m.exec)[1];
        if (m.clave && self.Boveda && self.Boveda.abierta() && !self.Boveda.clave(id)) self.Boveda.ponClave(id, m.clave); // la demo ya trae la clave de mando
        return Object.assign({id: 'REGDEMO' + i, cuenta: 'cid.demo' + i + '@ejemplo.mx', ajeno: false, oculto: false, visto: dia(0)}, r, {exec: m.exec});
      });
      return {ok: true, municipios: mun, versiones: [], vigente: D.vigente || (mun[0] && mun[0].version) || '', accesos: mun.map(function (m) { return m.cuenta; }), bitacora: D.bita.slice().reverse()};
    }
    if (d.a === 'anotar') { D.bita.push({f: new Date().toLocaleString('es-MX'), t: String(d.texto || '').slice(0, 200)}); return {ok: true}; }
    if (d.a === 'vigente') { D.vigente = String(d.version || ''); return {ok: true}; }
    return {ok: false, error: 'En la demo esto no se hace.'};
  }
  function json(o) { return Promise.resolve(new Response(JSON.stringify(o), {headers: {'content-type': 'application/json'}})); }
  var fetchReal = self.fetch.bind(self);
  self.fetch = function (url, op) {
    var u = String(url), body = {}; try { body = JSON.parse(op && op.body || '{}'); } catch (e) { body = {}; }
    if (u === self.PADRON_DIRECTORIO) { var r = directorio(body); guarda(); return json(r); }
    var S = servidorDe(u);
    if (S) { var out; try { out = JSON.parse(S.doPost({postData: {contents: JSON.stringify(body)}}).contenido); } catch (e) { out = {ok: false, error: 'Falla en la demo'}; } guarda(); return json(out); }
    return fetchReal(url, op);
  };
  /* «Entrar con Google» simulado: en la app real, Google comprueba la cuenta del CID y regresa con un pase. */
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a.go');
    if (a && a.getAttribute('href') === self.PADRON_DIRECTORIO_ENTRAR) { ev.preventDefault(); E.dir.pase = azar(32); guarda(); location.hash = 'pase=' + E.dir.pase; location.reload(); }
  }, true);
  /* Lo que en la app real abre otra pestaña (app del ayuntamiento o WhatsApp): aquí se explica. */
  self.open = function () {
    return {close: function () {}, set opener(x) {}, set location(u) { explica(String(u)); }};
  };
  function explica(u) {
    var t = /wa\.me|whatsapp/.test(u) ? 'Aquí se abriría WhatsApp con el mensaje y el enlace personal listos para mandar. En la demo no se manda nada.'
      : /[?&]u=/.test(u) ? 'Aquí se abriría la app del ayuntamiento con un acceso temporal de 2 horas (como administrador, o «ver como» solo para mirar). En la demo no se abre: la app de captura tiene su propia demo.'
      : 'Aquí se abriría otra página. En la demo no se abre.';
    ventana('<h3>En la app real…</h3><p>' + esc(t) + '</p>', 'Entendido');
  }

  /* ---------- Guía y comentarios para los actores de prueba ---------- */
  var GUIA = [
    ['Entrar', 'En la app real solo entra la cuenta de Google del CID. Sin PIN ni claves que memorizar.'],
    ['Inicio', 'Una tarjeta por ayuntamiento: personas, entregas, lo vencido (rojo) y lo que requiere atención (amarillo). Lo más urgente va primero.'],
    ['Tocar un ayuntamiento', 'Entra como su administrador (en otra pestaña) sin conocer su enlace.'],
    ['⚙️ Mando', 'Personas por tipo, nuevo enlace, WhatsApp, «Ver como» cada tipo de usuario (solo mirar), bitácora del ayuntamiento y versiones.'],
    ['Datos', 'Todo es inventado. Lo que hagas se guarda solo en este navegador hasta «Volver a empezar».']
  ];
  function lista() { try { return JSON.parse(ls(COM) || '[]'); } catch (e) { return []; } }
  function pantalla() { var h = document.querySelector('#app h2'); return h ? h.textContent.slice(0, 60) : 'Inicio'; }
  function ventana(h, cerrar) {
    var v = document.getElementById('demo-v'); if (v) v.remove();
    v = document.createElement('div'); v.id = 'demo-v'; v.className = 'demo-velo';
    v.innerHTML = '<div class="demo-caja" role="dialog" aria-modal="true">' + h + '<button type="button" class="go gris" data-demo="cerrar">' + esc(cerrar || 'Cerrar') + '</button></div>';
    document.body.appendChild(v);
  }
  function comentarios() {
    var L = lista();
    ventana('<h3>💬 Tu comentario</h3><p class="mut">Pantalla: <b>' + esc(pantalla()) + '</b>. ¿Qué no se entiende, qué falta o qué sobra?</p>' +
      '<textarea id="demo-txt" rows="4" maxlength="800" placeholder="Escribe aquí…"></textarea>' +
      '<button type="button" class="go v" data-demo="guardar">Guardar comentario</button>' +
      (L.length ? '<h3>Tus comentarios (' + L.length + ')</h3><ol class="demo-l">' + L.map(function (c) { return '<li><small>' + esc(c.p) + '</small><br>' + esc(c.t) + '</li>'; }).join('') + '</ol>' +
        '<button type="button" class="go" data-demo="wa">Mandar todos por WhatsApp</button><button type="button" class="go" data-demo="copiar">Copiar todos</button>' : ''));
  }
  function textoTodos() { return 'Comentarios de la demo de Padrón · Mando:\n' + lista().map(function (c, i) { return (i + 1) + '. [' + c.p + '] ' + c.t; }).join('\n'); }
  function guia() {
    ventana('<h3>Cómo probar la demo</h3><ol class="demo-l">' + GUIA.map(function (g) { return '<li><b>' + esc(g[0]) + ':</b> ' + esc(g[1]) + '</li>'; }).join('') + '</ol>' +
      '<p class="mut">Deja un comentario en cada pantalla con el botón 💬.</p><button type="button" class="go" data-demo="reiniciar">Volver a empezar (borra lo hecho en la demo)</button>');
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-demo]'); if (!b) return;
    var q = b.getAttribute('data-demo');
    if (q === 'cerrar') return document.getElementById('demo-v').remove();
    if (q === 'comentar') return comentarios();
    if (q === 'guia') return guia();
    if (q === 'guardar') { var t = (document.getElementById('demo-txt').value || '').trim(); if (!t) return; var L = lista(); L.push({p: pantalla(), t: t, f: new Date().toISOString()}); ls(COM, JSON.stringify(L.slice(-100))); return comentarios(); }
    if (q === 'wa') { location.href = 'https://wa.me/?text=' + encodeURIComponent(textoTodos()); return; }
    if (q === 'copiar') { (navigator.clipboard ? navigator.clipboard.writeText(textoTodos()) : Promise.reject()).then(function () { b.textContent = 'Copiado ✓'; }, function () { b.textContent = 'No se pudo copiar'; }); return; }
    if (q === 'reiniciar') { if (b.getAttribute('data-ok') !== '1') { b.setAttribute('data-ok', '1'); b.textContent = '¿Seguro? Toca otra vez'; return; } ls(EST, null); try { localStorage.removeItem('pm_demo_boveda2'); indexedDB.deleteDatabase('padron-mando-demo'); } catch (e) {} location.replace(location.pathname); }
  });
  document.addEventListener('DOMContentLoaded', function () {
    var f = document.createElement('div'); f.className = 'demo-franja';
    f.innerHTML = '<span>DEMO · datos inventados</span><button type="button" data-demo="guia">Cómo probar</button><button type="button" data-demo="comentar">💬 Comentar</button>';
    document.body.appendChild(f);
    if (!ls('pm_demo:visto')) { ls('pm_demo:visto', '1'); setTimeout(guia, 300); }
  });
})();
