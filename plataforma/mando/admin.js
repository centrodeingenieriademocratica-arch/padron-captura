/* © Centro de Ingeniería Democrática. Padrón · Mando: la app de mando del Padrón integral de beneficiarios (orden 36e).
   Copia de Timón · Mando (Pieza común 1.2, web/admin/admin.js) con lo propio del padrón: tarjeta, «entrar» y «ver como».
   · La lista de municipios la da el directorio: un Apps Script en la cuenta del CID con Drive solo para leer
     (plataforma/directorio/Directorio.gs, dirección en config.js → PADRON_DIRECTORIO). Arma la lista con el registro chico que cada
     municipio comparte con el CID. Los números de cada municipio los da SU servidor (acción «resumen»).
   · Se entra con la cuenta de Google del CID (como Timón · Mando desde el 2-dic-2026): la implementación «Entrar» del directorio
     (PADRON_DIRECTORIO_ENTRAR) da un pase de un solo uso que aquí se cambia por una sesión. La sesión y las claves de mando de
     cada municipio viven SOLO en este celular, cifradas (boveda.js). Cada municipio guarda solo la huella de su clave.
   · Desde aquí: agregar un municipio (darle acceso de lectura a la maestra), poner su clave de mando, entrar a su vista de
     administrador, «ver como», cambiar la versión vigente (publicar o volver a una anterior) y ver la bitácora de mando.
   Reglas de la casa: sin JS dentro del HTML, todo texto pasa por esc(), botones con data-a y su función en ACC. */
(function () {
'use strict';
var app = document.getElementById('app'), DIR = self.PADRON_DIRECTORIO, ENTRAR = self.PADRON_DIRECTORIO_ENTRAR || '', B = self.Boveda;
var LOCAL = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
var EXEC_RE = /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{20,})\/exec$/;
var D = null, R = {}, UI = {vista: 'inicio', error: ''}, ACC = {};

/* ---------- utilidades ---------- */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
function put(h) { app.innerHTML = h; }
function val(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
function toast(t) { var e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.appendChild(e); setTimeout(function () { e.remove(); }, 2600); }
// Id al azar de este aparato: el municipio guarda solo su huella corta (freno y bitácora de entradas).
function dispositivo() { var d = ls('pm_d'); if (!d) { d = ''; for (var i = 0; i < 20; i++) d += 'abcdefghjkmnpqrstuvwxyz23456789'.charAt(Math.floor(Math.random() * 31)); ls('pm_d', d); } return d; }
function post(url, o) { return fetch(url, {method: 'POST', body: JSON.stringify(o), headers: {'Content-Type': 'text/plain;charset=utf-8'}, redirect: 'follow'}).then(function (r) { return r.json(); }); }
function dir(o) { o.ses = B.ses(); return post(DIR, o); }
function idDe(m) { var x = EXEC_RE.exec(m && m.exec || ''); return x ? x[1] : ''; }
function apiDe(m) { var id = idDe(m); return !id ? '' : LOCAL ? '/api/' + id : m.exec; }
// Si dos registros dicen ser el mismo servidor, gana el de una cuenta con acceso a la maestra (una copia ajena no hereda la clave).
function mun(id) { var L = ((D && D.municipios) || []).filter(function (m) { return idDe(m) === id; }); return L.filter(function (m) { return !m.ajeno; })[0] || L[0]; }
function fechaHoy() { return new Date().toLocaleDateString('es-MX', {weekday: 'long', day: 'numeric', month: 'long'}); }
function cab(conMenu) { return '<header class="marca"><div class="lk"><img class="t" src="/img/padron-mando-192.png" alt=""></div><div class="tx"><small>Centro de Ingeniería Democrática</small><b>Padrón · Mando</b></div>' + (conMenu ? '<button class="sal" type="button" data-a="menu" aria-label="Mando y ajustes">⚙️</button>' : '') + '</header>'; }
function plural(n, s, p) { return n + ' ' + (n === 1 ? s : (p || s + 's')); }
function campo(id, txt, tipo, extra) { return '<label class="campo"><span>' + txt + '</span><input id="' + id + '" type="' + (tipo || 'password') + '" autocomplete="off" autocapitalize="off" spellcheck="false"' + (extra || '') + '></label>'; }
function err() { return UI.error ? '<p class="err">' + esc(UI.error) + '</p>' : ''; }
function boton(a, t, v, cls) { return '<button class="' + (cls || 'go v') + '" type="button" data-a="' + a + '"' + (v ? ' data-v="' + esc(v) + '"' : '') + '>' + t + '</button>'; }
function volver() { return boton('aInicio', 'Volver', '', 'go gris'); }
function ocupado(b, t) { if (b) { b.disabled = true; b.textContent = t || 'Un momento…'; } }
function dosToques(b, t) { if (b.getAttribute('data-ok') === '1') return true; b.setAttribute('data-ok', '1'); b.textContent = t || '¿Seguro? Toca otra vez'; return false; }
/* ---------- 0. Arranque: entrar con la cuenta de Google del CID ---------- */
function arranque() {
  if (!DIR || /PENDIENTE/.test(DIR)) return put(cab() + '<div class="vacio"><div class="em">🧭</div><h2>Falta conectar el directorio</h2><p class="mut">Hay que publicar el Apps Script «Padrón · Directorio» en la cuenta del CID y poner su dirección en config.js (plataforma/INSTALAR.md).</p></div>');
  var m = /^#pase=([a-f0-9]{64})$/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname); // el pase no se queda en la dirección ni en el historial
  B.abrir().then(function () {
    if (m) return canjea(m[1]);
    return B.ses() ? inicio() : entrar();
  }, function () { put(cab() + '<div class="vacio"><div class="em">🔒</div><h2>Este navegador no deja guardar datos</h2><p class="mut">Abre Padrón · Mando en Chrome normal (no en modo incógnito).</p></div>'); });
}
function entrar() {
  UI.vista = 'entrar';
  put(cab() + '<div class="card"><h2>Entra con tu cuenta de Google</h2><p class="aviso">Padrón · Mando se abre solo con la <b>cuenta de Google del CID</b>. Si Google te lo pide, entra con ella y luego toca «Entrar a Padrón · Mando».</p>' + err() +
    (ENTRAR && !/PENDIENTE/.test(ENTRAR) ? '<a class="go v" href="' + esc(ENTRAR) + '">Entrar con Google</a>' : '<p class="err">Falta poner la dirección «Entrar» del directorio en config.js.</p>') + '</div>');
}
function canjea(pase) {
  put(cab() + '<div class="carga"><div class="rueda"></div><p class="mut">Entrando…</p></div>');
  post(DIR, {a: 'canjear', pase: pase}).then(function (r) {
    if (!r || !r.ok) { UI.error = r && r.paseMalo ? 'Ese acceso ya se usó o venció. Vuelve a entrar con Google.' : (r && r.error) || 'No se pudo entrar.'; return entrar(); }
    return B.ponSes(r.ses).then(function () { UI.error = ''; toast('Listo: entraste con tu cuenta de Google.'); inicio(); });
  }, function () { UI.error = 'Sin conexión. Vuelve a intentar.'; entrar(); });
}

/* ---------- 2. Inicio: todos los municipios ---------- */
/* «Vencido» en el padrón: solicitudes sin respuesta en más de 30 días y eventos con fecha pasada sin cerrar.
   «Requiere atención»: personas en Revisar (posible duplicado) y entregas con alerta o para revisar. */
function vencidos(r) { return (r.solicitudes_vencidas || 0) + (r.eventos_vencidos || 0); }
function atencion(r) { return (r.beneficiarios_revisar || 0) + (r.entregas_revisar || 0) + (r.entregas_alerta || 0); }
function urgencia(r) { return r && r.ok ? (r.alertas || 0) * 6 + vencidos(r) * 3 + atencion(r) + (r.admins ? 0 : 2) + (estadoCargador(r).mal ? 2 : 0) : -1; }
/* Pieza 1.2: versión que corre el municipio y si su cargador está al día (lee la maestra) o «sin contacto desde…». */
function estadoCargador(r) {
  var c = r && r.cargador, vig = D && D.vigente, ver = r && r.version || '';
  if (vig && ver && ver !== vig) return {mal: true, t: 'corre ' + ver + ' (la vigente es ' + vig + ')'};
  if (!c) return {mal: true, t: (ver ? ver + ' · ' : '') + 'cargador viejo: no informa'};
  if (!c.ultima) return {mal: true, t: ver + ' · el cargador aún no lee la maestra'};
  if (c.horas > 7) return {mal: true, t: ver + ' · sin contacto con la maestra desde ' + fechaCorta(c.ultima)}; // el cargador del padrón renueva cada 6 h
  return {mal: false, t: ver + ' · cargador al día'};
}
function fechaCorta(t) { var d = new Date(String(t).replace(' ', 'T')); return isNaN(d) ? t : d.toLocaleDateString('es-MX', {day: 'numeric', month: 'short'}) + ' ' + d.toLocaleTimeString('es-MX', {hour: '2-digit', minute: '2-digit'}); }
function color(r) { if (r && r.ok && r.alertas) return 'r'; if (!r || !r.ok) return ''; var u = urgencia(r); return vencidos(r) || u >= 6 ? 'r' : u > 0 ? 'a' : 'v'; }
function inicio() {
  UI.vista = 'inicio';
  if (!D) put(cab(true) + '<div class="carga"><div class="rueda"></div><p class="mut">Buscando tus municipios…</p></div>');
  return dir({a: 'lista'}).then(function (r) {
    if (r && (r.sesionMala || r.claveMala)) { UI.error = 'Tu sesión venció. Vuelve a entrar con Google.'; D = null; return B.ponSes('').then(entrar); }
    if (!r || !r.ok) throw new Error((r && r.error) || 'directorio');
    D = r; pinta();
    return Promise.all(D.municipios.map(function (m) {
      var id = idDe(m), cl = B.clave(id); if (!id || !cl || m.oculto || m.clave !== 'lista') return null;
      return post(apiDe(m), {a: 'resumen', clave: cl, d: dispositivo()}).then(function (x) {
        R[id] = x && x.ok ? x : {error: x && (x.claveMala || x.inactivo) ? 'clave' : 'fallo'}; pinta();
      }, function () { R[id] = {error: 'red'}; pinta(); });
    }));
  }).catch(function (e) {
    put(cab(true) + '<div class="vacio"><div class="em">📶</div><h2>No pude abrir el directorio</h2><p class="mut">' + esc(e && e.message && e.message !== 'directorio' && !/fetch|network/i.test(e.message) ? e.message : 'Revisa tu internet y vuelve a intentar.') + '</p>' + boton('actualizar', 'Volver a intentar', '', 'go') + '</div>');
  });
}
function pinta() {
  if (UI.vista !== 'inicio' || !D) return;
  var L = D.municipios.filter(function (m) { return !m.oculto && (!m.ajeno || mun(idDe(m)) === m); }); // una copia ajena de un municipio conocido no sale
  var listos = L.map(function (m) { return R[idDe(m)]; }).filter(function (r) { return r && r.ok; });
  var venc = listos.reduce(function (s, r) { return s + vencidos(r); }, 0);
  var aten = listos.reduce(function (s, r) { return s + atencion(r); }, 0);
  var h = cab(true) + '<p class="mut" style="margin:0">' + esc(fechaHoy()) + '</p><div class="tot"><div><b>' + L.length + '</b><span>' + (L.length === 1 ? 'municipio' : 'municipios') + '</span></div>' +
    '<div class="r"><b>' + venc + '</b><span>vencidos</span></div><div class="a"><b>' + aten + '</b><span>piden atención</span></div></div>';
  if (!L.length) h += '<div class="card"><h2>Aún no hay municipios</h2><p class="aviso">Toca ⚙️ → «Agregar municipio» con la cuenta de Google del municipio. Cuando ahí se instale el padrón, aparecerá aquí solo.</p></div>';
  L.slice().sort(function (a, b) { return urgencia(R[idDe(b)]) - urgencia(R[idDe(a)]) || (a.municipio < b.municipio ? -1 : 1); }).forEach(function (m) { h += tarjeta(m); });
  h += '<div class="barra-sup"><button class="btn" type="button" data-a="actualizar">🔄 Actualizar</button></div>';
  put(h);
}
function tarjeta(m) {
  var id = idDe(m), r = R[id], nombre = esc(m.municipio || m.cuenta), cl = B.clave(id);
  if (!id) return '<div class="mun nuevo"><div class="c"><h2>' + nombre + '</h2><span class="chip">Nuevo</span></div><p class="pie">Instalado; falta publicarlo como aplicación web en su Apps Script.</p></div>';
  // Registro de una cuenta a la que el CID no dio acceso a la maestra: puede ser ajeno, no se le manda ninguna clave.
  if (m.ajeno && !cl) return '<div class="mun r"><div class="c"><h2>' + nombre + '</h2><span class="chip r">Revisar</span></div><p class="pie">Su cuenta (' + esc(m.cuenta) + ') no tiene acceso a la maestra. No le escribo clave: si es tuyo, dale acceso en ⚙️ → «Agregar municipio»; si no lo reconoces, ocúltalo.</p></div>';
  if (m.clave === 'falta' && m.ventana) return '<button type="button" class="mun nuevo" data-a="pideClave" data-v="' + esc(id) + '"><div class="c"><h2>' + nombre + '</h2><span class="chip">Nuevo</span></div><p class="pie">Está esperando su clave de mando. Toca para inventarla.</p></button>';
  if (m.clave === 'falta') return '<div class="mun a"><div class="c"><h2>' + nombre + '</h2><span class="chip a">Sin clave</span></div><p class="pie">No tiene clave de mando. En su Apps Script ejecuta «nuevaClaveDeMando» y toca 🔄 en menos de 15 minutos.</p></div>';
  if (!cl || (r && r.error === 'clave')) return '<button type="button" class="mun a" data-a="pideClave" data-v="' + esc(id) + '"><div class="c"><h2>' + nombre + '</h2></div><p class="pie">' + (cl ? 'La clave guardada ya no entra. ' : '') + 'Toca para escribir su clave de mando.</p></button>';
  var t = '<a class="mun ' + color(r) + '" href="#" data-a="entrar" data-v="' + esc(id) + '"><div class="c"><h2>' + esc(r && r.municipio || m.municipio) + '</h2>';
  if (!r) return t + '<span class="mut peq">cargando…</span></div></a>';
  if (r.error) return t + '</div><p class="err">No contestó su servidor. Vuelve a intentar en un momento.</p></a>';
  t += '</div><div class="chips">';
  var c = [];
  if (r.alertas) c.push(['r', '🛡 ' + plural(r.alertas, 'alerta de seguridad', 'alertas de seguridad')]);
  if (r.solicitudes_vencidas) c.push(['r', plural(r.solicitudes_vencidas, 'solicitud vencida', 'solicitudes vencidas')]);
  if (r.eventos_vencidos) c.push(['r', plural(r.eventos_vencidos, 'evento sin cerrar', 'eventos sin cerrar')]);
  if (r.beneficiarios_revisar) c.push(['a', plural(r.beneficiarios_revisar, 'persona por revisar', 'personas por revisar')]);
  if (r.entregas_revisar || r.entregas_alerta) c.push(['a', plural((r.entregas_revisar || 0) + (r.entregas_alerta || 0), 'entrega con alerta', 'entregas con alerta')]);
  if (r.provisionales) c.push(['', plural(r.provisionales, 'persona sin CURP', 'personas sin CURP')]);
  if (!r.admins) c.push(['a', 'Sin administrador del ayuntamiento']);
  if (!c.length) c.push(['v', 'Todo al día']);
  t += c.map(function (x) { return '<span class="chip ' + x[0] + '">' + esc(x[1]) + '</span>'; }).join('') + '</div>';
  if (r.atencion && r.atencion.length) t += '<p class="peq ra">Requiere atención</p><ul>' + r.atencion.slice(0, 3).map(function (a) { return '<li>' + esc(a.texto) + '</li>'; }).join('') + '</ul>';
  var ec = estadoCargador(r), op = r.opiniones;
  if (op && (op.si || op.mas_o_menos || op.no)) t += '<p class="pie">¿Les sirve la app? 👍 ' + (+op.si || 0) + ' sí · 🤔 ' + (+op.mas_o_menos || 0) + ' más o menos · 👎 ' + (+op.no || 0) + ' no</p>';
  return t + '<p class="pie">' + plural(r.beneficiarios || 0, 'beneficiario') + ' · ' + plural(r.entregas_mes || 0, 'entrega') + ' este mes · ' + plural(r.solicitudes_abiertas || 0, 'solicitud abierta', 'solicitudes abiertas') + ' · ' + plural(r.usuarios || 0, 'usuario') + '</p><p class="pie ' + (ec.mal ? 'cg-mal' : 'cg-ok') + '">' + (ec.mal ? '⚠️ ' : '✓ ') + esc(ec.t) + '</p></a>';
}
ACC.actualizar = function () { R = {}; inicio(); };
ACC.aInicio = function () { UI.error = ''; UI.vista = 'inicio'; if (D) pinta(); else inicio(); window.scrollTo(0, 0); };
/* Entrar como administrador: el servidor del municipio da un acceso temporal (2 horas) y se abre su app en otra pestaña.
   La clave de mando nunca sale de aquí más que hacia su propio servidor; lo que se haga queda a nombre de «Padrón · Mando». */
function abrePase(m, o, txt) {
  var w = window.open('', '_blank');
  aMun(m, Object.assign({a: 'pase'}, o)).then(function (r) {
    if (!r || !r.ok || !/^https:\/\//.test(r.url || '')) { if (w) w.close(); return toast((r && r.error) || 'No se pudo abrir.'); }
    if (w) { w.opener = null; w.location = r.url; } else location.href = r.url;
    dir({a: 'anotar', texto: txt}).catch(function () {});
  }, function () { if (w) w.close(); toast('Sin conexión.'); });
}
ACC.entrar = function (id) { var m = mun(id); if (m) abrePase(m, {modo: 'admin'}, 'Entró a ' + m.municipio); };

/* ---------- 3. Clave de mando de un municipio ---------- */
function pideClave(id) {
  var m = mun(id); if (!m) return ACC.aInicio();
  var nueva = m.clave === 'falta';
  UI.vista = 'clave';
  put(cab() + '<div class="card"><h2>' + esc(m.municipio) + '</h2><p class="aviso">' + (nueva
    ? 'Inventa su <b>clave de mando</b> (al menos 12 letras o números). Se guarda cifrada solo en este celular; el municipio guarda solo su huella.'
    : 'Escribe su <b>clave de mando</b>. Se guarda cifrada solo en este celular.') + '</p>' +
    campo('f_clave', 'Clave de mando') + (nueva ? campo('f_clave2', 'Repite la clave') : '') + err() +
    boton('guardaClave', 'Guardar', id) + volver() + '</div>');
}
ACC.pideClave = function (id) { UI.error = ''; pideClave(id); window.scrollTo(0, 0); };
ACC.guardaClave = function (id, b) {
  var m = mun(id), c = val('f_clave'); if (!m || (m.ajeno && !B.clave(id))) return;
  var nueva = m.clave === 'falta';
  UI.error = c.length < 12 ? 'La clave debe tener al menos 12 letras o números.' : nueva && c !== val('f_clave2') ? 'Las dos claves no son iguales.' : '';
  if (UI.error) return pideClave(id);
  ocupado(b, 'Revisando…');
  var paso = nueva ? post(apiDe(m), {a: 'fijarClave', nueva: c, d: dispositivo()}) : Promise.resolve({ok: true});
  paso.then(function (r) {
    if (!r || !r.ok) throw new Error((r && r.error) || 'No se pudo poner la clave.');
    return post(apiDe(m), {a: 'resumen', clave: c, d: dispositivo()});
  }).then(function (r) {
    if (!r || !r.ok) throw new Error(r && (r.claveMala || r.inactivo) ? 'Esa clave no entra.' : 'Su servidor no contestó bien.');
    R[id] = r; m.clave = 'lista'; m.ventana = false;
    return B.ponClave(id, c).then(function () {
      dir({a: 'anotar', texto: (nueva ? 'Puso clave de mando nueva: ' : 'Guardó en el celular la clave de mando de ') + m.municipio}).catch(function () {});
      UI.error = ''; toast('Listo: clave guardada, cifrada, en este celular.'); ACC.aInicio();
    });
  }).catch(function (e) { UI.error = e && e.message && !/fetch|network/i.test(e.message) ? e.message : 'Sin conexión. Vuelve a intentar.'; pideClave(id); });
};

/* ---------- 4. Mando: agregar, versiones, accesos, municipios, bitácora, este celular ---------- */
/* «Conócenos» corto (estándar, sección 10 A). */
var CONOCENOS = '<details class="card conoce"><summary><b>Conócenos</b></summary><p class="aviso">Padrón · Mando es la app de mando del Padrón integral de beneficiarios, hecha por el <b>Centro de Ingeniería Democrática</b>. Junta en un solo lugar a todos los ayuntamientos que usan el padrón: cuántas personas y entregas llevan, lo vencido y lo que requiere atención. Los datos de cada municipio viven en su propia cuenta de Google; aquí solo se ven resúmenes. Se entra con la cuenta de Google del CID; las claves de mando se guardan solo en este aparato, cifradas.</p></details>';
function menu() {
  UI.vista = 'menu';
  var L = D ? D.municipios : [], acc = D ? D.accesos : [];
  var h = cab() + '<h2 style="margin-top:6px">Ajustes del mando</h2>' + err();
  h += '<div class="card"><b>Municipios</b>' + (L.length ? L.map(function (m) {
    var id = idDe(m);
    return '<div class="fila-m"><span style="flex:1;min-width:0">' + esc(m.municipio || m.cuenta) + (m.oculto ? ' <span class="chip">oculto</span>' : '') + '</span>' +
      (id && B.clave(id) && m.clave === 'lista' ? '<button class="btn" type="button" data-a="verPersonas" data-v="' + esc(id) + '">👥 Personas</button><button class="btn" type="button" data-a="verBitacora" data-v="' + esc(id) + '">📜 Bitácora</button>' : '') +
      (id && B.clave(id) ? '<button class="btn" type="button" data-a="olvidar" data-v="' + esc(id) + '">Olvidar clave</button>' : '') +
      '<button class="btn" type="button" data-a="' + (m.oculto ? 'mostrar' : 'ocultar') + '" data-v="' + esc(m.id) + '">' + (m.oculto ? 'Mostrar' : 'Ocultar') + '</button></div>';
  }).join('') : '<p class="mut">Aún no hay.</p>') + '</div>';
  h += '<div class="card"><b>Versiones del servidor</b><p class="aviso">Todos los municipios usan la vigente y la toman solos en menos de 10 minutos. Para volver atrás, elige una anterior.</p>' +
    ((D && D.versiones.length) ? D.versiones.map(function (v) {
      return '<div class="fila-m"><b>' + esc(v.version) + '</b><span class="mut peq" style="flex:1">' + esc(v.fecha) + '</span>' + (v.version === D.vigente ? '<span class="chip v">Vigente</span>' : '<button class="btn" type="button" data-a="vigente" data-v="' + esc(v.version) + '">Usar esta</button>') + '</div>';
    }).join('') : '<p class="mut">Aún no hay versiones en la carpeta de la maestra.</p>') + '</div>';
  var BI = (D && D.bitacora) || [], fila = function (x) { return '<li><span class="mut peq">' + esc(x.f) + '</span> ' + esc(x.t) + '</li>'; };
  h += '<div class="card"><b>Bitácora de mando</b>' + (BI.length ? '<ul class="bita">' + BI.slice(0, 8).map(fila).join('') + '</ul>' + (BI.length > 8 ? '<details><summary>Ver ' + (BI.length - 8) + ' más</summary><ul class="bita">' + BI.slice(8).map(fila).join('') + '</ul></details>' : '') : '<p class="mut">Sin movimientos.</p>') + '</div>';
  h += '<details class="card"' + (UI.cuentaFalla ? ' open' : '') + '><summary><b>➕ Agregar municipio</b></summary><p class="aviso">Escribe la cuenta de Google del municipio (por ejemplo cid.municipio@gmail.com). Le doy acceso <b>solo para leer</b> a la versión maestra; después, en esa cuenta, se instala el cargador (plataforma/INSTALAR.md) y el municipio aparece solo.</p>' +
    campo('f_cuenta', 'Cuenta de Google del municipio', 'email') + boton('agregar', 'Dar acceso', '', 'go') + '</details>';
  h += '<div class="card"><b>Cuentas con acceso a la maestra</b>' + (acc.length ? acc.map(function (c) {
    return '<div class="fila-m"><span style="flex:1;min-width:0;overflow-wrap:anywhere">' + esc(c) + '</span><button class="btn" type="button" data-a="quitarAcceso" data-v="' + esc(c) + '">Quitar</button></div>';
  }).join('') : '<p class="mut">Ninguna todavía.</p>') + '</div>';
  h += '<div class="card"><b>Este celular</b><p class="aviso">' + plural(B.cuantas(), 'clave de mando guardada', 'claves de mando guardadas') + ', cifradas en este celular. Entraste con la cuenta de Google del CID.</p><div class="barra-sup">' +
    boton('salir', '🚪 Salir de Mando', '', 'btn') + boton('olvidarTodo', 'Borrar todas las claves de este celular', '', 'btn') + '</div></div>' + CONOCENOS + volver();
  put(h);
}
ACC.menu = function () { UI.error = ''; if (!D) return; menu(); window.scrollTo(0, 0); };
function trasMando(okTxt) {
  return function (r) {
    if (!r || !r.ok) { UI.error = (r && r.error) || 'No se pudo.'; return menu(); }
    UI.error = ''; toast(okTxt);
    return dir({a: 'lista'}).then(function (x) { if (x && x.ok) D = x; menu(); });
  };
}
function falla() { UI.error = 'Sin conexión. Vuelve a intentar.'; menu(); }
ACC.agregar = function (v, b) { var c = val('f_cuenta').toLowerCase(); UI.cuentaFalla = false; if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c)) { UI.error = 'Escribe el correo completo de la cuenta.'; UI.cuentaFalla = true; return menu(); } ocupado(b); dir({a: 'agregar', cuenta: c}).then(trasMando('Listo: ' + c + ' ya puede leer la maestra.'), falla); };
ACC.vigente = function (v, b) { if (!dosToques(b, '¿Usar ' + v + ' en todos? Toca otra vez')) return; ocupado(b); dir({a: 'vigente', version: v}).then(trasMando('Listo: ' + v + ' es la vigente. Los municipios la toman en menos de 10 minutos.'), falla); };
ACC.quitarAcceso = function (v, b) { if (!dosToques(b)) return; ocupado(b); dir({a: 'quitarAcceso', cuenta: v}).then(trasMando('Acceso quitado.'), falla); };
ACC.ocultar = function (v, b) { ocupado(b); dir({a: 'ocultar', id: v}).then(trasMando('Oculto de la lista.'), falla); };
ACC.mostrar = function (v, b) { ocupado(b); dir({a: 'mostrar', id: v}).then(trasMando('De vuelta en la lista.'), falla); };
ACC.olvidar = function (id, b) { if (!dosToques(b)) return; B.ponClave(id, '').then(function () { delete R[id]; toast('Clave olvidada en este celular.'); menu(); }); };
ACC.salir = function (v, b) { ocupado(b, 'Saliendo…'); var fin = function () { return B.ponSes('').then(function () { D = null; R = {}; UI.error = ''; entrar(); }); }; dir({a: 'salir'}).then(fin, fin); };
ACC.olvidarTodo = function (v, b) { if (!dosToques(b, 'Se borran todas. Toca otra vez para seguir.')) return; dir({a: 'salir'}).catch(function () {}).then(function () { return B.olvidarTodo(); }).then(function () { D = null; R = {}; UI.error = ''; entrar(); }); };
/* ---------- 5b. Personas de un municipio: «Enlace», «WhatsApp» y «Ver como» (estándar: enlaces desde la app de mando) ----------
   El padrón guarda solo la huella de cada enlace: «Enlace» crea uno nuevo y el anterior deja de servir (dos toques). */
function wa(tel, t) { tel = String(tel || '').replace(/\D/g, ''); if (tel.length === 10) tel = '52' + tel; return 'https://wa.me/' + tel + '?text=' + encodeURIComponent(t); }
function personas(id) {
  var m = mun(id); if (!m) return menu(); UI.vista = 'personas';
  put(cab() + '<h2 style="margin-top:6px">' + esc(m.municipio) + ' · Personas</h2><div class="carga"><div class="rueda"></div></div>');
  aMun(m, {a: 'personas'}).then(function (r) {
    if (UI.vista !== 'personas') return;
    var h = cab() + '<h2 style="margin-top:6px">' + esc(m.municipio) + ' · Personas</h2>';
    if (!r || !r.ok) return put(h + '<div class="card"><p class="err">No contestó (¿su servidor ya tiene la versión nueva?).</p></div>' + volver());
    var tipos = {}; r.lista.forEach(function (p) { (tipos[p.tipo] = tipos[p.tipo] || []).push(p); });
    h += '<div class="card"><b>Ver como cada tipo de usuario</b><p class="aviso">Solo para mirar: no se guarda nada y queda en la bitácora del municipio.</p><div class="barra-sup">' +
      Object.keys(r.tipos || {}).map(function (k) { return '<button class="btn" type="button" data-a="comoRol" data-v="' + esc(id + '|' + k) + '">👁 ' + esc(r.tipos[k]) + '</button>'; }).join('') + '</div></div>';
    if (!r.lista.length) return put(h + '<div class="card"><p class="mut">Aún no hay personas. Entra al municipio y agrégalas en Usuarios.</p></div>' + volver());
    h += '<p class="aviso">El padrón no guarda los enlaces: «Enlace» y «WhatsApp» crean uno nuevo y el anterior deja de servir. Todo queda en la bitácora del municipio.</p>' + err();
    Object.keys(tipos).sort().forEach(function (t) {
      h += '<div class="card"><b>' + esc(t) + '</b>' + tipos[t].map(function (p) {
        var v = esc(id + '|' + p.id);
        return '<div class="fila-m"><span style="flex-basis:100%"><b>' + esc(p.nombre) + '</b> <span class="mut peq">' + esc((p.areas || []).join(', ')) + '</span></span>' +
          '<button class="btn" type="button" data-a="enlCopiar" data-v="' + v + '">📋 Enlace</button><button class="btn" type="button" data-a="enlWa" data-v="' + v + '">📲 WhatsApp</button>' +
          '<button class="btn" type="button" data-a="comoPersona" data-v="' + v + '">👁 Ver como</button></div>';
      }).join('') + '</div>';
    });
    UI.error = ''; put(h + volver());
  }, function () { UI.error = 'Sin conexión.'; menu(); });
}
/* Bitácora del municipio (vive en SU cuenta; la escribe su servidor y no se borra). Solo para leer. */
function bitacoraMun(id) {
  var m = mun(id); if (!m) return menu(); UI.vista = 'bitacora';
  var t = cab() + '<h2 style="margin-top:6px">' + esc(m.municipio) + ' · Bitácora</h2>';
  put(t + '<div class="carga"><div class="rueda"></div></div>');
  aMun(m, {a: 'bitacora'}).then(function (r) {
    if (UI.vista !== 'bitacora') return;
    if (!r || !r.ok) return put(t + '<div class="card"><p class="err">No contestó (¿su servidor ya tiene la versión nueva?).</p></div>' + volver());
    put(t + '<p class="aviso">Lo último que pasó en este municipio: entradas a la app de mando, «ver como», enlaces nuevos, altas, cambios y alertas de seguridad. La escribe su servidor y no se puede borrar.</p>' +
      '<div class="card">' + (r.lista.length ? '<ul class="bita">' + r.lista.map(function (x) { return '<li' + (x.alerta ? ' class="alerta"' : '') + '><small class="mut">' + esc(fechaCorta(x.fecha)) + '</small> <b>' + esc(x.ev) + '</b> ' + esc(x.det) + (x.quien ? ' <span class="mut">· ' + esc(x.quien) + '</span>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="mut">Aún no hay nada anotado.</p>') + '</div>' + volver());
  }, function () { UI.error = 'Sin conexión.'; menu(); });
}
ACC.verBitacora = function (id) { UI.error = ''; bitacoraMun(id); window.scrollTo(0, 0); };
ACC.verPersonas = function (id) { UI.error = ''; personas(id); window.scrollTo(0, 0); };
function enlace(v, via) { var p = String(v).split('|'), m = mun(p[0]); return m ? aMun(m, {a: 'enlace', id: p[1], via: via}) : Promise.reject(); }
ACC.enlCopiar = function (v, b) {
  if (!dosToques(b, 'El anterior deja de servir. Toca otra vez')) return;
  enlace(v, 'copiar').then(function (r) {
    if (!r || !r.ok) return toast((r && r.error) || 'No se pudo.');
    (navigator.clipboard ? navigator.clipboard.writeText(r.enlace) : Promise.reject()).then(function () { toast('Enlace copiado'); }, function () { var d = document.createElement('div'); d.className = 'card'; d.innerHTML = '<p class="aviso">Copia el enlace:</p><input readonly value="' + esc(r.enlace) + '" style="width:100%">'; app.insertBefore(d, app.children[1] || null); d.querySelector('input').select(); });
  }, function () { toast('Sin conexión.'); });
};
ACC.enlWa = function (v, b) {
  if (!dosToques(b, 'El anterior deja de servir. Toca otra vez')) return;
  var w = window.open('', '_blank');
  enlace(v, 'wa').then(function (r) {
    if (!r || !r.ok) { if (w) w.close(); return toast((r && r.error) || 'No se pudo.'); }
    var u = wa('', r.texto); if (w) w.location = u; else location.href = u;
  }, function () { if (w) w.close(); toast('Sin conexión.'); });
};
ACC.comoPersona = function (v) { var p = String(v).split('|'), m = mun(p[0]); if (m) abrePase(m, {modo: 'persona', id: p[1]}, 'Vio como una persona en ' + m.municipio); };
ACC.comoRol = function (v) { var p = String(v).split('|'), m = mun(p[0]); if (m) abrePase(m, {modo: 'rol', rol: p[1]}, 'Vio como ' + p[1] + ' en ' + m.municipio); };
/* Mismo envío a un municipio que usa la Pieza común: clave de mando de la bóveda y el id de este aparato. */
function aMun(m, o) { o.clave = B.clave(idDe(m)); o.d = dispositivo(); return post(apiDe(m), o); }

/* ---------- botones ---------- */
document.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-a]'); if (!b) return;
  var f = ACC[b.getAttribute('data-a')]; if (!f) return;
  ev.preventDefault(); f(b.getAttribute('data-v'), b);
});
document.addEventListener('keydown', function (ev) {
  if (ev.key !== 'Enter' || !ev.target.matches('input')) return;
  var b = app.querySelector('.go.v') || app.querySelector('.go'); if (b) b.click();
});
dispositivo();
arranque();
})();
