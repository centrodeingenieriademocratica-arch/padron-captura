/* PADRÓN ÚNICO MUNICIPAL DE BENEFICIARIOS · Servidor (Google Apps Script)
   Fase 1, paso 1: modelo de datos y servidor base.
   - Una hoja por ayuntamiento, en una cuenta de Google gratuita del ayuntamiento (la consultora entra como editora).
   - La app la sirve este mismo script en su dirección /exec?u=CODIGO (doGet) y llama a api() con google.script.run; captura sin señal y manda lotes de operaciones.
   - Cada operación trae su propio id (op_id): si llega dos veces, se responde lo mismo y no se duplica.
   - Nada se borra: los cambios quedan en Bitacora con el valor anterior.
   - Quien captura solo recibe nombres (y localidad) de lo que busca; nunca el padrón completo.
   Probado solo en el simulador (plataforma/pruebas/servidor.test.js). NO PROBADO en Google real. */

const VERSION = 'F1.13'; /* F1.13 (2-ene-2027): «Explicar mis números» con la Central de IA del CID (orden 51): solo totales, nunca personas. */ /* F1.12 (29-dic-2026): entrada del asistente de Telegram del CID (formato común), apagada hasta la clave. */ /* F1.11 (9-dic-2026): folio de Cumplimos en la entrega (origen) y opiniones de quien usa la app («¿Le sirve?»). */ /* F1.10 (9-dic-2026): importar padrones de las áreas (Excel/CSV) con procedencia (fuente, areas). */ /* F1.8 (2-dic-2026): entrega periódica por lista. F1.9 (2-dic-2026): app de mando del CID con la Pieza común 1.2 de Timón (orden 36e). */
/* Registro de municipios del Centro: cada municipio se anota solo (nombre y dirección, nunca claves). */
const REGISTRO_CENTRO = ''; /* Opción B: el registro será un archivo chico en la cuenta del municipio, compartido solo para leer con el CID. */
const TZ = 'America/Mexico_City';

/* ---------- Modelo de datos: una pestaña por tabla. Las columnas nuevas se agregan siempre al final. ---------- */
const HOJAS = {
  Config: ['clave', 'valor'],
  Usuarios: ['id', 'nombre', 'rol', 'areas', 'token_hash', 'activo', 'creado', 'creado_por', 'solo_lectura'],
  Catalogos: ['tipo', 'valor', 'activo'],
  Programas: ['id', 'nombre', 'area', 'tipo_apoyo', 'tipo_beneficiario', 'unidad', 'monto_unitario', 'periodicidad',
    'fuente_recurso', 'evidencia', 'confidencial', 'campos_extra', 'activo', 'creado', 'creado_por'],
  Beneficiarios: ['id', 'tipo', 'curp', 'nombre', 'nombre_norm', 'nacimiento', 'sexo', 'telefono', 'localidad', 'colonia',
    'direccion', 'cp', 'lat', 'lng', 'precision_m', 'origen_ubicacion', 'grupos', 'grupo_otro', 'tutor_id', 'datos_extra',
    'estado', 'posible_duplicado_de', 'confidencial', 'area_alta', 'alta_por', 'alta_ts', 'activo', 'fuente', 'areas'],
  Integrantes: ['id', 'grupo_id', 'persona_id', 'rol', 'alta_por', 'alta_ts'],
  Eventos: ['id', 'nombre', 'programa_id', 'area', 'fecha', 'lugar', 'lat', 'lng', 'localidad', 'estado', 'creado_por', 'creado'],
  Entregas: ['id', 'beneficiario_id', 'programa_id', 'evento_id', 'solicitud_id', 'lote_id', 'fecha', 'periodo', 'cantidad',
    'unidad', 'monto', 'recibio', 'representante', 'evidencia', 'lat', 'lng', 'area', 'capturista', 'estado', 'alerta', 'ts', 'datos_extra', 'fuente', 'origen'],
  Solicitudes: ['id', 'beneficiario_id', 'programa_id', 'area', 'fecha', 'descripcion', 'estatus', 'actualizado', 'capturista'],
  Lotes: ['id', 'programa_id', 'descripcion', 'cantidad', 'unidad', 'fecha', 'proveedor', 'factura', 'fuente_recurso', 'creado_por', 'creado'],
  Alias: ['id_telefono', 'id_real', 'ts'],
  Operaciones: ['op_id', 'ts', 'usuario', 'tipo', 'resultado'],
  Bitacora: ['ts', 'usuario', 'accion', 'hoja', 'registro', 'campo', 'antes', 'despues', 'motivo'],
  /* «¿Le sirve esta app?»: lo que opina quien la usa. No lleva datos de beneficiarios. */
  Opiniones: ['id', 'ts', 'usuario', 'rol', 'sirve', 'parte', 'comentario']
};

/* ---------- Catálogos base (cada ayuntamiento agrega o desactiva en la pestaña Catalogos) ---------- */
const CATALOGOS_BASE = {
  area: ['Presidencia', 'Atención Ciudadana', 'DIF', 'Desarrollo Social o Bienestar', 'Educación', 'Salud', 'Obras Públicas',
    'Desarrollo Rural o Agropecuario', 'Desarrollo Económico', 'Deporte', 'Cultura', 'Juventud', 'Instituto de la Mujer',
    'Protección Civil', 'Agua Potable', 'Servicios Públicos', 'Tesorería', 'Registro Civil', 'Ecología'],
  tipo_beneficiario: ['persona', 'hogar', 'grupo', 'institucion', 'territorio', 'unidad_productiva'],
  tipo_apoyo: ['Económico', 'En especie', 'Servicio o atención', 'Beca', 'Pensión', 'Obra o territorio', 'Capacitación',
    'Trámite o descuento', 'Crédito', 'Otro'],
  unidad: ['pesos', 'piezas', 'paquetes', 'kilogramos', 'litros', 'raciones', 'consultas', 'sesiones', 'horas',
    'metros cuadrados', 'metros lineales', 'hogares', 'personas', 'parcelas', 'animales', 'árboles'],
  periodicidad: ['unica', 'semanal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'semestral', 'anual',
    'por_evento', 'por_avance', 'por_demanda'],
  canal: ['Ventanilla', 'Visita domiciliaria', 'Evento', 'Escuela', 'Centro de salud', 'Teléfono o WhatsApp', 'Otro'],
  fuente_recurso: ['Municipal', 'Estatal', 'Federal', 'Convenio', 'Donación', 'Otro'],
  evidencia: ['foto', 'firma', 'huella', 'lista', 'recibo', 'factura'],
  estatus_solicitud: ['Recibida', 'En revisión', 'Aprobada', 'Rechazada', 'Programada', 'Entregada', 'Entregada parcial', 'Cancelada'],
  sexo: ['Mujer', 'Hombre'],
  grupo: ['Persona adulta mayor', 'Persona con discapacidad', 'Mujer jefa de familia', 'Mujer', 'Madre soltera', 'Persona indígena',
    'Persona afromexicana', 'Persona joven', 'Niñas y niños', 'Estudiante', 'Campesino o productor rural', 'Comerciante o locatario',
    'Emprendedor o microempresario', 'Persona trabajadora', 'Persona desempleada', 'Persona migrante o retornada',
    'Persona en situación de calle', 'Deportista', 'Artesano', 'Persona artista o cultural', 'Familia en situación de vulnerabilidad',
    'Persona con enfermedad crónica', 'Persona con necesidad de vivienda', 'Habitante de comunidad rural con rezago', 'Persona cuidadora',
    'Víctima de violencia', 'Persona LGBTTTIQ+', 'Persona viuda', 'Niñas, niños u adolescentes en orfandad', 'Persona pensionada o jubilada',
    'Mujer embarazada o lactante', 'Persona jornalera agrícola', 'Persona trabajadora del hogar', 'Ganadero o apicultor',
    'Transportista o taxista', 'Persona en rehabilitación por adicciones', 'Persona liberada de un centro penitenciario',
    'Persona damnificada por desastre', 'Colectivo u organización civil', 'Grupo religioso']
};

const ROLES = ['admin', 'responsable', 'capturista', 'consulta'];
const CURP_RE = /^[A-Z]{4}\d{6}[HM][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z\d]\d$/;
const ID_RE = /^[A-Z0-9][A-Z0-9-]{5,40}$/;

/* ---------- Utilidades de hoja ---------- */
function libro_() { return SpreadsheetApp.getActive(); }
function hoja_(n) {
  const a = libro_();
  let s = a.getSheetByName(n);
  if (!s) { s = a.insertSheet(n); s.appendRow(HOJAS[n]); s.setFrozenRows(1); }
  return s;
}
function encabezados_(n) {
  const s = hoja_(n), c = HOJAS[n], h = s.getRange(1, 1, 1, c.length).getValues()[0];
  c.forEach((x, i) => { if (h[i] === '' || h[i] === undefined) s.getRange(1, i + 1).setValue(x); });
}
const col_ = (n, campo) => HOJAS[n].indexOf(campo) + 1;
function filas_(n) {
  const s = hoja_(n), u = s.getLastRow();
  if (u < 2) return [];
  return s.getRange(2, 1, u - 1, HOJAS[n].length).getValues().map(r => obj_(n, r));
}
function obj_(n, r) { const o = {}; HOJAS[n].forEach((c, i) => o[c] = r[i] === undefined ? '' : r[i]); return o; }
/* Un texto que empieza con = + - @ la hoja lo toma como fórmula (y se pierde, o se vuelve un riesgo). Se guarda como texto. */
const celda_ = v => typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
function agrega_(n, o) { hoja_(n).appendRow(HOJAS[n].map(c => o[c] === undefined || o[c] === null ? '' : celda_(o[c]))); }
/* Busca filas por el valor exacto de una columna sin leer la hoja completa. */
function buscaFilas_(n, campo, valor) {
  const s = hoja_(n), u = s.getLastRow();
  if (u < 2 || valor === '' || valor === null || valor === undefined) return [];
  const c = col_(n, campo);
  const rs = s.getRange(2, c, u - 1, 1).createTextFinder(String(valor)).matchEntireCell(true).findAll();
  return rs.map(r => {
    const fila = r.getRow();
    return { fila, o: obj_(n, s.getRange(fila, 1, 1, HOJAS[n].length).getValues()[0]) };
  }).filter(x => String(x.o[campo]) === String(valor));
}
const uno_ = (n, campo, valor) => (buscaFilas_(n, campo, valor)[0] || null);
function cambia_(n, fila, campo, valor) { hoja_(n).getRange(fila, col_(n, campo)).setValue(celda_(valor)); }

/* Config es chica: se lee completa (en Google real el buscador de texto no encontró una clave escrita a mano). */
function config_(k) { const f = filas_('Config').find(x => String(x.clave).trim() === k); return f ? String(f.valor).trim() : ''; }
function ponConfig_(k, v) { const f = uno_('Config', 'clave', k); if (f) cambia_('Config', f.fila, 'valor', v); else agrega_('Config', { clave: k, valor: v }); }

const norm_ = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
const txt_ = (x, max) => String(x === undefined || x === null ? '' : x).trim().slice(0, max || 200);
const hoy_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const fechaOk_ = f => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(f + 'T12:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f && f >= '1900-01-01';
};
const enMexico_ = (la, lo) => isFinite(la) && isFinite(lo) && la >= 14 && la <= 33 && lo >= -118.5 && lo <= -86;
const nuevoId_ = p => p + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
const lista_ = x => (Array.isArray(x) ? x : String(x || '').split(';')).map(s => String(s).trim()).filter(Boolean);

function bitacora_(u, accion, n, registro, campo, antes, despues, motivo) {
  agrega_('Bitacora', { ts: new Date(), usuario: u ? u.id : 'sistema', accion, hoja: n, registro, campo: campo || '',
    antes: antes === undefined ? '' : antes, despues: despues === undefined ? '' : despues, motivo: motivo || '' });
}

/* ---------- Seguridad: enlaces personales. En la hoja solo queda la huella del token. ---------- */
function sal_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SAL');
  if (!s) { s = Utilities.getUuid(); p.setProperty('SAL', s); }
  return s;
}
function huella_(t) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal_() + String(t).trim()));
}
function nuevoToken_() {
  const al = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let t = '';
  for (let i = 0; i < 20; i++) t += al[Math.floor(Math.random() * al.length)];
  return t;
}
/* El código puede llegar solo o con el nombre delante y en minúsculas (enlace corto: /ana-kbuy…). */
function limpiaToken_(t) { const p = String(t || '').trim().split(/[-\/]/); return p[p.length - 1].toUpperCase(); }
function usuario_(token) {
  token = limpiaToken_(token);
  if (!token) return null;
  const tmp = accesoTemporal_(token); /* entrada o «ver como» abiertos desde la app de mando */
  if (tmp) return tmp;
  const f = uno_('Usuarios', 'token_hash', huella_(token));
  if (!f || String(f.o.activo).toUpperCase() !== 'SI') return null;
  return { id: f.o.id, nombre: f.o.nombre, rol: f.o.rol, areas: lista_(f.o.areas), soloLectura: String(f.o.solo_lectura).toUpperCase() === 'SI' };
}
const esAdmin_ = u => u.rol === 'admin';
const puedeArea_ = (u, area) => esAdmin_(u) || u.areas.indexOf(String(area)) >= 0;
function creaUsuario_(quien, nombre, rol, areas, soloLectura) {
  const token = nuevoToken_(), id = nuevoId_('U');
  encabezados_('Usuarios');
  agrega_('Usuarios', { id, nombre, rol, areas: lista_(areas).join(';'), token_hash: huella_(token), activo: 'SI',
    creado: new Date(), creado_por: quien ? quien.id : 'instalacion', solo_lectura: soloLectura ? 'SI' : '' });
  bitacora_(quien, 'alta_usuario', 'Usuarios', id, 'rol', '', rol);
  return { id, token, enlace: enlace_(token, nombre) };
}
/* El enlace personal. Con dirección corta del Centro (Config URL_CORTA, ej. https://cid-padron-atlixco.web.app):
   dirección corta + nombre de pila + código, en minúsculas. Si no, la dirección /exec del script. */
function slug_(n) {
  return String(n || '').split(/\s+/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20);
}
function enlace_(token, nombre) {
  const corta = config_('URL_CORTA').replace(/\/+$/, '');
  if (corta) { const s = slug_(nombre); return corta + '/' + (s ? s + '-' : '') + token.toLowerCase(); }
  let app = config_('URL_APP') || config_('URL_EXEC');
  if (!app) { try { app = ScriptApp.getService().getUrl() || ''; } catch (e) { app = ''; } }
  if (!app) return token;
  return /\/exec$/.test(app) ? app + '?u=' + token : app.replace(/\/?$/, '/') + '?u=' + token;
}

/* ---------- Instalación (una vez por ayuntamiento, desde la hoja) ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Padrón')
    .addItem('1. Configurar este ayuntamiento', 'configurar')
    .addItem('2. Nuevo enlace de administrador', 'enlaceAdmin')
    .addItem('3. Actualizar la app ahora', 'actualizarApp')
    .addItem('4. Clave del asistente de Telegram', 'claveTelegram')
    .addToUi();
}
function configurar() {
  const ui = SpreadsheetApp.getUi();
  const mun = ui.prompt('Nombre del ayuntamiento', 'Como lo verán sus usuarios. Ej.: Ayuntamiento de Chiautzingo', ui.ButtonSet.OK_CANCEL);
  if (mun.getSelectedButton() !== ui.Button.OK) return;
  const app = ui.prompt('Enlace corto (opcional)', 'Si el ayuntamiento tiene enlace corto (ej. https://padron-chiautzingo.web.app), péguelo. Si no, déjelo vacío: se usará la dirección /exec de la app web.', ui.ButtonSet.OK_CANCEL);
  const r = instalar_(mun.getResponseText(), app.getSelectedButton() === ui.Button.OK ? app.getResponseText() : '');
  ui.alert('Listo.\n\nEnlace del administrador del ayuntamiento:\n' + r.enlace +
    '\n\nEntréguelo en persona; no se vuelve a mostrar. Con él se crean los enlaces de responsables y capturistas.');
}
function enlaceAdmin() {
  const ui = SpreadsheetApp.getUi(); /* solo desde la hoja: desde la web falla aquí, antes de crear nada */
  const r = creaUsuario_(null, 'Administrador', 'admin', []);
  ui.alert('Enlace nuevo de administrador:\n' + r.enlace + '\n\nEntréguelo en persona; no se vuelve a mostrar.');
}
/* Crea las pestañas, llena catálogos vacíos y devuelve el enlace del primer administrador. */
function instalar_(municipio, urlApp) {
  Object.keys(HOJAS).forEach(n => { hoja_(n); encabezados_(n); });
  if (txt_(municipio)) ponConfig_('MUNICIPIO', txt_(municipio, 120));
  if (txt_(urlApp)) ponConfig_('URL_APP', txt_(urlApp, 200));
  if (hoja_('Catalogos').getLastRow() < 2)
    Object.keys(CATALOGOS_BASE).forEach(t => CATALOGOS_BASE[t].forEach(v => agrega_('Catalogos', { tipo: t, valor: v, activo: 'SI' })));
  sal_();
  /* Estándar: la primera clave de mando se pone en máximo 30 minutos desde la app de mando; se cierra con el primer uso. */
  if (!PropertiesService.getScriptProperties().getProperty('HUELLA_MANDO')) {
    PropertiesService.getScriptProperties().setProperty('VENTANA_MANDO', String(Date.now() + VENTANA_INSTALAR_MIN_ * 60000));
    bitacora_(MANDO_, 'ventana_clave_mando', 'Config', '', '', '', VENTANA_INSTALAR_MIN_ + ' minutos');
  }
  try { registro_(true); } catch (err) {}
  return creaUsuario_(null, 'Administrador', 'admin', []);
}

/* ---------- Entrada web ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
/* La dirección /exec del ayuntamiento ES la app (como la herramienta de estructura): cada quien entra con /exec?u=SU_CODIGO.
   ?estado=1 responde solo si el servidor está vivo. */
/* Desde el menú de la hoja, Google no da la dirección pública /exec (da otra que pide cuenta). Dentro de la app web sí:
   se guarda la primera vez que alguien la abre, para que los enlaces que se creen después sean los correctos. */
function recuerdaUrl_() {
  try {
    const c = CacheService.getScriptCache(); if (c.get('url_ok')) return;
    const u = ScriptApp.getService().getUrl() || '';
    if (/\/exec$/.test(u) && config_('URL_EXEC') !== u) ponConfig_('URL_EXEC', u);
    c.put('url_ok', '1', 21600);
    anotaEnRegistro_(u);
    try { registro_(false); } catch (err) {}
  } catch (err) {}
}
/* Se anota en el registro del Centro para aparecer solo en la app de administrador. Sin claves. */
function anotaEnRegistro_(u) {
  const reg = config_('REGISTRO') || REGISTRO_CENTRO, url = /\/exec$/.test(u || '') ? u : config_('URL_EXEC');
  if (!reg || !/\/exec$/.test(url || '')) return;
  try {
    UrlFetchApp.fetch(reg, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
      payload: JSON.stringify({ a: 'anotar', nombre: config_('MUNICIPIO'), url, corta: config_('URL_CORTA'), version: VERSION }) });
  } catch (err) {}
}
function doGet(e) {
  recuerdaUrl_();
  const p = (e && e.parameter) || {};
  if (p.estado) return json_({ ok: true, servicio: 'padron-municipal', version: VERSION, municipio: config_('MUNICIPIO') });
  const token = String(p.u || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80), corta = config_('URL_CORTA').replace(/\/+$/, '');
  const out = HtmlService.createHtmlOutput(paginaApp_(token))
    .setTitle('Padrón de beneficiarios · ' + (config_('MUNICIPIO') || 'CID'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // para abrirse dentro de la dirección corta
  if (corta) try { out.setFaviconUrl(corta + '/icono.png'); } catch (err) {}
  return out;
}
/* Lo que la app llama desde la página servida por Apps Script (google.script.run.api). */
function api(d) {
  try {
    recuerdaUrl_();
    const u = usuario_(d && d.token);
    if (!u) return { ok: false, error: 'enlace' };
    return JSON.parse(JSON.stringify(atiende_(u, d)));
  } catch (err) {
    return { ok: false, error: 'servidor' };
  }
}
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d && !d.token && d.servicio !== undefined) return json_(telegram_(d)); /* asistente de Telegram del CID (F1.12) */
    if (d && !d.token && (d.clave !== undefined || d.a === 'fijarClave')) return json_(mando_(d)); /* app de mando del CID */
    return json_(api(d));
  } catch (err) { return json_({ ok: false, error: 'servidor' }); }
}

/* ---------- La página de la app ----------
   Se toma de GitHub (rama main) y se guarda 6 horas. Así, cuando la app mejora, todos los ayuntamientos la reciben
   sin volver a pegar nada. Si GitHub no responde, se usa la última copia buena guardada en el script. */
const FUENTE_APP = 'https://raw.githubusercontent.com/centrodeingenieriademocratica-arch/padron-captura/main/plataforma/app/';
function paginaApp_(token) {
  const conf = '<script>window.PADRON = ' + JSON.stringify({ gas: true, token, municipio: config_('MUNICIPIO'), corta: config_('URL_CORTA') }) + ';</script>';
  return armaApp_().replace('<!--CONFIG-->', conf);
}
function armaApp_() {
  const cache = CacheService.getScriptCache(), ya = cache.get('app_html');
  if (ya) return ya;
  let html = '';
  try {
    const base = config_('FUENTE_APP') || FUENTE_APP, trae = f => {
      const r = UrlFetchApp.fetch(base + f, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error(f);
      return r.getContentText('UTF-8');
    };
    const index = trae('index.html'), js = trae('app.js').replace(/<\/script/gi, '<\\/script');
    html = index.replace(/<link rel="manifest"[^>]*>/, '')
      .replace('<script src="config.js"></script>', '<!--CONFIG-->')
      .replace('<script src="app.js"></script>', () => '<script>' + js + '</script>');
    if (html.indexOf('<script src="importar.js"></script>') >= 0) { /* importar padrones de Excel o CSV (F1.10) */
      const imp = trae('importar.js').replace(/<\/script/gi, '<\\/script');
      html = html.replace('<script src="importar.js"></script>', () => '<script>' + imp + '</script>');
    }
    if (html.indexOf('<!--CONFIG-->') < 0 || /src="(app|importar)\.js"/.test(html)) throw new Error('forma');
    guardaCopia_(html);
  } catch (err) {
    html = leeCopia_();
    if (!html) return '<p style="font:16px sans-serif;padding:20px">No se pudo cargar la app. Intente de nuevo en unos minutos.</p><!--CONFIG-->';
  }
  try { cache.put('app_html', html, 21600); } catch (err) {}
  return html;
}
/* Copia de respaldo en pedazos (cada propiedad guarda hasta 9 KB). */
function guardaCopia_(html) {
  const pr = PropertiesService.getScriptProperties(), n = Math.ceil(html.length / 8000);
  for (let i = 0; i < n; i++) pr.setProperty('APP_' + i, html.slice(i * 8000, (i + 1) * 8000));
  pr.setProperty('APP_N', String(n));
}
function leeCopia_() {
  const pr = PropertiesService.getScriptProperties(), n = Number(pr.getProperty('APP_N') || 0);
  let h = ''; for (let i = 0; i < n; i++) h += pr.getProperty('APP_' + i) || '';
  return h;
}
/* Menú: borra la copia guardada para que la app se tome de nuevo de GitHub en este momento. */
function actualizarApp() { CacheService.getScriptCache().remove('app_html'); SpreadsheetApp.getUi().alert('Listo. La próxima vez que alguien abra la app tendrá la versión más reciente.'); }
/* «Ver como» de la app de mando: el usuario de solo lectura mira todo lo de su rol, pero no guarda ni cambia nada. */
const ESCRIBE_ = ['sync', 'crearUsuario', 'bajaUsuario', 'actualizar', 'codigoTelegram'];
function atiende_(u, d) {
  if (u.soloLectura && ESCRIBE_.indexOf(d.a) >= 0) return { ok: false, error: 'solo_lectura' };
  switch (d.a) {
    case 'login': return login_(u);
    case 'buscar': return buscar_(u, d);
    case 'lista': return listaPrograma_(u, d);
    case 'sync': return sync_(u, d.ops || []);
    case 'usuarios': return esAdmin_(u) ? usuarios_() : { ok: false, error: 'permiso' };
    case 'crearUsuario': return crearUsuarioWeb_(u, d);
    case 'bajaUsuario': return bajaUsuario_(u, d);
    case 'resumen': return esAdmin_(u) ? resumenMunicipio_(d) : { ok: false, error: 'permiso' };
    case 'actualizar': return esAdmin_(u) ? actualizar_() : { ok: false, error: 'permiso' };
    case 'codigoTelegram': return codigoTelegram_(u);
    case 'explicar': return esAdmin_(u) ? explicar_(d) : { ok: false, error: 'permiso' };
    default: return { ok: false, error: 'accion' };
  }
}

/* ---------- Inicio de sesión: lo que la app necesita para trabajar sin señal ---------- */
function catalogos_() {
  const o = {};
  filas_('Catalogos').filter(f => String(f.activo).toUpperCase() !== 'NO').forEach(f => (o[f.tipo] = o[f.tipo] || []).push(String(f.valor)));
  return o;
}
function programaPublico_(p) {
  return { id: p.id, nombre: p.nombre, area: p.area, tipo_apoyo: p.tipo_apoyo, tipo_beneficiario: p.tipo_beneficiario,
    unidad: p.unidad, monto_unitario: p.monto_unitario === '' ? '' : Number(p.monto_unitario), periodicidad: p.periodicidad,
    fuente_recurso: p.fuente_recurso, evidencia: lista_(p.evidencia), confidencial: String(p.confidencial).toUpperCase() === 'SI',
    campos_extra: leeJson_(p.campos_extra, []) };
}
function leeJson_(x, def) { try { return x ? JSON.parse(x) : def; } catch (e) { return def; } }
function login_(u) {
  const programas = filas_('Programas').filter(p => String(p.activo).toUpperCase() !== 'NO' && puedeArea_(u, p.area)).map(programaPublico_);
  const ids = programas.map(p => p.id);
  const eventos = filas_('Eventos').filter(ev => ev.estado !== 'Cerrado' && ids.indexOf(String(ev.programa_id)) >= 0)
    .map(ev => ({ id: ev.id, nombre: ev.nombre, programa_id: ev.programa_id, area: ev.area, fecha: fecha_(ev.fecha),
      lugar: ev.lugar, lat: ev.lat, lng: ev.lng, localidad: ev.localidad }));
  return { ok: true, version: VERSION, municipio: config_('MUNICIPIO'),
    usuario: { id: u.id, nombre: u.nombre, rol: u.rol, areas: u.areas, soloLectura: !!u.soloLectura }, catalogos: catalogos_(), programas, eventos };
}
const fecha_ = x => x instanceof Date ? Utilities.formatDate(x, TZ, 'yyyy-MM-dd') : String(x || '');

/* ---------- Búsqueda: solo nombre y localidad; los casos confidenciales solo los ve su área ---------- */
function visible_(u, b) { return String(b.confidencial).toUpperCase() !== 'SI' || puedeArea_(u, b.area_alta); }
function resumen_(b) { return { id: b.id, nombre: b.nombre, localidad: b.localidad, tipo: b.tipo, estado: b.estado }; }
function buscar_(u, d) {
  const q = txt_(d.q, 120), Q = q.toUpperCase();
  let rs = [];
  if (CURP_RE.test(Q)) rs = buscaFilas_('Beneficiarios', 'curp', Q).map(x => x.o);
  else if (ID_RE.test(Q) && /-/.test(Q)) { const f = uno_('Beneficiarios', 'id', idReal_(Q)); rs = f ? [f.o] : []; }
  else {
    const n = norm_(q);
    if (n.length < 4) return { ok: false, error: 'corto' };
    const s = hoja_('Beneficiarios'), last = s.getLastRow();
    if (last >= 2) {
      const c = col_('Beneficiarios', 'nombre_norm');
      const hall = s.getRange(2, c, last - 1, 1).createTextFinder(n).matchEntireCell(false).findAll().slice(0, 40);
      rs = hall.map(r => obj_('Beneficiarios', s.getRange(r.getRow(), 1, 1, HOJAS.Beneficiarios.length).getValues()[0]))
        .filter(b => n.split(' ').every(p => String(b.nombre_norm).indexOf(p) >= 0));
    }
  }
  rs = rs.filter(b => String(b.activo).toUpperCase() !== 'NO' && visible_(u, b)).slice(0, 10);
  return { ok: true, resultados: rs.map(resumen_) };
}

/* Lista de un programa periódico: quienes ya lo recibieron antes (para marcar la nueva entrega). Solo nombres,
   y si ya recibieron en el periodo de hoy (ya: true), para que dos teléfonos no entreguen dos veces. */
function listaPrograma_(u, d) {
  const p = uno_('Programas', 'id', txt_(d.programa_id));
  if (!p) return { ok: false, error: 'datos' };
  if (!puedeArea_(u, p.o.area)) return { ok: false, error: 'permiso' };
  const per = periodo_(String(p.o.periodicidad), hoy_(), '');
  const vistos = {}, ya = {}, out = [];
  buscaFilas_('Entregas', 'programa_id', p.o.id).forEach(x => {
    if (x.o.estado === 'Cancelada') return;
    if (per && per !== 'unica' && x.o.periodo === per) ya[x.o.beneficiario_id] = true;
    if (vistos[x.o.beneficiario_id]) return;
    vistos[x.o.beneficiario_id] = true;
    const b = uno_('Beneficiarios', 'id', x.o.beneficiario_id);
    if (b && String(b.o.activo).toUpperCase() !== 'NO' && visible_(u, b.o)) out.push(resumen_(b.o));
  });
  out.forEach(r => { if (ya[r.id]) r.ya = true; });
  out.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  return { ok: true, programa_id: p.o.id, periodo: per, beneficiarios: out };
}

/* ---------- Sincronización: lote de operaciones capturadas en el teléfono ---------- */
function idReal_(id) { const a = uno_('Alias', 'id_telefono', id); return a ? String(a.o.id_real) : id; }
function sync_(u, ops) {
  if (!Array.isArray(ops) || ops.length > 200) return { ok: false, error: 'datos' };
  const L = LockService.getScriptLock();
  try { L.waitLock(25000); } catch (e) { return { ok: false, error: 'ocupado' }; }
  try {
    Object.keys(HOJAS).forEach(n => encabezados_(n));
    const resultados = ops.map(op => {
      const opId = txt_(op && op.op_id, 60);
      if (!ID_RE.test(opId)) return { op_id: opId, ok: false, error: 'datos' };
      const ya = uno_('Operaciones', 'op_id', opId);
      if (ya) return Object.assign(leeJson_(ya.o.resultado, {}), { op_id: opId, repetida: true });
      let r;
      try { r = operacion_(u, op.tipo, op.datos || {}); }
      catch (err) { return { op_id: opId, ok: false, error: 'ocupado' }; } /* error raro: el teléfono lo reintenta */
      r.op_id = opId;
      /* Los errores de permiso y de datos sí se guardan: reintentar no los arregla. */
      agrega_('Operaciones', { op_id: opId, ts: new Date(), usuario: u.id, tipo: txt_(op.tipo, 30), resultado: JSON.stringify(r) });
      return r;
    });
    return { ok: true, resultados };
  } finally { L.releaseLock(); }
}
function operacion_(u, tipo, d) {
  const puede = {
    beneficiario: ['admin', 'responsable', 'capturista'], entrega: ['admin', 'responsable', 'capturista'],
    solicitud: ['admin', 'responsable', 'capturista'], integrante: ['admin', 'responsable', 'capturista'],
    correccion: ['admin', 'responsable', 'capturista'], evento: ['admin', 'responsable'], lote: ['admin', 'responsable'],
    programa: ['admin', 'responsable'], editar: ['admin', 'responsable'], ausencia: ['admin', 'responsable', 'capturista'],
    opinion: ['admin', 'responsable', 'capturista', 'consulta']
  };
  if (!puede[tipo]) return { ok: false, error: 'accion' };
  if (puede[tipo].indexOf(u.rol) < 0) return { ok: false, error: 'permiso' };
  return ({ beneficiario: opBeneficiario_, entrega: opEntrega_, solicitud: opSolicitud_, integrante: opIntegrante_,
    correccion: opCorreccion_, evento: opEvento_, lote: opLote_, programa: opPrograma_, editar: opEditar_, ausencia: opAusencia_,
    opinion: opOpinion_ })[tipo](u, d);
}
/* En la lista de un programa periódico, la persona no se presentó: no es entrega; queda en la bitácora con su periodo. */
function opAusencia_(u, d) {
  const p = uno_('Programas', 'id', txt_(d.programa_id, 40));
  if (!p) return { ok: false, error: 'datos', campo: 'programa' };
  if (!puedeArea_(u, p.o.area)) return { ok: false, error: 'permiso' };
  const benId = idReal_(txt_(d.beneficiario_id, 40).toUpperCase());
  if (!uno_('Beneficiarios', 'id', benId)) return { ok: false, error: 'datos', campo: 'beneficiario' };
  const fecha = txt_(d.fecha, 10) || hoy_();
  if (!fechaOk_(fecha)) return { ok: false, error: 'datos', campo: 'fecha' };
  const per = periodo_(String(p.o.periodicidad), fecha, '');
  bitacora_(u, 'no_se_presento', 'Entregas', benId, 'programa_id', '', p.o.id + ' · ' + per, txt_(d.motivo, 200) || 'No se presentó');
  return { ok: true, id: benId, periodo: per };
}

/* Alta de beneficiario. Mismo CURP = misma persona: no se duplica y el id del teléfono queda como alias.
   Sin CURP, mismo nombre y nacimiento: se guarda, pero en "Revisar", nunca se une sola. */
function opBeneficiario_(u, d) {
  const tipos = CATALOGOS_BASE.tipo_beneficiario, tipo = tipos.indexOf(d.tipo) >= 0 ? d.tipo : 'persona';
  const idTel = txt_(d.id, 40).toUpperCase(), nombre = txt_(d.nombre, 150);
  if (!ID_RE.test(idTel) || !nombre) return { ok: false, error: 'datos' };
  const curp = txt_(d.curp, 18).toUpperCase(), area = txt_(d.area, 80), fuente = txt_(d.fuente, 200) || 'Captura en app';
  if (curp && !CURP_RE.test(curp)) return { ok: false, error: 'datos', campo: 'curp' };
  if (tipo === 'persona' && curp) {
    const ex = uno_('Beneficiarios', 'curp', curp);
    if (ex) {
      if (ex.o.id !== idTel) agrega_('Alias', { id_telefono: idTel, id_real: ex.o.id, ts: new Date() });
      /* Procedencia: la misma persona viene en el padrón de otra área. Se anota el área; no se cambia ningún otro dato. */
      const areas = lista_(ex.o.areas || ex.o.area_alta);
      if (area && areas.indexOf(area) < 0) {
        cambia_('Beneficiarios', ex.fila, 'areas', areas.concat(area).join('; '));
        bitacora_(u, 'tambien_en_area', 'Beneficiarios', ex.o.id, 'areas', areas.join('; '), area, fuente);
      }
      return { ok: true, id: ex.o.id, aviso: 'ya_registrado' };
    }
  }
  if (uno_('Beneficiarios', 'id', idTel)) return { ok: true, id: idTel };
  const nac = txt_(d.nacimiento, 10), sexo = txt_(d.sexo, 10);
  if (nac && (!fechaOk_(nac) || nac > hoy_())) return { ok: false, error: 'datos', campo: 'nacimiento' };
  const la = Number(d.lat), lo = Number(d.lng), conPunto = d.lat !== '' && d.lat != null && enMexico_(la, lo);
  const avisos = [];
  let estado = 'Completo', dup = '';
  if (tipo === 'persona') {
    if (!curp || !nac || CATALOGOS_BASE.sexo.indexOf(sexo) < 0) estado = 'Provisional';
    if (!curp) {
      const parecidos = buscaFilas_('Beneficiarios', 'nombre_norm', norm_(nombre))
        .filter(x => !nac || !x.o.nacimiento || fecha_(x.o.nacimiento) === nac).map(x => x.o.id);
      if (parecidos.length) { estado = 'Revisar'; dup = parecidos.slice(0, 5).join(';'); avisos.push('posible_duplicado'); }
    }
    if (nac && edad_(nac) < 18 && !txt_(d.tutor_id)) avisos.push('menor_sin_tutor');
  }
  if (!conPunto) avisos.push('ubicacion_pendiente');
  const grupos = lista_(d.grupos).slice(0, 60).map(g => txt_(g, 80));
  agrega_('Beneficiarios', {
    id: idTel, tipo, curp, nombre, nombre_norm: norm_(nombre), nacimiento: nac, sexo, telefono: txt_(d.telefono, 20),
    localidad: txt_(d.localidad, 120), colonia: txt_(d.colonia, 120), direccion: txt_(d.direccion, 200), cp: /^\d{5}$/.test(d.cp) ? d.cp : '',
    lat: conPunto ? la : '', lng: conPunto ? lo : '', precision_m: conPunto && isFinite(Number(d.precision_m)) ? Math.round(Number(d.precision_m)) : '',
    origen_ubicacion: conPunto ? (d.origen_ubicacion === 'mapa' ? 'mapa' : 'GPS') : (txt_(d.direccion) ? 'pendiente_direccion' : 'pendiente'),
    grupos: grupos.join('; '), grupo_otro: txt_(d.grupo_otro, 80), tutor_id: d.tutor_id ? idReal_(txt_(d.tutor_id, 40).toUpperCase()) : '',
    datos_extra: d.datos_extra ? JSON.stringify(d.datos_extra).slice(0, 2000) : '', estado, posible_duplicado_de: dup,
    confidencial: d.confidencial ? 'SI' : '', area_alta: area, alta_por: u.id, alta_ts: new Date(), activo: 'SI', fuente, areas: area
  });
  bitacora_(u, 'alta', 'Beneficiarios', idTel, 'estado', '', estado);
  return { ok: true, id: idTel, estado, avisos };
}
function edad_(nac) {
  const h = hoy_(), a = Number(h.slice(0, 4)) - Number(nac.slice(0, 4));
  return h.slice(5) < nac.slice(5) ? a - 1 : a;
}

/* Periodo de una entrega según la periodicidad del programa; sirve para avisar entregas repetidas. */
function periodo_(per, fecha, eventoId) {
  const y = fecha.slice(0, 4), m = Number(fecha.slice(5, 7)), dd = Number(fecha.slice(8, 10));
  switch (per) {
    case 'unica': return 'unica';
    case 'anual': return y;
    case 'semestral': return y + '-S' + (m <= 6 ? 1 : 2);
    case 'trimestral': return y + '-T' + Math.ceil(m / 3);
    case 'bimestral': return y + '-B' + Math.ceil(m / 2);
    case 'mensual': return fecha.slice(0, 7);
    case 'quincenal': return fecha.slice(0, 7) + '-Q' + (dd <= 15 ? 1 : 2);
    case 'semanal': { const d = new Date(fecha + 'T12:00:00Z'), j = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      return y + '-W' + Math.ceil(((d - j) / 864e5 + j.getUTCDay() + 1) / 7); }
    case 'por_evento': return eventoId ? 'evento:' + eventoId : fecha;
    default: return ''; /* por_avance y por_demanda: no se avisa repetición */
  }
}

/* Entrega de un apoyo. Nunca se bloquea por reglas: se guarda y, si algo no cuadra, queda en "Revisar" con la alerta. */
function opEntrega_(u, d) {
  const id = txt_(d.id, 40).toUpperCase();
  if (!ID_RE.test(id)) return { ok: false, error: 'datos' };
  if (uno_('Entregas', 'id', id)) return { ok: true, id };
  const p = uno_('Programas', 'id', txt_(d.programa_id, 40));
  if (!p || String(p.o.activo).toUpperCase() === 'NO') return { ok: false, error: 'datos', campo: 'programa' };
  if (!puedeArea_(u, p.o.area)) return { ok: false, error: 'permiso' };
  const benId = idReal_(txt_(d.beneficiario_id, 40).toUpperCase()), b = uno_('Beneficiarios', 'id', benId);
  if (!b) return { ok: false, error: 'datos', campo: 'beneficiario' };
  let ev = null;
  if (d.evento_id) { ev = uno_('Eventos', 'id', txt_(d.evento_id, 40).toUpperCase()); if (!ev) return { ok: false, error: 'datos', campo: 'evento' }; }
  let fecha = txt_(d.fecha, 10) || (ev ? fecha_(ev.o.fecha) : '') || hoy_();
  if (!fechaOk_(fecha)) return { ok: false, error: 'datos', campo: 'fecha' };
  const cantidad = d.cantidad === '' || d.cantidad == null ? 1 : Number(d.cantidad);
  if (!(cantidad > 0)) return { ok: false, error: 'datos', campo: 'cantidad' };
  const mu = p.o.monto_unitario === '' ? null : Number(p.o.monto_unitario);
  const monto = d.monto !== '' && d.monto != null && Number(d.monto) >= 0 ? Number(d.monto) : (mu !== null ? mu * cantidad : '');
  const per = periodo_(String(p.o.periodicidad), fecha, ev ? ev.o.id : '');
  const alertas = [];
  if (per) {
    const rep = buscaFilas_('Entregas', 'beneficiario_id', benId)
      .some(x => x.o.programa_id === p.o.id && x.o.periodo === per && x.o.estado !== 'Cancelada');
    if (rep) alertas.push('repetida_en_periodo');
  }
  /* Inventario: si no se dice de qué lote sale, se toma el primer lote del programa que aún tenga existencia. */
  const usadoDe_ = id => buscaFilas_('Entregas', 'lote_id', id).filter(x => x.o.estado !== 'Cancelada')
    .reduce((s, x) => s + Number(x.o.cantidad || 0), 0);
  /* Una entrega importada de un padrón viejo ya ocurrió: no se descuenta de los lotes de hoy. */
  const fuente = txt_(d.fuente, 200) || 'Captura en app', importada = /^Importado/.test(fuente);
  /* Entrega que cumple una petición de Cumplimos: se guarda su folio (lo teclea o pega quien captura; las apps no se leen entre sí). */
  const origen = folioCumplimos_(d.origen);
  let loteId = txt_(d.lote_id, 40).toUpperCase();
  if (importada) loteId = '';
  else if (loteId) {
    const lote = uno_('Lotes', 'id', loteId);
    if (!lote) alertas.push('lote_desconocido');
    else if (usadoDe_(loteId) + cantidad > Number(lote.o.cantidad)) alertas.push('lote_agotado');
  } else {
    const lotes = buscaFilas_('Lotes', 'programa_id', p.o.id);
    if (lotes.length) {
      const libre = lotes.find(l => usadoDe_(l.o.id) + cantidad <= Number(l.o.cantidad));
      if (libre) loteId = libre.o.id;
      else { loteId = lotes[lotes.length - 1].o.id; alertas.push('lote_agotado'); }
    }
  }
  const evid = lista_(p.o.evidencia), fotos = guardaEvidencia_(id, d.evidencia);
  const faltan = importada ? [] : evid.filter(t => !fotos.some(f => f.tipo === t)); /* la evidencia de lo importado es el archivo del área */
  if (faltan.length) alertas.push('falta_evidencia:' + faltan.join(','));
  const la = Number(d.lat), lo = Number(d.lng), punto = d.lat !== '' && d.lat != null && enMexico_(la, lo);
  const estado = alertas.some(a => a !== 'lote_desconocido' && a.indexOf('falta_evidencia') !== 0) ? 'Revisar' : 'Valida';
  agrega_('Entregas', {
    id, beneficiario_id: benId, programa_id: p.o.id, evento_id: ev ? ev.o.id : '', solicitud_id: txt_(d.solicitud_id, 40).toUpperCase(),
    lote_id: loteId, fecha, periodo: per, cantidad, unidad: p.o.unidad, monto, recibio: d.recibio === 'representante' ? 'representante' : 'beneficiario',
    representante: d.recibio === 'representante' ? txt_(d.representante, 150) : '', evidencia: importada ? 'archivo:' + fuente : fotos.map(f => f.tipo + ':' + f.ref).join(';'),
    lat: punto ? la : (ev ? ev.o.lat : ''), lng: punto ? lo : (ev ? ev.o.lng : ''), area: p.o.area, capturista: u.id, estado,
    alerta: alertas.join(';'), ts: new Date(), datos_extra: d.datos_extra ? JSON.stringify(d.datos_extra).slice(0, 2000) : '', fuente,
    origen: origen ? 'Cumplimos ' + origen : ''
  });
  if (String(p.o.confidencial).toUpperCase() === 'SI' && String(b.o.confidencial).toUpperCase() !== 'SI') {
    cambia_('Beneficiarios', b.fila, 'confidencial', 'SI');
    if (!b.o.area_alta) cambia_('Beneficiarios', b.fila, 'area_alta', p.o.area);
  }
  bitacora_(u, 'alta', 'Entregas', id, 'estado', '', estado);
  return { ok: true, id, estado, alertas, origen: origen ? 'Cumplimos ' + origen : '' };
}
/* Folio de Cumplimos: 2 a 4 letras, guion y número (PET-0001, COM-12). Acepta «pet 12» o el texto que se pegue con el folio dentro. */
function folioCumplimos_(x) {
  const m = String(x == null ? '' : x).toUpperCase().match(/\b([A-Z]{2,4})[\s-]?(\d{1,6})\b/);
  return m ? m[1] + '-' + m[2] : '';
}
/* Opinión de quien usa la app: sí le sirve, más o menos o no, de qué parte y qué cambiaría. Una por envío; reenviar no duplica. */
const SIRVE_ = ['si', 'mas_o_menos', 'no'];
function opOpinion_(u, d) {
  const id = txt_(d.id, 40).toUpperCase();
  if (!ID_RE.test(id) || SIRVE_.indexOf(d.sirve) < 0) return { ok: false, error: 'datos' };
  if (uno_('Opiniones', 'id', id)) return { ok: true, id };
  agrega_('Opiniones', { id, ts: new Date(), usuario: u.id, rol: u.rol, sirve: d.sirve, parte: txt_(d.parte, 60), comentario: txt_(d.comentario, 1000) });
  return { ok: true, id };
}
/* Fotos, firma, lista o recibo: se guardan comprimidas en la carpeta privada del ayuntamiento. */
function guardaEvidencia_(id, ev) {
  if (!Array.isArray(ev)) return [];
  return ev.slice(0, 6).map((x, i) => {
    const tipo = CATALOGOS_BASE.evidencia.indexOf(x && x.tipo) >= 0 ? x.tipo : 'foto';
    if (x && x.ref) return { tipo, ref: txt_(x.ref, 120) }; /* evidencia en papel con folio */
    const b64 = String(x && x.b64 || '').split(',').pop();
    if (!b64 || typeof DriveApp === 'undefined') return null;
    const carpeta = carpeta_();
    const f = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'image/jpeg', id + '_' + tipo + '_' + i + '.jpg'));
    return { tipo, ref: f.getId() };
  }).filter(Boolean);
}
function carpeta_() {
  const id = config_('CARPETA_EVIDENCIA');
  if (id) try { return DriveApp.getFolderById(id); } catch (e) {}
  const c = DriveApp.createFolder('Padrón · evidencias (privada) · ' + (config_('MUNICIPIO') || 'ayuntamiento'));
  ponConfig_('CARPETA_EVIDENCIA', c.getId());
  return c;
}

function opSolicitud_(u, d) {
  const id = txt_(d.id, 40).toUpperCase();
  if (!ID_RE.test(id)) return { ok: false, error: 'datos' };
  if (uno_('Solicitudes', 'id', id)) return { ok: true, id };
  const benId = idReal_(txt_(d.beneficiario_id, 40).toUpperCase());
  if (!uno_('Beneficiarios', 'id', benId)) return { ok: false, error: 'datos', campo: 'beneficiario' };
  const p = d.programa_id ? uno_('Programas', 'id', txt_(d.programa_id, 40)) : null;
  const area = p ? p.o.area : txt_(d.area, 80);
  if (!area || !txt_(d.descripcion)) return { ok: false, error: 'datos' };
  agrega_('Solicitudes', { id, beneficiario_id: benId, programa_id: p ? p.o.id : '', area, fecha: txt_(d.fecha, 10) || hoy_(),
    descripcion: txt_(d.descripcion, 500), estatus: 'Recibida', actualizado: new Date(), capturista: u.id });
  bitacora_(u, 'alta', 'Solicitudes', id, 'estatus', '', 'Recibida');
  return { ok: true, id };
}
function opIntegrante_(u, d) {
  const id = txt_(d.id, 40).toUpperCase(), g = idReal_(txt_(d.grupo_id, 40).toUpperCase()), p = idReal_(txt_(d.persona_id, 40).toUpperCase());
  if (!ID_RE.test(id) || !uno_('Beneficiarios', 'id', g) || !uno_('Beneficiarios', 'id', p) || g === p) return { ok: false, error: 'datos' };
  if (uno_('Integrantes', 'id', id)) return { ok: true, id };
  agrega_('Integrantes', { id, grupo_id: g, persona_id: p, rol: txt_(d.rol, 40) || 'integrante', alta_por: u.id, alta_ts: new Date() });
  return { ok: true, id };
}
/* Quien captura no corrige directo: deja la petición en la bitácora para su responsable. */
function opCorreccion_(u, d) {
  const reg = idReal_(txt_(d.registro, 40).toUpperCase()), t = txt_(d.texto, 500);
  if (!reg || !t) return { ok: false, error: 'datos' };
  bitacora_(u, 'pide_correccion', txt_(d.hoja, 30) || 'Beneficiarios', reg, '', '', '', t);
  return { ok: true };
}
function opEvento_(u, d) {
  const id = txt_(d.id, 40).toUpperCase(), p = uno_('Programas', 'id', txt_(d.programa_id, 40));
  if (!ID_RE.test(id) || !p || !txt_(d.nombre)) return { ok: false, error: 'datos' };
  if (!puedeArea_(u, p.o.area)) return { ok: false, error: 'permiso' };
  if (uno_('Eventos', 'id', id)) return { ok: true, id };
  const f = txt_(d.fecha, 10) || hoy_();
  if (!fechaOk_(f)) return { ok: false, error: 'datos', campo: 'fecha' };
  const la = Number(d.lat), lo = Number(d.lng), punto = d.lat !== '' && d.lat != null && enMexico_(la, lo);
  agrega_('Eventos', { id, nombre: txt_(d.nombre, 150), programa_id: p.o.id, area: p.o.area, fecha: f, lugar: txt_(d.lugar, 200),
    lat: punto ? la : '', lng: punto ? lo : '', localidad: txt_(d.localidad, 120), estado: 'Abierto', creado_por: u.id, creado: new Date() });
  bitacora_(u, 'alta', 'Eventos', id, 'estado', '', 'Abierto');
  return { ok: true, id };
}
function opLote_(u, d) {
  const id = txt_(d.id, 40).toUpperCase(), p = uno_('Programas', 'id', txt_(d.programa_id, 40)), c = Number(d.cantidad);
  if (!ID_RE.test(id) || !p || !(c > 0)) return { ok: false, error: 'datos' };
  if (!puedeArea_(u, p.o.area)) return { ok: false, error: 'permiso' };
  if (uno_('Lotes', 'id', id)) return { ok: true, id };
  agrega_('Lotes', { id, programa_id: p.o.id, descripcion: txt_(d.descripcion, 200), cantidad: c, unidad: p.o.unidad,
    fecha: txt_(d.fecha, 10) || hoy_(), proveedor: txt_(d.proveedor, 150), factura: txt_(d.factura, 60),
    fuente_recurso: txt_(d.fuente_recurso, 40) || p.o.fuente_recurso, creado_por: u.id, creado: new Date() });
  bitacora_(u, 'alta', 'Lotes', id, 'cantidad', '', c);
  return { ok: true, id };
}
/* Programa = plantilla del apoyo. Lo da de alta el administrador o el responsable de esa área. */
function opPrograma_(u, d) {
  const id = txt_(d.id, 40).toUpperCase(), area = txt_(d.area, 80), C = CATALOGOS_BASE;
  if (!ID_RE.test(id) || !txt_(d.nombre) || !area) return { ok: false, error: 'datos' };
  if (!puedeArea_(u, area)) return { ok: false, error: 'permiso' };
  if (uno_('Programas', 'id', id)) return { ok: true, id };
  const per = C.periodicidad.indexOf(d.periodicidad) >= 0 ? d.periodicidad : 'unica';
  const tb = C.tipo_beneficiario.indexOf(d.tipo_beneficiario) >= 0 ? d.tipo_beneficiario : 'persona';
  const mu = d.monto_unitario === '' || d.monto_unitario == null ? '' : Number(d.monto_unitario);
  if (mu !== '' && !(mu >= 0)) return { ok: false, error: 'datos', campo: 'monto_unitario' };
  agrega_('Programas', { id, nombre: txt_(d.nombre, 150), area, tipo_apoyo: txt_(d.tipo_apoyo, 60), tipo_beneficiario: tb,
    unidad: txt_(d.unidad, 40) || 'piezas', monto_unitario: mu, periodicidad: per, fuente_recurso: txt_(d.fuente_recurso, 40),
    evidencia: lista_(d.evidencia).filter(x => C.evidencia.indexOf(x) >= 0).join(';'), confidencial: d.confidencial ? 'SI' : '',
    campos_extra: Array.isArray(d.campos_extra) ? JSON.stringify(d.campos_extra.slice(0, 15)) : '', activo: 'SI', creado: new Date(), creado_por: u.id });
  bitacora_(u, 'alta', 'Programas', id, 'nombre', '', txt_(d.nombre, 150));
  return { ok: true, id };
}
/* Corrección directa (administrador o responsable del área). Siempre con motivo y valor anterior en la bitácora. */
const EDITABLES = {
  Beneficiarios: ['tipo', 'curp', 'nombre', 'nacimiento', 'sexo', 'telefono', 'localidad', 'colonia', 'direccion', 'cp', 'lat', 'lng',
    'origen_ubicacion', 'grupos', 'grupo_otro', 'tutor_id', 'estado', 'posible_duplicado_de', 'confidencial', 'activo'],
  Entregas: ['fecha', 'cantidad', 'monto', 'recibio', 'representante', 'estado', 'alerta', 'lote_id'],
  Solicitudes: ['estatus', 'descripcion', 'programa_id'],
  Eventos: ['nombre', 'fecha', 'lugar', 'lat', 'lng', 'localidad', 'estado'],
  Programas: ['nombre', 'unidad', 'monto_unitario', 'periodicidad', 'fuente_recurso', 'evidencia', 'confidencial', 'activo']
};
function opEditar_(u, d) {
  const n = String(d.hoja), motivo = txt_(d.motivo, 300), cambios = d.cambios || {};
  if (!EDITABLES[n] || !motivo || typeof cambios !== 'object') return { ok: false, error: 'datos' };
  const f = uno_(n, 'id', idReal_(txt_(d.id, 40).toUpperCase()));
  if (!f) return { ok: false, error: 'datos' };
  const area = n === 'Beneficiarios' ? (f.o.area_alta || '') : f.o.area !== undefined ? f.o.area
    : (uno_('Programas', 'id', f.o.programa_id) || { o: {} }).o.area;
  if (!esAdmin_(u) && !(area && puedeArea_(u, area))) return { ok: false, error: 'permiso' };
  const hechos = [];
  Object.keys(cambios).forEach(c => {
    if (EDITABLES[n].indexOf(c) < 0) return;
    let v = txt_(cambios[c], 300);
    if (c === 'curp') { v = v.toUpperCase(); if (v && !CURP_RE.test(v)) return; }
    if (c === 'estatus' && CATALOGOS_BASE.estatus_solicitud.indexOf(v) < 0) return;
    const antes = f.o[c] instanceof Date ? fecha_(f.o[c]) : String(f.o[c]);
    if (antes === v) return;
    cambia_(n, f.fila, c, v);
    if (n === 'Beneficiarios' && c === 'nombre') cambia_(n, f.fila, 'nombre_norm', norm_(v));
    if (n === 'Solicitudes') cambia_(n, f.fila, 'actualizado', new Date());
    bitacora_(u, 'cambio', n, f.o.id, c, antes, v, motivo);
    hechos.push(c);
  });
  return { ok: true, id: f.o.id, cambiados: hechos };
}

/* ---------- Usuarios (solo administrador, con señal) ---------- */
function usuarios_() {
  return { ok: true, usuarios: filas_('Usuarios').map(x => ({ id: x.id, nombre: x.nombre, rol: x.rol, areas: lista_(x.areas),
    activo: String(x.activo).toUpperCase() === 'SI' })) };
}
function crearUsuarioWeb_(u, d) {
  if (!esAdmin_(u)) return { ok: false, error: 'permiso' };
  const nombre = txt_(d.nombre, 100), rol = ROLES.indexOf(d.rol) >= 0 ? d.rol : 'capturista', areas = lista_(d.areas);
  if (!nombre || (rol !== 'admin' && !areas.length)) return { ok: false, error: 'datos' };
  const r = creaUsuario_(u, nombre, rol, areas, d.soloLectura === true);
  return { ok: true, id: r.id, enlace: r.enlace, token: r.token };
}
function bajaUsuario_(u, d) {
  if (!esAdmin_(u)) return { ok: false, error: 'permiso' };
  if (d.id === u.id) return { ok: false, error: 'propia' };
  const f = uno_('Usuarios', 'id', txt_(d.id, 40));
  if (!f) return { ok: false, error: 'datos' };
  cambia_('Usuarios', f.fila, 'activo', 'NO');
  bitacora_(u, 'baja_usuario', 'Usuarios', f.o.id, 'activo', 'SI', 'NO', txt_(d.motivo, 200));
  return { ok: true };
}

/* ---------- Para la app de administrador del Centro (solo administrador) ---------- */
/* Números del municipio: lo vencido y lo que requiere atención. Vencido: solicitud abierta con más de d.dias (30) días
   y evento abierto con fecha pasada. Atención: registros en Revisar, entregas con alerta y personas sin CURP (Provisional). */
function resumenMunicipio_(d) {
  const hoy = hoy_(), mes = hoy.slice(0, 7), dias = Math.min(365, Math.max(1, Number(d && d.dias) || 30));
  const limite = Utilities.formatDate(new Date(Date.now() - dias * 864e5), TZ, 'yyyy-MM-dd');
  const ben = filas_('Beneficiarios').filter(b => String(b.activo).toUpperCase() !== 'NO');
  const ent = filas_('Entregas').filter(e => e.estado !== 'Cancelada');
  const cerradas = ['Entregada', 'Rechazada', 'Cancelada'];
  const sol = filas_('Solicitudes').filter(x => cerradas.indexOf(String(x.estatus)) < 0);
  const evs = filas_('Eventos').filter(x => x.estado !== 'Cerrado');
  const opi = filas_('Opiniones'), cuenta = v => opi.filter(x => x.sirve === v).length;
  return { ok: true, version: VERSION, municipio: config_('MUNICIPIO'), dias,
    beneficiarios: ben.length, provisionales: ben.filter(b => b.estado === 'Provisional').length,
    beneficiarios_revisar: ben.filter(b => b.estado === 'Revisar').length,
    entregas: ent.length, entregas_mes: ent.filter(e => fecha_(e.fecha).slice(0, 7) === mes).length,
    entregas_revisar: ent.filter(e => e.estado === 'Revisar').length,
    entregas_alerta: ent.filter(e => String(e.alerta)).length,
    solicitudes_abiertas: sol.length, solicitudes_vencidas: sol.filter(x => fecha_(x.fecha) && fecha_(x.fecha) < limite).length,
    eventos_vencidos: evs.filter(x => fecha_(x.fecha) && fecha_(x.fecha) < hoy).length,
    usuarios: filas_('Usuarios').filter(x => String(x.activo).toUpperCase() === 'SI').length,
    entregas_cumplimos: ent.filter(e => String(e.origen || '')).length,
    opiniones: { si: cuenta('si'), mas_o_menos: cuenta('mas_o_menos'), no: cuenta('no') } };
}
/* Borra las copias guardadas para que el servidor y la app se tomen de la versión maestra en este momento. */
function actualizar_() {
  const c = CacheService.getScriptCache();
  c.remove('app_html'); c.remove('nucleo');
  return { ok: true, version: VERSION };
}

/* =====================================================================
   APP DE MANDO DEL CID («Padrón · Mando», orden 36e del Arquitecto)
   Usa la Pieza común 1.2 de Timón: clave de mando por municipio guardada solo como huella, ventana para ponerla,
   freno por aparato, bitácora de entradas, registro chico en el Drive del municipio y «ver como» solo para mirar.
   La clave la escribe Javier en la app de mando (cifrada con su PIN en su aparato); aquí solo llega para compararla.
   ===================================================================== */
const MANDO_ = { id: 'MANDO', nombre: 'Padrón · Mando' };
const REGISTRO_ARCHIVO_ = 'Padrón · registro.json';
const FRENO_MAX_ = 5, FRENO_SEG_ = 900, ALERTA_ = 'alerta_seguridad';
const VENTANA_MIN_ = 15, VENTANA_INSTALAR_MIN_ = 30, PASE_SEG_ = 7200;
const props_ = () => PropertiesService.getScriptProperties();
const digest_ = t => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8));
function igual_(a, b) { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function limite_(k, max) { const c = CacheService.getScriptCache(), kk = k + '_' + Math.floor(Date.now() / 36e5), n = Number(c.get(kk) || 0) + 1; c.put(kk, String(n), 3700); return n <= max; }

/* Huella corta de un aparato: lo identifica en la bitácora sin guardar su id. */
const huellaCorta_ = d => /^[a-z0-9]{10,40}$/.test(String(d || '')) ? digest_('aparato|' + d).replace(/[^A-Za-z0-9]/g, '').slice(0, 8) : 'sin-id';
/* Freno: 5 claves equivocadas desde UN aparato lo pausan 15 minutos (solo a ese aparato) y queda una alerta en la bitácora. */
/* Freno general (Pieza común 1.3): el id del aparato lo manda quien llama; si alguien lo cambia en cada intento, igual
   lo para este contador de todos los aparatos: 20 fallos en 15 minutos pausan la clave de mando 15 minutos y dejan alerta. */
const FRENO_GENERAL_ = 20;
function frenado_(d) {
  const c = CacheService.getScriptCache();
  if (c.get('freno_general')) return { ok: false, pausa: true, error: 'La clave de mando de este municipio está en pausa 15 minutos por muchos intentos equivocados.' };
  return c.get('freno_' + huellaCorta_(d)) ? { ok: false, pausa: true, error: 'Este aparato quedó en pausa 15 minutos por intentos equivocados.' } : null;
}
function fallo_(d, que) {
  const c = CacheService.getScriptCache(), hc = huellaCorta_(d), k = 'fallos_' + hc, n = Number(c.get(k) || 0) + 1;
  const g = Number(c.get('fallos_general') || 0) + 1;
  c.put('fallos_general', String(g), FRENO_SEG_);
  if (g >= FRENO_GENERAL_) {
    c.put('freno_general', '1', FRENO_SEG_); c.remove('fallos_general');
    bitacora_({ id: 'ALERTA' }, ALERTA_, 'Mando', '', '', '', 'Clave de mando en pausa 15 minutos', FRENO_GENERAL_ + ' intentos equivocados desde varios aparatos');
  }
  c.put(k, String(n), FRENO_SEG_);
  if (n >= FRENO_MAX_) {
    c.put('freno_' + hc, '1', FRENO_SEG_); c.remove(k);
    bitacora_({ id: 'ALERTA' }, ALERTA_, 'Mando', '', '', '', 'Aparato ' + hc + ' en pausa 15 minutos', FRENO_MAX_ + ' intentos con ' + que);
  }
}
/* Cada entrada a la app de mando queda en la bitácora (una vez cada 10 minutos por aparato). */
function entradaMando_(d) {
  const c = CacheService.getScriptCache(), hc = huellaCorta_(d);
  if (c.get('entro_' + hc)) return;
  c.put('entro_' + hc, '1', 600);
  bitacora_(MANDO_, 'entro_mando', 'Mando', '', '', '', 'aparato ' + hc);
}

/* ---------- Clave de mando: solo su huella con sal, en Propiedades del script ---------- */
const huellaClave_ = (c, sal) => digest_(String(sal || '') + '|' + c);
function esClaveMando_(c) {
  const p = props_(), h = p.getProperty('HUELLA_MANDO');
  if (h && c && String(c).length >= 12 && igual_(huellaClave_(String(c), p.getProperty('SAL_MANDO')), h)) return true;
  Utilities.sleep(1500);
  return false;
}
const ventanaAbierta_ = () => Number(props_().getProperty('VENTANA_MANDO') || 0) > Date.now();
/* Se corre en el editor de Apps Script de ESTE municipio: borra la clave anterior y abre 15 minutos para poner otra. */
function nuevaClaveDeMando() {
  const p = props_();
  p.deleteProperty('HUELLA_MANDO'); p.deleteProperty('SAL_MANDO');
  p.setProperty('VENTANA_MANDO', String(Date.now() + VENTANA_MIN_ * 60000));
  bitacora_(MANDO_, 'ventana_clave_mando', 'Config', '', '', '', VENTANA_MIN_ + ' minutos');
  try { registro_(true); } catch (err) {}
  Logger.log('Listo. Tiene ' + VENTANA_MIN_ + ' minutos: en Padrón · Mando toque este municipio y escriba su clave de mando nueva.');
  return { ok: true };
}
/* {a:'fijarClave', nueva}: solo con la ventana abierta y sin clave. La primera que llega se queda y cierra la ventana. */
function fijarClave_(d) {
  if (!limite_('fijarClave', 20)) return { ok: false, error: 'Demasiados intentos. Espere un rato.' };
  const nueva = String(d.nueva || '');
  if (nueva.length < 12 || nueva.length > 200) return { ok: false, error: 'La clave debe tener al menos 12 letras o números.' };
  const lk = LockService.getScriptLock(); lk.waitLock(20000);
  try {
    const p = props_();
    if (p.getProperty('HUELLA_MANDO') || !ventanaAbierta_()) return { ok: false, cerrada: true, error: 'Este municipio no está esperando clave. En su Apps Script ejecute «nuevaClaveDeMando» y vuelva a intentar en menos de ' + VENTANA_MIN_ + ' minutos.' };
    const sal = Utilities.getUuid();
    p.setProperty('SAL_MANDO', sal); p.setProperty('HUELLA_MANDO', huellaClave_(nueva, sal)); p.deleteProperty('VENTANA_MANDO');
  } finally { lk.releaseLock(); }
  bitacora_(MANDO_, 'clave_mando_nueva', 'Config', '', '', '', 'desde Padrón · Mando');
  try { registro_(true); } catch (err) {}
  return { ok: true };
}

/* ---------- Registro: archivo chico en el Drive de ESTE municipio, compartido solo para leer con la cuenta del CID ----------
   Lleva app, municipio, dirección del servidor, enlace corto, versión, fecha y si ya hay clave. Nunca claves ni datos.
   La cuenta del CID es la editora de la hoja (no la dueña); si hay varias, se escribe en Config «CUENTA_CID». */
function cuentaCid_() {
  const c = config_('CUENTA_CID').toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(c)) return c;
  try {
    const libro = libro_(), dueno = String(libro.getOwner() ? libro.getOwner().getEmail() : '').toLowerCase();
    const ed = libro.getEditors().map(x => String(x.getEmail()).toLowerCase()).filter(x => x && x !== dueno);
    return ed.length === 1 ? ed[0] : '';
  } catch (err) { return ''; }
}
function urlServidor_() {
  let u = config_('URL_EXEC');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(u)) { try { u = String(ScriptApp.getService().getUrl() || ''); } catch (err) { u = ''; } }
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec$/.test(u) ? u : '';
}
function registro_(forzar) {
  const c = CacheService.getScriptCache();
  if (!forzar && c.get('registro')) return { ok: true, yaAnotado: true };
  if (typeof DriveApp === 'undefined') return { ok: false };
  const p = props_(), d = JSON.stringify({ app: 'Padrón', municipio: config_('MUNICIPIO'), exec: urlServidor_(), url: config_('URL_CORTA'),
    version: VERSION, fecha: hoy_(), clave: p.getProperty('HUELLA_MANDO') ? 'lista' : 'falta', ventana: ventanaAbierta_() });
  let f = null;
  const id = p.getProperty('REGISTRO_ID');
  if (id) try { f = DriveApp.getFileById(id); } catch (err) { f = null; }
  if (f) { if (f.getBlob().getDataAsString('UTF-8') !== d) f.setContent(d); }
  else { f = DriveApp.createFile(REGISTRO_ARCHIVO_, d, 'application/json'); p.setProperty('REGISTRO_ID', f.getId()); }
  const cid = cuentaCid_();
  if (cid && p.getProperty('REGISTRO_CON') !== cid) { f.addViewer(cid); p.setProperty('REGISTRO_CON', cid); }
  c.put('registro', '1', 21600);
  return { ok: true, sinCid: !cid };
}
/* Estado del cargador (lo anota Cargador.gs): última lectura buena de la versión maestra. */
function cargadorEstado_() {
  const p = props_(), ok = Number(p.getProperty('MAESTRA_OK') || 0);
  return { ultima: ok ? new Date(ok).toISOString() : '', horas: ok ? Math.round((Date.now() - ok) / 36e5 * 10) / 10 : null, copia: !!p.getProperty('MAESTRA_ERR') };
}

/* ---------- Bitácora para la app de mando ---------- */
function ultimasBitacora_(n) {
  const h = hoja_('Bitacora'), u = h.getLastRow();
  if (u < 2) return [];
  const desde = Math.max(2, u - n + 1);
  return h.getRange(desde, 1, u - desde + 1, HOJAS.Bitacora.length).getValues().map(r => obj_('Bitacora', r)).reverse();
}
const fechaHora_ = x => { const d = x instanceof Date ? x : new Date(x); return isNaN(d) ? String(x || '') : d.toISOString().slice(0, 16).replace('T', ' '); };
function alertasRecientes_() {
  const lim = Date.now() - 7 * 864e5;
  return ultimasBitacora_(300).filter(b => b.accion === ALERTA_ && new Date(b.ts).getTime() >= lim)
    .map(b => ({ fecha: fechaHora_(b.ts), texto: String(b.despues) + (b.motivo ? ' (' + b.motivo + ')' : '') }));
}
const ACCIONES_ = { entro_mando: 'Entró a la app de mando', ventana_clave_mando: 'Abrió ventana para clave de mando', clave_mando_nueva: 'Puso clave de mando nueva',
  alerta_seguridad: 'Alerta de seguridad', ver_como: 'Vio la app como', entrar_mando: 'Entró como administrador desde el mando', enlace_nuevo: 'Creó enlace nuevo de',
  alta_usuario: 'Alta de usuario', baja_usuario: 'Baja de usuario', alta: 'Alta', correccion: 'Corrección', edicion: 'Cambio' };
function bitacoraMando_(n) {
  const nombres = {}; filas_('Usuarios').forEach(x => nombres[x.id] = x.nombre);
  return ultimasBitacora_(n).map(b => ({ fecha: fechaHora_(b.ts), quien: b.usuario === 'MANDO' ? MANDO_.nombre : (nombres[b.usuario] || String(b.usuario)),
    ev: ACCIONES_[b.accion] || String(b.accion), det: [b.hoja, b.despues, b.motivo].filter(String).join(' · ').slice(0, 200), alerta: b.accion === ALERTA_ }));
}

/* ---------- Lo que la app de mando pinta en la tarjeta del municipio ----------
   «Vencido» en el padrón: solicitudes abiertas con más de 30 días y eventos abiertos con fecha pasada.
   «Requiere atención»: alertas de seguridad, personas en Revisar, entregas en Revisar o con alerta y personas sin CURP. */
function resumenMando_() {
  const r = resumenMunicipio_({ dias: 30 }), alertas = alertasRecientes_(), at = [];
  alertas.slice(0, 2).forEach(a => at.push({ t: 'alerta', texto: '🛡 ' + a.texto }));
  if (r.solicitudes_vencidas) at.push({ t: 'vencido', texto: r.solicitudes_vencidas + ' solicitud(es) sin respuesta en más de 30 días' });
  if (r.eventos_vencidos) at.push({ t: 'vencido', texto: r.eventos_vencidos + ' evento(s) con fecha pasada sin cerrar' });
  if (r.beneficiarios_revisar) at.push({ t: 'revisar', texto: r.beneficiarios_revisar + ' persona(s) para revisar (posible duplicado)' });
  if (r.entregas_revisar || r.entregas_alerta) at.push({ t: 'revisar', texto: (r.entregas_revisar + r.entregas_alerta) + ' entrega(s) con alerta o para revisar' });
  return Object.assign(r, { cargador: cargadorEstado_(), alertas: alertas.length, ventana: ventanaAbierta_(),
    admins: filas_('Usuarios').filter(x => String(x.activo).toUpperCase() === 'SI' && x.rol === 'admin' && String(x.solo_lectura).toUpperCase() !== 'SI').length,
    atencion: at.slice(0, 6) });
}

/* ---------- Personas, enlaces y «ver como» ---------- */
const TIPOS_ = { admin: 'Administración', responsable: 'Responsable de área', capturista: 'Captura', consulta: 'Consulta' };
function personasMando_() {
  return { ok: true, tipos: TIPOS_, lista: filas_('Usuarios').filter(x => String(x.activo).toUpperCase() === 'SI' && String(x.solo_lectura).toUpperCase() !== 'SI')
    .map(x => ({ id: String(x.id), nombre: String(x.nombre), rol: String(x.rol), tipo: TIPOS_[x.rol] || String(x.rol), areas: lista_(x.areas) })) };
}
/* El padrón guarda solo la huella de cada enlace: no se puede volver a ver. «Enlace» crea uno nuevo y el anterior deja de servir. */
function enlaceMando_(d) {
  const f = uno_('Usuarios', 'id', txt_(d.id, 40));
  if (!f || String(f.o.activo).toUpperCase() !== 'SI' || String(f.o.solo_lectura).toUpperCase() === 'SI') return { ok: false, error: 'No encontré a esa persona.' };
  const token = nuevoToken_();
  cambia_('Usuarios', f.fila, 'token_hash', huella_(token));
  bitacora_(MANDO_, 'enlace_nuevo', 'Usuarios', f.o.id, 'token_hash', '', String(f.o.nombre), d.via === 'wa' ? 'WhatsApp' : 'copiar');
  const enl = enlace_(token, f.o.nombre), mun = config_('MUNICIPIO');
  return { ok: true, enlace: enl, texto: 'Hola, ' + String(f.o.nombre).split(/\s+/)[0] + '. Este es su enlace personal para el padrón de beneficiarios' +
    (mun ? ' de ' + mun : '') + ': ' + enl + ' . Es solo para usted: no lo comparta.' };
}
/* Acceso temporal (2 horas) que abre la app del municipio desde el mando:
   · «Entrar como administrador»: todo lo del administrador; lo que haga queda en la bitácora a nombre de «Padrón · Mando».
   · «Ver como» un tipo de usuario o una persona: su misma vista, solo para mirar (el servidor no deja guardar nada).
   Se guarda solo la huella del código, en la memoria temporal del script; nunca en la hoja. */
function paseMando_(d) {
  const areas = (catalogos_().area || []), modo = String(d.modo || '');
  let u;
  if (modo === 'admin') u = { id: MANDO_.id, nombre: MANDO_.nombre, rol: 'admin', areas: [], soloLectura: false };
  else if (modo === 'rol' && ROLES.indexOf(d.rol) >= 0) u = { id: MANDO_.id, nombre: 'Ver como · ' + TIPOS_[d.rol], rol: d.rol, areas, soloLectura: true };
  else if (modo === 'persona') {
    const f = uno_('Usuarios', 'id', txt_(d.id, 40));
    if (!f || String(f.o.activo).toUpperCase() !== 'SI') return { ok: false, error: 'No encontré a esa persona.' };
    u = { id: MANDO_.id, nombre: 'Ver como · ' + f.o.nombre, rol: String(f.o.rol), areas: lista_(f.o.areas), soloLectura: true };
  } else return { ok: false, error: 'datos' };
  const token = nuevoToken_();
  CacheService.getScriptCache().put('tmp_' + huella_(token), JSON.stringify(u), PASE_SEG_);
  bitacora_(MANDO_, modo === 'admin' ? 'entrar_mando' : 'ver_como', 'Mando', '', '', '', u.nombre, modo === 'admin' ? '' : 'solo para mirar');
  return { ok: true, url: enlace_(token, ''), soloVer: u.soloLectura, horas: PASE_SEG_ / 3600 };
}
function accesoTemporal_(token) {
  try { const t = CacheService.getScriptCache().get('tmp_' + huella_(token)); return t ? JSON.parse(t) : null; } catch (err) { return null; }
}

/* ---------- Entrada de la app de mando (POST con «clave») ---------- */
function mando_(d) {
  const a = String(d.a || '');
  if (!d.clave) return a === 'fijarClave' ? fijarClave_(d) : { ok: false };
  if (!limite_('mando', 600)) return { ok: false, error: 'Demasiada actividad. Espere un rato.' };
  const fr = frenado_(d.d); if (fr) return fr;
  if (!esClaveMando_(d.clave)) { fallo_(d.d, 'clave de mando equivocada'); return { ok: false, claveMala: true }; }
  entradaMando_(d.d);
  switch (a) {
    case 'resumen': try { registro_(false); } catch (err) {} return resumenMando_();
    case 'personas': return personasMando_();
    case 'enlace': return enlaceMando_(d);
    case 'pase': return paseMando_(d);
    case 'bitacora': return { ok: true, lista: bitacoraMando_(80) };
    default: return { ok: false, error: 'accion' };
  }
}

/* =====================================================================
   ASISTENTE DE TELEGRAM DEL CID (F1.12, 29-dic-2026, ficha aprobada por Javier)
   Formato común del asistente: POST {version, servicio:'padron', accion: pedido|cambio|estado, folio, pedido, datos, cliente, clave}.
   Contesta siempre {estado: recibido|listo|falta|repetido|rechazado, mensaje, falta, enlace, motivo}.
   Apagada hasta que Javier pone la clave (menú Padrón → 4). Aquí solo se guarda su huella.
   Quien escribe es el enlace operativo del ayuntamiento: liga su Telegram con un código de 6 números que saca en la app
   y pide con el rol que ya tiene; el chat nunca da más permisos. Nunca entran ni salen datos de beneficiarios.
   ===================================================================== */
const TG_FRENO_MAX_ = 5, TG_FRENO_SEG_ = 900, TG_CODIGO_SEG_ = 900;
const sinAcento_ = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const tg_ = (estado, o) => Object.assign({ estado, mensaje: '', falta: [], enlace: '', motivo: '' }, o || {});
function claveTelegram() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Clave del asistente de Telegram', 'Escriba la misma clave que puso en la página de videos (Más → Telegram). Mínimo 12 caracteres. Para apagar la entrada, escriba APAGAR.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  ui.alert(fijaClaveTelegram_(r.getResponseText()));
}
function fijaClaveTelegram_(t) {
  t = String(t || '').trim();
  if (t.toUpperCase() === 'APAGAR') { props_().deleteProperty('TG_CLAVE'); bitacora_(null, 'telegram_apagado', 'Config', '', '', '', ''); return 'Listo: la entrada de Telegram quedó apagada.'; }
  if (t.length < 12) return 'La clave debe tener al menos 12 caracteres. No se cambió nada.';
  props_().setProperty('TG_CLAVE', huella_('tg:' + t));
  bitacora_(null, 'telegram_encendido', 'Config', '', '', '', '');
  return 'Listo: la entrada de Telegram quedó encendida.';
}
function igual_(a, b) { a = String(a); b = String(b); let x = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) x |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return x === 0; }
/* Código de 6 números para ligar el Telegram de quien pide (desde la app; dura 15 minutos y sirve una vez). */
function codigoTelegram_(u) {
  if (u.soloLectura || u.id === MANDO_.id || /^TMP/.test(String(u.id))) return { ok: false, error: 'permiso' };
  const c = CacheService.getScriptCache();
  let cod = '';
  for (let i = 0; i < 6; i++) cod += Math.floor(Math.random() * 10);
  c.put('tgc_' + cod, u.id, TG_CODIGO_SEG_);
  bitacora_(u, 'telegram_codigo', 'Usuarios', u.id, '', '', '');
  return { ok: true, codigo: cod, minutos: TG_CODIGO_SEG_ / 60 };
}
function usuarioPorId_(id) {
  const f = id ? uno_('Usuarios', 'id', String(id)) : null;
  if (!f || String(f.o.activo).toUpperCase() !== 'SI' || String(f.o.solo_lectura).toUpperCase() === 'SI') return null;
  return { id: f.o.id, nombre: f.o.nombre, rol: f.o.rol, areas: lista_(f.o.areas), soloLectura: false };
}
function frenoTelegram_(sumar) {
  const c = CacheService.getScriptCache();
  if (c.get('tg_freno')) return true;
  if (!sumar) return false;
  const n = Number(c.get('tg_fallos') || 0) + 1;
  if (n >= TG_FRENO_MAX_) { c.put('tg_freno', '1', TG_FRENO_SEG_); c.remove('tg_fallos'); bitacora_(MANDO_, ALERTA_, 'Config', '', 'telegram', '', 'pausa 15 min'); return true; }
  c.put('tg_fallos', String(n), TG_FRENO_SEG_);
  return false;
}
/* Ningún mensaje de salida lleva una CURP o un teléfono: si pasara, no se manda y lo revisa Javier. */
const SALIDA_PROHIBIDA_ = /[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z\d]\d|(?:^|\D)\d{10}(?:\D|$)/;
function telegram_(d) {
  const r = telegramAtiende_(d);
  if (SALIDA_PROHIBIDA_.test(String(r.mensaje || '')) || SALIDA_PROHIBIDA_.test(String(r.motivo || ''))) return tg_('rechazado', { motivo: 'La respuesta traía un dato personal y no se mandó.' });
  return r;
}
function telegramAtiende_(d) {
  const huellaClave = props_().getProperty('TG_CLAVE');
  if (!huellaClave) return tg_('rechazado', { motivo: 'La entrada de Telegram está apagada en este ayuntamiento: falta la clave.' });
  if (frenoTelegram_(false)) return tg_('rechazado', { motivo: 'Entrada en pausa 15 minutos por intentos equivocados.' });
  if (!igual_(huella_('tg:' + String(d.clave || '').trim()), huellaClave)) { frenoTelegram_(true); return tg_('rechazado', { motivo: 'Clave equivocada.' }); }
  if (Number(d.version) !== 1 || d.servicio !== 'padron') return tg_('rechazado', { motivo: 'Formato o servicio no reconocido.' });
  const folio = txt_(d.folio, 38).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (folio.length < 6) return tg_('rechazado', { motivo: 'Folio inválido.' });
  const opId = 'TG-' + folio, accion = String(d.accion || 'pedido');
  const L = LockService.getScriptLock();
  try { L.waitLock(20000); } catch (e) { return tg_('recibido', { mensaje: 'Sigue en proceso; le aviso en cuanto quede.' }); }
  try {
    encabezados_('Operaciones');
    const ya = uno_('Operaciones', 'op_id', opId), previo = ya ? leeJson_(ya.o.resultado, {}) : null;
    if (accion === 'estado') return previo ? previo : tg_('rechazado', { motivo: 'No hay ningún pedido con ese folio.' });
    if (previo && accion === 'cambio') return tg_('rechazado', { motivo: 'Cambio a un pedido ya hecho (' + txt_(d.pedido, 30) + '): lo revisa Javier.' });
    if (previo) return Object.assign({}, previo, { estado: 'repetido', enlace: '' });
    const datos = d.datos && typeof d.datos === 'object' ? d.datos : {};
    const r = telegramPedido_(txt_(d.pedido, 30), datos, d.cliente || {});
    if (r.estado !== 'falta') { /* lo hecho o rechazado se guarda (sin enlaces) para contestar «estado» y no repetir */
      const guarda = Object.assign({}, r, { enlace: '' });
      if (r.enlace) guarda.mensaje = 'Ya quedó hecho. Si se perdió el enlace, pida quitarle el acceso a esa persona y darle uno nuevo.';
      agrega_('Operaciones', { op_id: opId, ts: new Date(), usuario: r._u || 'telegram', tipo: 'telegram:' + txt_(d.pedido, 20), resultado: JSON.stringify(guarda) });
    }
    delete r._u;
    return r;
  } finally { L.releaseLock(); }
}
function telegramPedido_(pedido, datos, cliente) {
  /* Lo que no hace la app va con Javier: el asistente le pasa el pedido completo. */
  if (pedido === 'informes') return tg_('rechazado', { motivo: 'Pide información del Padrón. Apoyos que entregan: ' + txt_(datos.apoyos_hoy, 200) });
  if (pedido === 'falla') { bitacora_(null, 'telegram_falla', 'Config', '', '', '', '', txt_(datos.falla, 300)); return tg_('rechazado', { motivo: 'Reporte de falla: ' + txt_(datos.falla, 300) }); }
  const conocidos = ['alta_capturista', 'baja_capturista', 'resumen', 'formato', 'alta_apoyo', 'alta_evento'];
  if (conocidos.indexOf(pedido) < 0) return tg_('rechazado', { motivo: 'Pedido que la app no hace: ' + (pedido || 'sin tipo') + '.' });
  /* Quién pide: su Telegram ligado a un usuario activo del ayuntamiento. Si no, se pide el código de la app. */
  const tgId = txt_(cliente.telegram || cliente.id, 40).replace(/[^0-9A-Za-z_-]/g, '');
  if (!tgId) return tg_('rechazado', { motivo: 'El asistente no mandó quién pide (cliente.telegram).' });
  let u = usuarioPorId_(props_().getProperty('TGU_' + tgId));
  if (!u) {
    const cod = txt_(datos.codigo, 10).replace(/\D/g, ''), c = CacheService.getScriptCache();
    if (!cod) return tg_('falta', { falta: ['codigo'], mensaje: 'Para hacer cambios en su padrón necesito confirmar que usted es del ayuntamiento. En la app, en Administración, toque «Ligar con Telegram» y mándeme aquí el código de 6 números.' });
    if (frenoTelegram_(false)) return tg_('rechazado', { motivo: 'Entrada en pausa 15 minutos por intentos equivocados.' });
    const uid = c.get('tgc_' + cod);
    u = cod.length === 6 && uid ? usuarioPorId_(uid) : null;
    if (!u) { frenoTelegram_(true); return tg_('falta', { falta: ['codigo'], mensaje: 'Ese código no es válido o ya venció. Saque uno nuevo en la app, en «Ligar con Telegram», y mándemelo.' }); }
    c.remove('tgc_' + cod);
    props_().setProperty('TGU_' + tgId, u.id);
    bitacora_(u, 'telegram_ligado', 'Usuarios', u.id, '', '', 'Telegram ligado');
  }
  const r = (({ alta_capturista: tgAltaCapturista_, baja_capturista: tgBajaCapturista_, resumen: tgResumen_, formato: tgFormato_,
    alta_apoyo: tgAltaApoyo_, alta_evento: tgAltaEvento_ })[pedido])(u, datos);
  r._u = u.id;
  return r;
}
const tgSoloAdmin_ = u => tg_('rechazado', { mensaje: 'Eso lo puede pedir el administrador del padrón de su ayuntamiento.', motivo: 'Pedido de ' + u.nombre + ' (' + u.rol + '), que no es administrador.' });
function tgArea_(texto) {
  const areas = catalogos_().area || [], t = sinAcento_(texto);
  if (!t) return { falta: true, areas };
  const exacta = areas.filter(a => sinAcento_(a) === t), parecida = areas.filter(a => sinAcento_(a).indexOf(t) >= 0);
  const hallada = exacta.length ? exacta : parecida;
  return hallada.length === 1 ? { area: hallada[0] } : { falta: true, areas };
}
function tgAltaCapturista_(u, d) {
  if (!esAdmin_(u)) return tgSoloAdmin_(u);
  const nombre = txt_(d.nombre_capturista, 100), falta = [];
  if (!nombre) falta.push('nombre_capturista');
  const a = tgArea_(d.area);
  if (a.falta) falta.push('area');
  const rt = sinAcento_(d.rol), rol = /revisa|responsable|corrige/.test(rt) ? 'responsable' : /captura/.test(rt) ? 'capturista' : '';
  if (!rol) falta.push('rol');
  if (falta.length) return tg_('falta', { falta, mensaje: a.falta && d.area ? 'No encontré esa área. Las áreas de su padrón son: ' + a.areas.join(', ') + '.' : '' });
  const r = crearUsuarioWeb_(u, { nombre, rol, areas: [a.area] });
  if (!r.ok) return tg_('rechazado', { motivo: 'No se pudo dar el acceso (' + r.error + ').' });
  bitacora_(u, 'telegram_alta_usuario', 'Usuarios', r.id, 'rol', '', rol, 'Pedido por Telegram');
  return tg_('listo', { enlace: r.enlace, mensaje: 'Listo. Este es el enlace personal de ' + nombre + ' (' + a.area + '). Reenvíeselo; al abrirlo queda ligado a su celular y solo funciona ahí. Por seguridad, no lo comparta con nadie más.' });
}
function tgBajaCapturista_(u, d) {
  if (!esAdmin_(u)) return tgSoloAdmin_(u);
  const t = sinAcento_(d.nombre_capturista);
  if (!t) return tg_('falta', { falta: ['nombre_capturista'] });
  const hall = filas_('Usuarios').filter(x => String(x.activo).toUpperCase() === 'SI' && x.id !== u.id && sinAcento_(x.nombre).indexOf(t) >= 0);
  if (!hall.length) return tg_('falta', { falta: ['nombre_capturista'], mensaje: 'No encontré a nadie activo con ese nombre. ¿Me lo escribe como aparece en la app?' });
  if (hall.length > 1) return tg_('falta', { falta: ['nombre_capturista'], mensaje: 'Encontré a varias personas: ' + hall.slice(0, 5).map(x => x.nombre + ' (' + lista_(x.areas).join(', ') + ')').join('; ') + '. ¿A cuál le quito el acceso? Escríbame el nombre completo.' });
  const r = bajaUsuario_(u, { id: hall[0].id, motivo: 'Pedido por Telegram' });
  if (!r.ok) return tg_('rechazado', { motivo: 'No se pudo quitar el acceso (' + r.error + ').' });
  return tg_('listo', { mensaje: 'Listo, ' + hall[0].nombre + ' ya no puede entrar. Lo que capturó se queda guardado.' });
}
function tgResumen_(u) {
  if (!esAdmin_(u)) return tgSoloAdmin_(u);
  const r = resumenMunicipio_({});
  return tg_('listo', { mensaje: 'Así va el padrón de ' + (r.municipio || 'su ayuntamiento') + ' hoy: ' + r.beneficiarios + ' registros (' + r.provisionales + ' sin CURP), ' +
    r.entregas + ' entregas en total y ' + r.entregas_mes + ' este mes. Pendientes de revisar: ' + r.beneficiarios_revisar + ' registros y ' + r.entregas_revisar + ' entregas. Solicitudes abiertas: ' + r.solicitudes_abiertas + '.' });
}
function tgFormato_(u) {
  if (u.rol !== 'admin' && u.rol !== 'responsable') return tg_('rechazado', { mensaje: 'Eso lo puede pedir el administrador o el responsable de su área.', motivo: 'Pedido de formato de ' + u.nombre + ' (' + u.rol + ').' });
  return tg_('listo', { mensaje: 'El formato vacío está en su app, en «Importar padrón de un área», botón del formato. Llénelo con la lista de su área y súbalo ahí mismo. Por este chat no recibimos listas de personas.' });
}
function tgId_(prefijo, folio) { return prefijo + '-' + huella_(folio).replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase(); }
function tgAltaApoyo_(u, d) {
  if (!esAdmin_(u)) return tgSoloAdmin_(u);
  const nombre = txt_(d.apoyo, 150), a = tgArea_(d.area), falta = [];
  if (!nombre) falta.push('apoyo');
  if (a.falta) falta.push('area');
  const unidad = txt_(d.unidad, 40); if (!unidad) falta.push('unidad');
  const cc = sinAcento_(d.cada_cuando), per = /una vez|unica/.test(cc) ? 'unica' : CATALOGOS_BASE.periodicidad.filter(p => cc.indexOf(p) >= 0)[0] || (cc ? 'unica' : '');
  if (!per) falta.push('cada_cuando');
  const ev = sinAcento_(lista_(d.evidencia).join(' ') || d.evidencia), evidencia = ['foto', 'firma', 'lista'].filter(x => ev.indexOf(x) >= 0);
  if (!evidencia.length) falta.push('evidencia');
  if (falta.length) return tg_('falta', { falta, mensaje: a.falta && d.area ? 'No encontré esa área. Las áreas de su padrón son: ' + a.areas.join(', ') + '.' : '' });
  if (filas_('Programas').some(p => String(p.activo).toUpperCase() !== 'NO' && p.area === a.area && sinAcento_(p.nombre) === sinAcento_(nombre)))
    return tg_('repetido', { mensaje: 'Ya existe el apoyo «' + nombre + '» en ' + a.area + '.' });
  const id = tgId_('P', 'apoyo:' + a.area + ':' + nombre + ':' + Date.now());
  const r = operacion_(u, 'programa', { id, nombre, area: a.area, unidad, periodicidad: per, evidencia });
  if (!r.ok) return tg_('rechazado', { motivo: 'No se pudo dar de alta el apoyo (' + r.error + ').' });
  return tg_('listo', { mensaje: 'Listo, el apoyo «' + nombre + '» de ' + a.area + ' ya aparece en la app de sus capturistas' + (cc && !/una vez|unica/.test(cc) && per === 'unica' ? '. Quedó como entrega única; si es de otra frecuencia, ajústelo en la app.' : '.') });
}
function tgFecha_(t) {
  t = txt_(t, 20);
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) t = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) t = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  else return '';
  return fechaOk_(t) ? t : '';
}
function tgAltaEvento_(u, d) {
  if (!esAdmin_(u)) return tgSoloAdmin_(u);
  const t = sinAcento_(d.apoyo), progs = filas_('Programas').filter(p => String(p.activo).toUpperCase() !== 'NO'), falta = [];
  const exacto = progs.filter(p => sinAcento_(p.nombre) === t), parecido = t ? progs.filter(p => sinAcento_(p.nombre).indexOf(t) >= 0) : [];
  const hall = exacto.length ? exacto : parecido;
  if (hall.length !== 1) falta.push('apoyo');
  const fecha = tgFecha_(d.dia); if (!fecha) falta.push('dia');
  const sitio = txt_(d.sitio, 200); if (!sitio) falta.push('sitio');
  if (falta.length) return tg_('falta', { falta, mensaje: hall.length !== 1 && t ? 'No encontré ese apoyo. Los apoyos dados de alta son: ' + progs.slice(0, 15).map(p => p.nombre).join(', ') + '.' : '' });
  const p = hall[0], nombre = txt_(p.nombre + ' · ' + sitio, 150);
  if (filas_('Eventos').some(e => e.estado !== 'Cerrado' && e.programa_id === p.id && fecha_(e.fecha) === fecha && sinAcento_(e.lugar) === sinAcento_(sitio)))
    return tg_('repetido', { mensaje: 'Ese evento ya estaba dado de alta: ' + nombre + ', ' + fecha + '.' });
  const r = operacion_(u, 'evento', { id: tgId_('EV', 'evento:' + p.id + ':' + fecha + ':' + sitio + ':' + Date.now()), nombre, programa_id: p.id, fecha, lugar: sitio });
  if (!r.ok) return tg_('rechazado', { motivo: 'No se pudo dar de alta el evento (' + r.error + ').' });
  return tg_('listo', { mensaje: 'Listo, el evento «' + nombre + '» del ' + fecha + ' ya aparece en la app de sus capturistas.' });
}

/* =====================================================================
   CENTRAL DE IA DEL CID (orden 51 del Arquitecto; pedido de Javier 2-ene-2027: «te debes conectar a la app central»)
   El Padrón solo manda TOTALES (guía de la Central: «02 Padrón: solo totales, con analizar, tablero y grafica»).
   Nunca nombres, CURP, teléfonos, domicilios ni listas de personas. Solo el administrador lo pide, con señal.
   No usa permisos de Google nuevos: el cargador ya tiene Drive y conexiones externas.
   Para que conteste hace falta, una sola vez: que esta cuenta pueda leer «Central · dirección.json» y que Javier
   la acepte en la pantalla de la Central. Mientras, contesta con el aviso de la Central y la app lo muestra.
   ===================================================================== */
function tablaTotales_() {
  const r = resumenMunicipio_({ dias: 30 }), mes = hoy_().slice(0, 7);
  const filas = [['dato', 'valor'],
    ['beneficiarios activos', r.beneficiarios], ['provisionales (sin CURP)', r.provisionales], ['personas en Revisar', r.beneficiarios_revisar],
    ['entregas totales', r.entregas], ['entregas este mes', r.entregas_mes], ['entregas en Revisar', r.entregas_revisar],
    ['entregas con alerta', r.entregas_alerta], ['solicitudes abiertas', r.solicitudes_abiertas], ['solicitudes de más de 30 días', r.solicitudes_vencidas],
    ['eventos con fecha pasada sin cerrar', r.eventos_vencidos], ['usuarios activos', r.usuarios]];
  const prog = {}; filas_('Programas').forEach(p => { prog[p.id] = String(p.nombre || p.id).replace(/[,\n]/g, ' ').slice(0, 60); });
  const cuenta = {};
  filas_('Entregas').filter(e => e.estado !== 'Cancelada').forEach(e => {
    const m = fecha_(e.fecha).slice(0, 7); if (!m || m < Utilities.formatDate(new Date(Date.now() - 365 * 864e5), TZ, 'yyyy-MM')) return;
    const k = (prog[e.programa_id] || 'otro') + ',' + m; cuenta[k] = (cuenta[k] || 0) + 1;
  });
  const porMes = [['apoyo', 'mes', 'entregas']].concat(Object.keys(cuenta).sort().map(k => k.split(',').concat([cuenta[k]])));
  return { mes, csv: filas.map(f => f.join(',')).join('\n') + '\n\n' + porMes.map(f => f.join(',')).join('\n') };
}
function explicar_(d) {
  const c = CacheService.getScriptCache(), guardado = c.get('explicar');
  if (guardado && !(d && d.otraVez)) try { return JSON.parse(guardado); } catch (e) {}
  const t = tablaTotales_();
  const r = centralPedir_({ app: '02 · Padrón', oficio: 'analizar', tabla: t.csv, prioridad: 'cliente', calidad: 'normal',
    texto: 'Son totales del padrón de beneficiarios de un ayuntamiento (sin datos de personas). Explica en palabras sencillas, para el administrador, qué se ve: avance, lo que está pendiente de revisar y qué apoyos se mueven más o menos por mes. Sin recomendaciones políticas.' });
  if (!r.ok) return { ok: false, error: 'central', mensaje: String(r.mensaje || 'La Central no contestó.').slice(0, 300), reintentarEn: r.reintentarEn || 600 };
  const hall = (r.hallazgos || []).map(h => typeof h === 'string' ? h : (h.texto || h.titulo || JSON.stringify(h))).slice(0, 8);
  const out = { ok: true, fecha: hoy_(), hallazgos: hall, texto: String(r.texto || '').slice(0, 3000) };
  try { c.put('explicar', JSON.stringify(out), 21600); } catch (e) {}
  return out;
}

/* ---- ConectorCentral.gs de la Central de IA (zip v8, Drive 1seKu_AnGO-UPTWdkr0DCBjfo5bvlBL1I), copiado TAL CUAL. No editar aquí. ---- */
/**
 * Conector de la Central de IA del CID (Google Apps Script). Se copia tal cual en cualquier app y no lleva ninguna clave.
 * Uso:  var r = centralPedir_({ app: '07 · Discursos', texto: '…', calidad: 'alta', prioridad: 'cliente' });
 *       if (r.ok) usar(r.texto); else avisar(r.mensaje);          // r.reintentarEn = segundos
 * Opciones: sistema, json (true devuelve además r.datos ya leído), temperatura, maximo, archivos [{mime, b64}],
 *   calidad: 'alta' | 'normal' | 'rapida'      prioridad: 'cliente' (alguien espera) | 'normal' | 'fondo'
 *   datos: 'reservado' = solo IA que no usan los textos para entrenar
 * Oficios (oficio: …), además de escribir:
 *   voz {texto, voz: 'mujer'|'hombre'} → audio, mime          transcribir {archivos: [audio], segundos} → texto, partes
 *   imagen {texto, ancho, alto, archivos: hasta 4 de 512 px para editar} → imagen, mime
 *   medios {texto, tipo: 'video', forma} → medios[] con crédito   buscar {texto, tipo: 'noticias', sitio} → resultados[]
 *   leer {url} → titulo, texto        academia {texto, desde: '2020'} → obras[]       oficial {indicador, area} → serie[] del INEGI
 *   investigar {texto, tipo: 'academica'} → resumen, hallazgos[], fuentes[], texto     validar {texto} → afirmaciones[] con dictamen
 *   analizar {tabla, texto} → perfil, calidad[], hallazgos[]   tablero {tabla, titulo, estilo: 'infografia', color} → html
 *   documento | ver {archivos: [foto o PDF], sinDatos: true, texto} → texto      fondo | mejora {archivos: [foto], sinDatos: true} → imagen
 *   comentarios {lista, temas} → tonos[], clases[], temas[], etiquetas[]          acuerdos {archivos: [audio] o texto, segundos} → resumen, acuerdos[], pendientes[]
 *   responder {texto, documento} → respuesta, citas[]     revisar {texto, documento: reglas, autor: iaId} → calificacion, problemas[]
 *   parecidos {lista, texto} → parejas[] o parecidos[]    publicacion {url, tipo: 'cifras'} → texto o vistas, reacciones…
 *   traducir {texto, de, a} · moderar {texto} · entidades {texto} · grafica {tabla, titulo, forma} · diagrama {texto} · mapa {texto}
 *   oficial con banco: 'BANXICO' | 'BM' | 'CAMBIO' y serie    transcribir trae también «subtitulos» para el video
 *   humanizar {texto, documento: textos de quien firma} → texto (tipo: 'sencillo' lo explica en 5 viñetas)
 *   animacion {tabla o lista o texto, titulo, forma: 'vertical', tipo: 'lineas'} → html que se reproduce y se baja como video
 *   archivo {texto con #, -, |tabla|, titulo, tipo: 'word'|'presentacion'|'pdf'} → archivo (b64), mime, nombre
 *   comparar {documento: antes, texto: después} → cambios[]     coherencia {documentos: [{nombre, texto}]} → contradicciones[]
 *   respaldar {texto, documento: fuentes} → frases[] con cita    reactivos {documento, total, sistema: para quién} → reactivos[]
 *   revisar con rubro: 'discurso'|'novedad'|'electoral'|'claridad'|'encuesta'|'foda'|'platica'      citas {texto: tema} → citas[]
 *   columnas {lista: encabezados, temas: campos} → mapa[]        novedades {url, documento: lo de la última vez} → cambio, resumen, actual
 *   practica {archivos: [audio], segundos} → porMinuto, pausas, muletillas[]      video {archivos: [mp4], texto: guion, sinDatos: true} → fallas[]
 *   musica {texto, tipo: 'efectos', segundos} → audios[] · dof {texto} → notas[] · clima {texto o lat, lon} → meses[] · pantalla {url, forma} → imagen, fallas[]
 * Para quitar nombres y domicilios antes de mandar: var s = centralSinNombres_(texto); mandar s.texto; al volver, centralConNombres_(r.texto, s).
 * «sinDatos: true» lo pone la app solo cuando el archivo no trae datos de ciudadanos: credenciales y padrones no se mandan.
 * Antes de mandar, la app quita nombres y domicilios de personas. CURP, RFC, teléfonos y correos los tapa la Central.
 * Permisos de Google que usa: Drive y conexiones externas (las apps del CID ya los tienen).
 */
var CENTRAL_DIRECCION_ID = '1Dq02SBKN-8-62q_pusw5BPSTgsd4qK8T'; // archivo del CID con la dirección de la Central (no es secreto)
var CENTRAL_URL = '';                       // opcional: solo para cuentas que no pueden leer ese archivo
var CENTRAL_CID = '';                       // opcional: cuenta del CID, en el mismo caso

function centralPedir_(o) {
  var app = String(o.app || ''), pr = PropertiesService.getScriptProperties();
  var cuerpo = { accion: 'pedir', pedido: o.pedido || Utilities.getUuid() }, fin = Date.now() + (o.espera || (/^(investigar|validar|analizar|tablero|documento|ver|fondo|mejora|publicacion|revisar|responder|acuerdos|comentarios|parecidos|humanizar|animacion|archivo|comparar|coherencia|respaldar|reactivos|citas|columnas|novedades|practica|video|clima|pantalla)$/.test(o.oficio) ? 300 : 150)) * 1000, altas = 0;
  ['texto', 'sistema', 'json', 'temperatura', 'maximo', 'archivos', 'calidad', 'prioridad', 'datos', 'oficio', 'voz', 'tabla', 'titulo', 'url', 'segundos', 'ancho', 'alto', 'color', 'color2', 'tipo', 'forma', 'sitio', 'desde', 'fuente', 'estilo', 'indicador', 'area', 'banco', 'solo', 'serie', 'pais', 'de', 'a', 'lista', 'temas', 'documento', 'autor', 'sinDatos', 'documentos', 'rubro', 'total', 'lat', 'lon'].forEach(function (k) { if (o[k] !== undefined) cuerpo[k] = o[k]; });
  var r = { ok: false, codigo: 'sin_conexion', mensaje: 'La Central no contestó.', reintentarEn: 60 };
  while (Date.now() < fin - 3000) {
    if (!pr.getProperty('CENTRAL_PERMISO')) {
      var a = centralAlta_(app);
      if (!a.ok || a.estado !== 'activa') return { ok: false, codigo: a.estado || a.codigo || 'alta', mensaje: a.mensaje, reintentarEn: a.reintentarEn || 600 };
      altas++;
    }
    var seg = Math.max(5, Math.floor((fin - Date.now()) / 1000));
    cuerpo.permiso = pr.getProperty('CENTRAL_PERMISO'); cuerpo.espera = Math.max(10, seg - 10);
    r = centralLlamar_(cuerpo, seg);
    if (r.ok) {
      if (o.json) { try { r.datos = JSON.parse(r.texto); } catch (e) { return { ok: false, codigo: 'vacia', mensaje: 'La IA no contestó en el formato pedido.', reintentarEn: 60 }; } }
      return r;
    }
    if (r.codigo === 'permiso' && !altas) { pr.deleteProperty('CENTRAL_PERMISO'); continue; }        // se perdió el permiso: se pide otro
    var espera = r.codigo === 'en_proceso' || r.codigo === 'sin_conexion' ? 5 : r.codigo === 'ocupada' || r.codigo === 'agotado' || r.codigo === 'caidas' ? r.reintentarEn : 0;
    if (!espera || espera > 65 || Date.now() + espera * 1000 > fin - 8000) return r;
    Utilities.sleep(espera * 1000);                                                                 // mismo «pedido»: no se cobra dos veces
  }
  return r;
}

/** Da de alta la app sola. La Central reconoce la cuenta por el dueño del archivo; aquí solo va la huella del permiso. */
function centralAlta_(app) {
  var d = centralDireccion_(), permiso = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), f = null;
  if (!d.central) return { ok: false, codigo: 'apagada', mensaje: 'La Central todavía no está encendida.', reintentarEn: 3600 };
  var huella = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, permiso, Utilities.Charset.UTF_8)).replace(/=+$/, '');
  try {
    f = DriveApp.createFile('Central de IA · alta · ' + app + '.json', JSON.stringify({ app: app, huella: huella }), 'application/json');
    f.setDescription('central-ia ' + huella);
    if (d.cid && f.getOwner().getEmail().toLowerCase() !== d.cid.toLowerCase()) f.addViewer(d.cid);
    var r = centralLlamar_({ accion: 'alta', app: app, permiso: permiso, archivo: f.getId() }, 40);
    if (r.ok) PropertiesService.getScriptProperties().setProperty('CENTRAL_PERMISO', permiso);
    return r;
  } catch (e) {
    return { ok: false, codigo: 'alta', mensaje: 'No se pudo conectar la app con la Central.', reintentarEn: 600 };
  } finally { if (f) try { f.setTrashed(true); } catch (e) {} }
}

function centralDireccion_() {
  var c = CacheService.getScriptCache(), d = c.get('central:dir');
  if (d) return JSON.parse(d);
  var o = { central: CENTRAL_URL, cid: CENTRAL_CID };
  if (!o.central) try { o = JSON.parse(DriveApp.getFileById(CENTRAL_DIRECCION_ID).getBlob().getDataAsString('UTF-8')); } catch (e) {}
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(o.central || '')) return {};
  c.put('central:dir', JSON.stringify(o), 1800);
  return o;
}

function centralLlamar_(cuerpo, seg) {
  try {
    var r = UrlFetchApp.fetch(centralDireccion_().central, { method: 'post', contentType: 'application/json', payload: JSON.stringify(cuerpo), muteHttpExceptions: true, timeoutSeconds: seg });
    if (r.getResponseCode() === 200) return JSON.parse(r.getContentText());
  } catch (e) {}
  return { ok: false, codigo: 'sin_conexion', mensaje: 'La Central no contestó.', reintentarEn: 60 };
}

/* ---------- Pedidos para después ----------
 * Si no hay IA, la app guarda una referencia corta (su propio folio, nunca el texto) y el nombre de la función que sabe rehacerlo.
 * La función recibe la referencia y contesta true si ya quedó. El reloj que la app ya tiene llama a centralPendientes_().
 */
function centralDespues_(funcion, referencia, seg) {
  var l = LockService.getScriptLock(); l.waitLock(10000);
  try {
    var pr = PropertiesService.getScriptProperties(), p = JSON.parse(pr.getProperty('CENTRAL_PENDIENTES') || '[]'), ref = String(referencia).slice(0, 80);
    p = p.filter(function (x) { return x.f !== funcion || x.r !== ref; });
    p.push({ f: funcion, r: ref, t: Date.now() + (seg || 600) * 1000, n: 0 });
    pr.setProperty('CENTRAL_PENDIENTES', JSON.stringify(p.slice(-50)));
  } finally { l.releaseLock(); }
}

function centralPendientes_(funciones) {
  var pr = PropertiesService.getScriptProperties(), toca = null, l = LockService.getScriptLock();
  function lista() { return JSON.parse(pr.getProperty('CENTRAL_PENDIENTES') || '[]'); }
  if (!l.tryLock(2000)) return 0;
  try {                                                        // se aparta uno para que dos relojes no hagan el mismo
    var p = lista(); toca = p.filter(function (x) { return x.t <= Date.now(); })[0];
    if (!toca) return p.length;
    toca.t = Date.now() + 900000 * ++toca.n; pr.setProperty('CENTRAL_PENDIENTES', JSON.stringify(p));
  } finally { l.releaseLock(); }
  var bien = false; try { bien = funciones[toca.f](toca.r) === true; } catch (e) { console.error(String(e.message || e)); }
  if (bien || toca.n >= 20) {
    l.waitLock(10000);
    try { pr.setProperty('CENTRAL_PENDIENTES', JSON.stringify(lista().filter(function (x) { return x.f !== toca.f || x.r !== toca.r; }))); } finally { l.releaseLock(); }
  }
  return lista().length;
}

/**
 * Quita nombres y domicilios aquí mismo, en la cuenta de la app: no llama a nadie. Reconoce nombres mexicanos comunes, «C. Fulano de Tal» y calles.
 * Ayuda, pero no garantiza: un nombre raro puede pasar. Para padrones y expedientes la regla sigue siendo no mandar.
 * propios: lista de nombres que la app ya conoce (los de su hoja), y esos se quitan siempre. dejar: nombres públicos que sí deben ir.
 */
var CENTRAL_PILA_ = 'jose|juan|maria|guadalupe|francisco|antonio|jesus|miguel|pedro|alejandro|manuel|margarita|rosa|javier|carlos|luis|fernando|ricardo|roberto|jorge|eduardo|raul|sergio|rafael|daniel|david|arturo|alberto|enrique|martin|marco|marcos|oscar|victor|hector|gerardo|mario|ramon|ruben|armando|gabriel|adrian|alfredo|felipe|gustavo|salvador|angel|andres|pablo|cesar|hugo|ivan|omar|edgar|diego|alfonso|agustin|ernesto|gilberto|guillermo|ignacio|ismael|israel|jaime|joaquin|julio|leonardo|leticia|lorena|lucia|luz|martha|marta|monica|norma|patricia|petra|raquel|rebeca|rocio|sandra|silvia|sofia|sonia|susana|teresa|veronica|veronika|virginia|yolanda|adriana|alejandra|alicia|ana|andrea|angelica|araceli|aurora|beatriz|blanca|brenda|carmen|carolina|catalina|cecilia|claudia|concepcion|consuelo|cristina|daniela|diana|dolores|edith|elena|elizabeth|elsa|elvira|erika|esperanza|estela|esther|eva|fernanda|gabriela|gloria|graciela|irma|isabel|jessica|josefina|juana|julia|karina|karla|laura|lidia|liliana|lourdes|magdalena|mariana|maribel|maricela|marisol|mercedes|miriam|nancy|nora|ofelia|olga|paola|pilar|reyna|rosario|socorro|valeria|vanessa|ximena|yesenia|abel|abraham|alan|aldo|benito|benjamin|bernardo|cristian|christian|cristobal|domingo|efrain|emilio|emmanuel|erick|esteban|eugenio|fabian|federico|felix|fidel|genaro|gonzalo|gregorio|heriberto|horacio|humberto|isaac|isidro|jacobo|joel|jonathan|josue|kevin|leonel|lorenzo|lucio|mateo|mauricio|moises|nicolas|octavio|orlando|osvaldo|oswaldo|porfirio|ramiro|rene|rigoberto|rodolfo|rodrigo|rogelio|roman|samuel|santiago|santos|saul|sebastian|simon|tomas|ulises|valentin|vicente';
var CENTRAL_APELLIDOS_ = 'hernandez|garcia|martinez|lopez|gonzalez|rodriguez|perez|sanchez|ramirez|cruz|flores|gomez|morales|vazquez|vasquez|reyes|jimenez|torres|diaz|gutierrez|ruiz|mendoza|aguilar|ortiz|moreno|castillo|romero|alvarez|mendez|chavez|rivera|juarez|ramos|dominguez|herrera|medina|castro|vargas|guzman|velazquez|munoz|rojas|salazar|contreras|luna|bautista|ortega|garza|cortes|soto|guerrero|estrada|rios|alvarado|delgado|carrillo|cervantes|leon|pena|vega|sandoval|campos|santiago|nava|fuentes|nunez|solis|silva|pineda|rosas|cabrera|lara|meza|mejia|maldonado|valdez|valencia|navarro|acosta|padilla|espinoza|espinosa|miranda|molina|robles|ibarra|fernandez|cuevas|trejo|cardenas|avila|serrano|marquez|corona|ayala|tlatelpa|tecuapetla|xicotencatl|cuautle|toxqui|tepale|coyotl|tecpanecatl|popoca|tototzintle|zempoaltecatl|cuatlaxahue|tlapale|teutle|xochitl|cuahuey|tochimani|tlacuilo|quechol|chiquito|sarmiento|barrios|zamora|tellez|galicia|huerta|osorio|palacios|pacheco|rangel|salas|santos|tapia|toledo|trujillo|uribe|varela|villegas|villanueva|zarate|zavala|zepeda';
function centralSinNombres_(texto, propios, dejar) {
  var t = String(texto || ''), L = [], pl = {}, ap = {}, si = {}; CENTRAL_PILA_.split('|').forEach(function (x) { pl[x] = 1; }); CENTRAL_APELLIDOS_.split('|').forEach(function (x) { ap[x] = 1; });
  function ll(x) { return String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } (dejar || []).forEach(function (x) { si[ll(x)] = 1; });
  function pon(x, que) { var i = L.indexOf(x); if (i < 0) { L.push(x); i = L.length - 1; } return '[' + que + '_' + (i + 1) + ']'; }
  (propios || []).filter(function (x) { return String(x).trim().length > 3 && !si[ll(x)]; }).sort(function (a, b) { return b.length - a.length; }).forEach(function (x) { t = t.replace(new RegExp(String(x).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi'), function (y) { return pon(y, 'PERSONA'); }); });
  t = t.replace(/\b(?:calle|av\.?|avenida|priv\.?|privada|cerrada|andador|prolongaci[oó]n|boulevard|blvd\.?|carretera|camino|domicilio(?: en)?:?)\s+[^,;\n.]{2,60}?\s*(?:#|n[uú]m(?:ero|\.)?|no\.)?\s*\d+(?:\s*-?\s*[A-Z]\b)?(?:\s*,?\s*(?:int(?:erior|\.)?)\s*\w+)?/gi, function (y) { return pon(y, 'DOMICILIO'); });
  var W = '[A-ZÁÉÍÓÚÑ](?:[a-záéíóúñü]+|[A-ZÁÉÍÓÚÑ]+)';
  t = t.replace(new RegExp('(?:\\b(?:C|Sr|Sra|Srta|Lic|Ing|Dr|Dra|Mtro|Mtra|Profr?|Profra)\\.\\s*|\\b(?:ciudadan[oa]|señora?|señorita|vecin[oa]|doña?)\\s+)?' + W + '(?:\\s+(?:(?:de|del|la|las|los|y)\\s+)*' + W + ')*', 'g'), function (y) {
    if (si[ll(y)]) return y; var p = ll(y).split(/\s+/), con = /^(?:(?:C|Sr|Sra|Srta|Lic|Ing|Dr|Dra|Mtro|Mtra|Profr?|Profra)\.|(?:ciudadan|señor|vecin|doñ|don ))/i.test(y), a = p.filter(function (x) { return pl[x]; }).length, b = p.filter(function (x) { return ap[x]; }).length;
    if (Object.keys(si).some(function (x) { return ll(y).indexOf(x) >= 0; })) return y;
    return (con && p.length > 1) || (a && b) || b > 1 || a > 1 ? pon(y, 'PERSONA') : y;
  });
  return { texto: t, quitados: L.length, lista: L };
}
/** Regresa los nombres a su lugar. La lista nunca sale de la app. */
function centralConNombres_(texto, s) { return String(texto || '').replace(/\[(?:PERSONA|DOMICILIO)_(\d+)\]/g, function (y, n) { return s.lista[n - 1] === undefined ? y : s.lista[n - 1]; }); }
