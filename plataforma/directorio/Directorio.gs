/*
 * Padrón · Directorio de municipios (Google Apps Script en la cuenta del CID)
 * Copia de la Pieza común de Timón (servidor/Directorio.gs, con la entrada con Google del 2-dic-2026), con los nombres del padrón.
 * © Centro de Ingeniería Democrática. Todos los derechos reservados.
 *
 * Opción B del estándar del Arquitecto (todo en Google). Es el respaldo aceptado para que Padrón · Mando vea la lista de
 * municipios: un Apps Script en la cuenta del CID con permiso de Drive SOLO PARA LEER.
 * Acceso con la cuenta de Google (2-dic-2026, decisión de Javier): ya no hay clave de directorio ni PIN.
 *   · Implementación «Entrar» (Acceso: solo yo): Google pide entrar con la cuenta del CID; si es ella, da un pase de un solo uso
 *     (2 minutos) y regresa a Padrón · Mando, que lo cambia por una sesión de 30 días guardada solo en ese celular.
 *   · Implementación pública (Acceso: cualquier usuario): Padrón · Mando le habla con su sesión. Sin sesión válida no ve nada.
 *   · El directorio guarda solo la huella del pase y de cada sesión (máximo 5). «cerrarSesiones» las borra todas.
 * Permisos que pide (y nada más):
 *   · drive.readonly  → leer los archivos de registro que cada municipio comparte con el CID y las versiones de la maestra.
 *   · drive.file      → crear y cambiar SOLO lo que este script crea: la carpeta «CID · Maestra / Padrón», su «Padrón · vigente.json»
 *                       y a quién se le comparte esa carpeta (solo lectura). No puede tocar ningún otro archivo del CID.
 *   · script.external_request → hablar con la API de Drive.
 *   · userinfo.email  → saber si quien entra es la cuenta del CID (solo en la implementación «Entrar»).
 * No guarda datos de municipios: la lista se arma cada vez con los registros que viven en el Drive de cada municipio.
 *
 * Puesta en marcha (una vez, en la cuenta del CID; ver plataforma/INSTALAR.md, «App de mando»):
 *   1. Proyecto nuevo de Apps Script «Padrón · Directorio»; pega este archivo y plataforma/directorio/appsscript.json.
 *      En «Servicios» agrega «Drive API» (así queda encendida la API de Drive del proyecto).
 *   2. Ejecuta «instalarDirectorio» y acepta los permisos (crea la carpeta de la maestra).
 *   3. Implementar → Nueva implementación → Aplicación web, dos veces:
 *      · pública  (Ejecutar como: yo · Acceso: cualquier usuario): su …/exec va en PADRON_DIRECTORIO de plataforma/mando/config.js.
 *      · «Entrar» (Ejecutar como: yo · Acceso: solo yo):           su …/exec va en PADRON_DIRECTORIO_ENTRAR.
 *   4. Abre Padrón · Mando y toca «Entrar con Google».
 *
 * Acciones (POST con JSON):
 *   {a:'estado'}                         responde {google:true} (Mando entra con Google).
 *   {a:'canjear', pase}                  cambia el pase de un solo uso por una sesión.
 *   {a:'lista', ses}                     municipios (de sus registros), versiones de la maestra, vigente, accesos y bitácora.
 *   {a:'agregar', ses, cuenta}           comparte la carpeta de la maestra (solo lectura) con la cuenta de Google de un municipio.
 *   {a:'quitarAcceso', ses, cuenta}      le quita ese acceso.
 *   {a:'vigente', ses, version}          cambia la versión vigente (publicar o volver a una anterior).
 *   {a:'ocultar'|'mostrar', ses, id}     oculta o vuelve a mostrar un municipio en la lista.
 *   {a:'anotar', ses, texto}             deja una línea en la bitácora de mando.
 *   {a:'salir', ses}                     cierra esa sesión.
 */
var CARPETA_NOMBRE_ = 'CID · Maestra / Padrón', VIGENTE_ = 'Padrón · vigente.json', REGISTRO_ = 'Padrón · registro.json';
var DRIVE_ = 'https://www.googleapis.com/drive/v3/', SUBIR_ = 'https://www.googleapis.com/upload/drive/v3/';
var EXEC_RE_ = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/;
var CORREO_RE_ = /^[^\s@'"<>]+@[^\s@'"<>]+\.[a-z]{2,}$/i;
var PAGINA_MANDO_ = 'https://cid-padron-mando.web.app/', SESION_DIAS_ = 30, SESIONES_MAX_ = 5, PASE_MS_ = 2 * 60000;

function doGet(e) {
  if (e && e.parameter && e.parameter.entrar) return entrar_();
  return sal_({ok: true, app: 'Directorio del Padrón'});
}
function doPost(e) {
  var b; try { b = JSON.parse(e.postData.contents); } catch (x) { return sal_({ok: false}); }
  try { return sal_(atender_(b)); } catch (err) { console.error(err); return sal_({ok: false, error: 'directorio'}); }
}
function sal_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function props_() { return PropertiesService.getScriptProperties(); }

function atender_(b) {
  var a = String(b.a || '');
  if (a === 'estado') return {ok: true, google: true};
  if (a === 'canjear') return canjear_(b);
  if (!limite_('dir', 120)) return {ok: false, error: 'Demasiados intentos. Espera un rato.'};
  if (!sesionBuena_(b.ses)) { Utilities.sleep(1500); return {ok: false, sesionMala: true}; }
  if (a === 'salir') { quitarSesion_(b.ses); return {ok: true}; }
  if (a === 'lista') return lista_();
  if (a === 'agregar') return agregar_(String(b.cuenta || '').trim().toLowerCase());
  if (a === 'quitarAcceso') return quitarAcceso_(String(b.cuenta || '').trim().toLowerCase());
  if (a === 'vigente') return ponerVigente_(String(b.version || ''));
  if (a === 'ocultar' || a === 'mostrar') return ocultar_(String(b.id || ''), a === 'ocultar');
  if (a === 'anotar') { anotar_(String(b.texto || '').slice(0, 200)); return {ok: true}; }
  return {ok: false};
}

/* ---------- entrada con la cuenta de Google: pase de un solo uso → sesión (solo se guardan huellas) ---------- */
function huella_(t, sal) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(sal || '') + '|' + t, Utilities.Charset.UTF_8)); }
function igual_(a, b) { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function limite_(k, max) { var c = CacheService.getScriptCache(), kk = k + '_' + Math.floor(Date.now() / 36e5), n = Number(c.get(kk) || 0) + 1; c.put(kk, String(n), 3700); return n <= max; }
function ficha_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); } // 64 letras al azar
/* Es la cuenta del CID (la dueña del script) quien abre la implementación «Entrar»? Con «Acceso: solo yo» Google ya lo exige; se revisa otra vez aquí. */
function esDueno_() {
  try { var a = String(Session.getActiveUser().getEmail() || '').toLowerCase(), f = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); return !!a && a === f; } catch (e) { return false; }
}
function entrar_() {
  var pagina = function (cuerpo) {
    return HtmlService.createHtmlOutput('<div style="font-family:system-ui,sans-serif;text-align:center;padding:48px 16px;color:#132a4e"><h2 style="margin:0 0 12px">Padrón · Mando</h2>' + cuerpo + '</div>')
      .setTitle('Padrón · Mando').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  };
  if (!esDueno_()) return pagina('<p>Solo la cuenta de Google del CID puede abrir Padrón · Mando.</p>');
  var pase = ficha_();
  props_().setProperty('PASE_DIR', JSON.stringify({h: huella_(pase, 'pase'), hasta: Date.now() + PASE_MS_}));
  return pagina('<p>Listo, ya comprobé tu cuenta de Google.</p><a href="' + PAGINA_MANDO_ + '#pase=' + pase + '" target="_top" style="display:inline-block;margin-top:8px;background:#1aae7a;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700">Entrar a Padrón · Mando</a>');
}
function sesiones_() { var L = []; try { L = JSON.parse(props_().getProperty('SESIONES') || '[]'); } catch (e) { L = []; } return L.filter(function (s) { return s && s.hasta > Date.now(); }); }
function canjear_(b) {
  if (!limite_('canjear', 30)) return {ok: false, error: 'Demasiados intentos. Espera un rato.'};
  var pase = String(b.pase || ''), ses = '';
  if (!/^[a-f0-9]{64}$/.test(pase)) return {ok: false, paseMalo: true};
  var lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    var p = props_(), x = null; try { x = JSON.parse(p.getProperty('PASE_DIR') || 'null'); } catch (e) { x = null; }
    if (!x || !(x.hasta > Date.now()) || !igual_(huella_(pase, 'pase'), x.h)) return {ok: false, paseMalo: true};
    p.deleteProperty('PASE_DIR'); // un solo uso
    ses = ficha_();
    var L = sesiones_(); L.push({h: huella_(ses, 'ses'), hasta: Date.now() + SESION_DIAS_ * 864e5}); L = L.slice(-SESIONES_MAX_);
    p.setProperty('SESIONES', JSON.stringify(L));
  } finally { lk.releaseLock(); }
  anotar_('Entrada a Padrón · Mando con la cuenta de Google');
  return {ok: true, ses: ses};
}
function sesionBuena_(s) { s = String(s || ''); if (!/^[a-f0-9]{64}$/.test(s)) return false; var h = huella_(s, 'ses'); return sesiones_().some(function (x) { return igual_(x.h, h); }); }
function quitarSesion_(s) { var h = huella_(String(s || ''), 'ses'); props_().setProperty('SESIONES', JSON.stringify(sesiones_().filter(function (x) { return !igual_(x.h, h); }))); anotar_('Salida de Padrón · Mando'); }
/* Se corre en el editor si se pierde un celular: cierra todas las sesiones (cada aparato vuelve a entrar con Google). */
function cerrarSesiones() { var p = props_(); p.deleteProperty('SESIONES'); p.deleteProperty('PASE_DIR'); anotar_('Se cerraron todas las sesiones de Padrón · Mando'); Logger.log('Listo: todas las sesiones de Padrón · Mando quedaron cerradas.'); }
function instalarDirectorio() {
  var p = props_();
  if (!p.getProperty('CARPETA')) {
    var f = api_('post', 'files', {fields: 'id'}, {name: CARPETA_NOMBRE_, mimeType: 'application/vnd.google-apps.folder'});
    p.setProperty('CARPETA', f.id);
  }
  ['HUELLA_DIR', 'SAL_DIR', 'VENTANA_DIR'].forEach(function (k) { p.deleteProperty(k); }); // restos de la clave de directorio (antes del 2-dic)
  anotar_('Directorio instalado');
  Logger.log('Carpeta de la maestra: ' + p.getProperty('CARPETA') + ' (el cargador del padrón la leerá de aquí cuando la maestra pase al Drive del CID).');
  Logger.log('Ahora: Implementar → Aplicación web dos veces (pública y «Entrar», solo yo) y pon sus direcciones en plataforma/mando/config.js.');
}

/* ---------- API de Drive (con el permiso propio del script) ---------- */
function api_(metodo, ruta, q, cuerpo, base) {
  var qs = Object.keys(q || {}).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
  var op = {method: metodo, headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true};
  if (cuerpo !== undefined) { op.contentType = 'application/json'; op.payload = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo); }
  var r = UrlFetchApp.fetch((base || DRIVE_) + ruta + (qs ? '?' + qs : ''), op), cod = r.getResponseCode(), t = r.getContentText('UTF-8'); // misma lectura que el cargador (UTF-8), para que la huella coincida
  if (cod >= 300) throw new Error('Drive ' + cod + ': ' + String(t).slice(0, 200));
  if (q && q.alt === 'media') return t;
  return t ? JSON.parse(t) : {};
}
function buscar_(q, campos) {
  var out = [], tok = '';
  do {
    var o = {q: q, fields: 'nextPageToken,files(' + campos + ')', pageSize: 200}; if (tok) o.pageToken = tok;
    var r = api_('get', 'files', o); out = out.concat(r.files || []); tok = r.nextPageToken || '';
  } while (tok);
  return out;
}
function carpeta_() { var c = props_().getProperty('CARPETA'); if (!c) throw new Error('Falta correr instalarDirectorio.'); return c; }

/* ---------- lista: municipios, versiones, vigente, accesos y bitácora ---------- */
function lista_() {
  var ocultos = JSON.parse(props_().getProperty('OCULTOS') || '[]'), mun = [], carpeta = carpeta_();
  var accesos = permisos_(carpeta).filter(function (p) { return p.role === 'reader' && p.type === 'user'; }).map(function (p) { return String(p.emailAddress || '').toLowerCase(); });
  /* Registros compartidos por cada municipio y, además, el del municipio original, que corre en la misma cuenta del CID (es su dueña). */
  buscar_("name = '" + REGISTRO_ + "' and (sharedWithMe = true or 'me' in owners) and trashed = false", 'id,owners(emailAddress,me),modifiedTime').forEach(function (f) {
    var d; try { d = JSON.parse(api_('get', 'files/' + f.id, {alt: 'media'})); } catch (e) { return; }
    var dueno = ((f.owners || [])[0] || {}).emailAddress || '', propio = !!((f.owners || [])[0] || {}).me;
    if (!d || d.app !== 'Padrón' || !dueno) return; // la cuenta del municipio es la dueña del registro (no se le cree al contenido)
    mun.push({id: f.id, municipio: String(d.municipio || '').slice(0, 80), cuenta: dueno, exec: EXEC_RE_.test(d.exec) ? d.exec : '',
      url: /^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9_\/-]*)?$/.test(String(d.url || '')) ? String(d.url).slice(0, 200) : '',
      version: String(d.version || '').slice(0, 10), fecha: String(d.fecha || '').slice(0, 10), clave: d.clave === 'lista' ? 'lista' : 'falta',
      ventana: !!d.ventana, ajeno: !propio && accesos.indexOf(dueno.toLowerCase()) < 0, oculto: ocultos.indexOf(f.id) >= 0, visto: String(f.modifiedTime || '').slice(0, 10)});
  });
  var versiones = buscar_("'" + carpeta + "' in parents and name contains 'servidor-v' and trashed = false", 'id,name,createdTime,owners(me)')
    .filter(function (f) { return (f.owners || []).some(function (o) { return o.me; }) && /^servidor-v\d+\.js$/.test(f.name); })
    .map(function (f) { return {version: f.name.replace(/^servidor-|\.js$/g, ''), id: f.id, fecha: String(f.createdTime || '').slice(0, 10)}; })
    .sort(function (a, b) { return Number(b.version.slice(1)) - Number(a.version.slice(1)); });
  var vig = vigente_(carpeta);
  return {ok: true, municipios: mun, versiones: versiones, vigente: vig ? vig.datos.version : '', accesos: accesos, bitacora: JSON.parse(props_().getProperty('BITACORA') || '[]').slice(-30).reverse()};
}
function vigente_(carpeta) {
  var f = buscar_("'" + carpeta + "' in parents and name = '" + VIGENTE_ + "' and trashed = false", 'id')[0];
  if (!f) return null;
  try { return {id: f.id, datos: JSON.parse(api_('get', 'files/' + f.id, {alt: 'media'}))}; } catch (e) { return {id: f.id, datos: {}}; }
}
function permisos_(carpeta) { return api_('get', 'files/' + carpeta + '/permissions', {fields: 'permissions(id,emailAddress,role,type)'}).permissions || []; }

/* ---------- acciones de mando ---------- */
function agregar_(cuenta) {
  if (!CORREO_RE_.test(cuenta)) return {ok: false, error: 'Escribe la cuenta de Google del municipio (correo completo).'};
  api_('post', 'files/' + carpeta_() + '/permissions', {sendNotificationEmail: 'false', fields: 'id'}, {role: 'reader', type: 'user', emailAddress: cuenta});
  anotar_('Dio acceso de lectura a la maestra: ' + cuenta);
  return {ok: true};
}
function quitarAcceso_(cuenta) {
  var c = carpeta_(), p = permisos_(c).filter(function (x) { return String(x.emailAddress || '').toLowerCase() === cuenta && x.role === 'reader'; })[0];
  if (!p) return {ok: false, error: 'Esa cuenta no tenía acceso.'};
  api_('delete', 'files/' + c + '/permissions/' + p.id);
  anotar_('Quitó el acceso a la maestra: ' + cuenta);
  return {ok: true};
}
function ponerVigente_(version) {
  if (!/^v\d+$/.test(version)) return {ok: false, error: 'Versión no válida.'};
  var c = carpeta_(), f = buscar_("'" + c + "' in parents and name = 'servidor-" + version + ".js' and trashed = false", 'id,owners(me)')
    .filter(function (x) { return (x.owners || []).some(function (o) { return o.me; }); })[0];
  if (!f) return {ok: false, error: 'No encontré servidor-' + version + '.js en la carpeta de la maestra.'};
  var txt = api_('get', 'files/' + f.id, {alt: 'media'});
  if (txt.indexOf('function atiende_(') < 0 || txt.indexOf('function mando_(') < 0) return {ok: false, error: 'Ese archivo no es una versión maestra completa.'};
  var antes = vigente_(c), datos = JSON.stringify({version: version, archivo: f.id, huella: Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, txt, Utilities.Charset.UTF_8)), fecha: new Date().toISOString().slice(0, 10)});
  var id = antes ? antes.id : api_('post', 'files', {fields: 'id'}, {name: VIGENTE_, parents: [c], mimeType: 'application/json'}).id;
  api_('patch', 'files/' + id, {uploadType: 'media'}, datos, SUBIR_);
  anotar_('Versión vigente: ' + (antes && antes.datos.version ? antes.datos.version + ' → ' : '') + version);
  return {ok: true, vigente: version};
}
function ocultar_(id, si) {
  if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return {ok: false};
  var o = JSON.parse(props_().getProperty('OCULTOS') || '[]').filter(function (x) { return x !== id; }); if (si) o.push(id);
  props_().setProperty('OCULTOS', JSON.stringify(o.slice(-300)));
  anotar_((si ? 'Ocultó' : 'Volvió a mostrar') + ' un municipio de la lista');
  return {ok: true};
}
/* Bitácora de mando: lo que se hizo desde Padrón · Mando a nivel de todos los municipios (lo de cada municipio va en SU bitácora). */
function anotar_(t) {
  try {
    var p = props_(), l = JSON.parse(p.getProperty('BITACORA') || '[]');
    l.push({f: Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd HH:mm'), t: String(t).replace(/[<>]/g, '')});
    p.setProperty('BITACORA', JSON.stringify(l.slice(-80)));
  } catch (e) { console.error(e); }
}
