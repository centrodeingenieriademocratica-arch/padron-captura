/* Padrón Único Municipal · importar el padrón de un área (Excel .xlsx o CSV).
   Para administración y responsables de área, en la computadora o el celular, con señal.
   1) Lee el archivo en el propio aparato (no se sube a ningún otro lado). 2) Propone qué columna es cada dato.
   3) Revisa fila por fila. 4) Envía al servidor del ayuntamiento con las mismas reglas que la captura:
   mismo CURP = misma persona (no se duplica, se anota el área); sin CURP, mismo nombre y nacimiento = «Revisar»;
   nunca se une por nombre. Cada fila lleva un id fijo sacado del archivo: si se vuelve a importar el mismo
   archivo (o se corta la señal a la mitad), no se duplica nada. */
'use strict';
const IMP = { nombre: '', hojas: [], hoja: 0, filas: [], tit: 0, mapa: {}, firma: '', listas: [], resultado: null };

/* Datos del padrón que se pueden tomar del archivo. Lo que no se elige no se guarda (mínimo de datos). */
const IMP_CAMPOS = [
  ['curp', 'CURP', /curp/],
  ['completo', 'Nombre completo', /nombre completo|nombre y apellido|beneficiari|^nombre del (beneficiario|solicitante)|^solicitante$/],
  ['nombres', 'Nombre(s)', /^nombre ?\(?s?\)?$|^nombres?$/],
  ['paterno', 'Apellido paterno', /paterno|primer apellido|apellido 1|^apellidos?$/],
  ['materno', 'Apellido materno', /materno|segundo apellido|apellido 2/],
  ['nacimiento', 'Fecha de nacimiento', /nacimiento|fecha nac|f ?nac|fec nac/],
  ['sexo', 'Sexo', /^sexo|genero/],
  ['telefono', 'Teléfono', /telefono|^tel\b|celular|^cel\b|whatsapp/],
  ['localidad', 'Localidad o comunidad', /localidad|comunidad|junta auxiliar|^poblacion$|inspectoria/],
  ['colonia', 'Colonia o barrio', /colonia|barrio|fraccionamiento/],
  ['direccion', 'Dirección (calle y número)', /direccion|domicilio|calle/],
  ['cp', 'Código postal', /^c ?p$|codigo postal/],
  ['grupos', 'Grupo (adulto mayor, discapacidad…)', /grupo|vulnerab|condicion/],
  ['programa', 'Programa o apoyo (nombre)', /^programa|^apoyo$|nombre del apoyo|tipo de apoyo/],
  ['fecha', 'Fecha de entrega', /fecha (de )?entrega|fecha (del )?apoyo|^fecha$|fecha de recepcion/],
  ['cantidad', 'Cantidad entregada', /^cantidad|piezas|^no\.? de apoyos/],
  ['monto', 'Monto en pesos', /monto|importe|pesos|^\$/]
];
const impNorm = x => String(x == null ? '' : x).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[._:#]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- Lectura del archivo ---------- */
async function impArchivo(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  $('imp-2').hidden = true; $('imp-r').innerHTML = '';
  if (f.size > 15e6) return msg('El archivo es muy grande (más de 15 MB). Divídalo en partes.', 'e');
  const buf = new Uint8Array(await f.arrayBuffer());
  IMP.nombre = f.name; IMP.firma = impFirma(buf);
  try {
    if (buf[0] === 0x50 && buf[1] === 0x4b) IMP.hojas = await impXlsx(buf);
    else if (/\.xls$/i.test(f.name) || (buf[0] === 0xd0 && buf[1] === 0xcf)) return msg('Ese es el formato viejo de Excel (.xls). Ábralo en Excel y use «Guardar como» → .xlsx o CSV.', 'e');
    else IMP.hojas = [{ nombre: f.name, filas: impCsv(impTexto(buf)) }];
  } catch (e) { return msg('No se pudo leer el archivo. Guárdelo como .xlsx o CSV e intente de nuevo.', 'e'); }
  IMP.hojas = IMP.hojas.filter(h => h.filas.length);
  if (!IMP.hojas.length) return msg('El archivo está vacío.', 'e');
  $('imp-h').innerHTML = IMP.hojas.map((h, i) => '<option value="' + i + '">' + esc(h.nombre) + ' (' + h.filas.length + ' filas)</option>').join('');
  $('imp-hb').hidden = IMP.hojas.length < 2;
  impHoja(0);
}
/* Huella del archivo (para que cada fila tenga siempre el mismo id). */
function impFirma(b) {
  let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619) >>> 0; }
  return (h.toString(36) + (b.length % 1296).toString(36)).toUpperCase().slice(0, 9);
}
/* CSV de Excel en México: a veces UTF-8, a veces Windows-1252; separador coma, punto y coma o tabulador. */
function impTexto(b) {
  let t = new TextDecoder('utf-8').decode(b);
  if (t.indexOf('�') >= 0) { try { t = new TextDecoder('windows-1252').decode(b); } catch (e) {} }
  return t.replace(/^﻿/, '');
}
function impCsv(t) {
  const l1 = t.split(/\r?\n/).find(x => x.trim()) || '';
  const sep = [',', ';', '\t'].map(s => [s, l1.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = []; let fila = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { fila.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; fila.push(c); filas.push(fila); fila = []; c = ''; }
    else c += ch;
  }
  if (c || fila.length) { fila.push(c); filas.push(fila); }
  return filas.filter(f => f.some(x => String(x).trim()));
}
/* .xlsx = un zip con XML adentro. Se abre con lo que ya trae el navegador (sin bibliotecas de fuera). */
async function impXlsx(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), arch = {};
  let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const met = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), ln = dv.getUint16(p + 28, true),
      lx = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), loc = dv.getUint32(p + 42, true);
    const nom = new TextDecoder().decode(b.subarray(p + 46, p + 46 + ln));
    arch[nom] = { met, tam, loc };
    p += 46 + ln + lx + lc;
  }
  const lee = async nom => {
    const a = arch[nom]; if (!a) return '';
    const ini = a.loc + 30 + dv.getUint16(a.loc + 26, true) + dv.getUint16(a.loc + 28, true), datos = b.subarray(ini, ini + a.tam);
    if (a.met === 0) return new TextDecoder().decode(datos);
    if (typeof DecompressionStream === 'undefined') throw new Error('navegador');
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new TextDecoder().decode(await new Response(s).arrayBuffer());
  };
  const xml = t => new DOMParser().parseFromString(t || '<x/>', 'application/xml'), tags = (d, t) => Array.from(d.getElementsByTagNameNS('*', t));
  const compartidos = tags(xml(await lee('xl/sharedStrings.xml')), 'si').map(si => tags(si, 't').map(t => t.textContent).join(''));
  const libro = xml(await lee('xl/workbook.xml')), rels = {};
  tags(xml(await lee('xl/_rels/workbook.xml.rels')), 'Relationship').forEach(r => rels[r.getAttribute('Id')] = r.getAttribute('Target'));
  const hojas = [];
  for (const h of tags(libro, 'sheet')) {
    const rid = h.getAttribute('r:id') || h.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let ruta = rels[rid] || ''; ruta = ruta.replace(/^\/?xl\//, '').replace(/^\//, ''); ruta = 'xl/' + ruta;
    const d = xml(await lee(ruta)), filas = [];
    tags(d, 'row').forEach(r => {
      const fila = [];
      tags(r, 'c').forEach((c, i) => {
        const ref = c.getAttribute('r') || '', letras = (ref.match(/^[A-Z]+/) || [''])[0];
        const col = letras ? letras.split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1 : i;
        const t = c.getAttribute('t'), v = (tags(c, 'v')[0] || {}).textContent;
        fila[col] = t === 's' ? (compartidos[+v] || '') : t === 'inlineStr' ? tags(c, 't').map(x => x.textContent).join('') : t === 'b' ? (v === '1' ? 'SI' : 'NO') : (v == null ? '' : v);
      });
      for (let i = 0; i < fila.length; i++) if (fila[i] === undefined) fila[i] = '';
      if (fila.some(x => String(x).trim())) filas.push(fila);
    });
    hojas.push({ nombre: h.getAttribute('name') || 'Hoja', filas });
  }
  return hojas;
}

/* ---------- Columnas ---------- */
function impHoja(i) {
  IMP.hoja = +i; IMP.filas = IMP.hojas[IMP.hoja].filas;
  /* La fila de títulos: entre las primeras 10, la que tiene más celdas con texto (los padrones suelen traer un título arriba). */
  let mejor = 0, pts = -1;
  IMP.filas.slice(0, 10).forEach((f, k) => { const s = f.filter(x => /[a-zA-ZÁÉÍÓÚÑáéíóúñ]/.test(String(x)) && String(x).length < 60).length; if (s > pts) { pts = s; mejor = k; } });
  $('imp-t').value = mejor + 1;
  impTitulos();
}
function impTitulos() {
  IMP.tit = Math.max(0, Math.min(IMP.filas.length - 1, (+$('imp-t').value || 1) - 1));
  const tit = IMP.filas[IMP.tit].map((x, i) => String(x).trim() || ('Columna ' + (i + 1))), usado = {};
  const conAp = tit.some(t => /paterno|materno|^apellidos?$|primer apellido|segundo apellido/.test(impNorm(t)));
  IMP.mapa = {};
  IMP_CAMPOS.forEach(([k, , re]) => {
    if (k === 'completo' && conAp) return;
    if (k === 'nombres' && !conAp) return;
    const j = tit.findIndex((t, i) => !usado[i] && re.test(impNorm(t)));
    if (j >= 0) { IMP.mapa[k] = j; usado[j] = 1; }
  });
  if (!conAp && IMP.mapa.completo === undefined) { const j = tit.findIndex((t, i) => !usado[i] && /^nombre/.test(impNorm(t))); if (j >= 0) IMP.mapa.completo = j; }
  const op = '<option value="">— no viene —</option>' + tit.map((t, i) => '<option value="' + i + '">' + esc(t) + '</option>').join('');
  $('imp-m').innerHTML = IMP_CAMPOS.map(([k, et]) => '<div class="r" style="align-items:center"><label for="im-' + k + '" style="margin:6px 0">' + esc(et) + '</label><select id="im-' + k + '" style="min-height:40px" onchange="impRevisa()">' + op + '</select></div>').join('');
  IMP_CAMPOS.forEach(([k]) => { $('im-' + k).value = IMP.mapa[k] === undefined ? '' : String(IMP.mapa[k]); });
  const C = (S && S.catalogos) || {}, mias = S.usuario.rol === 'admin' ? (C.area || []) : S.usuario.areas;
  $('imp-a').innerHTML = opc(mias);
  impProgramas();
  $('imp-2').hidden = false;
  impRevisa();
}
function impProgramas() {
  const a = $('imp-a').value;
  $('imp-p').innerHTML = '<option value="">Solo el padrón (sin entregas)</option>' + programasMios().filter(p => p.area === a).map(p => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + '</option>').join('');
}

/* ---------- Revisión de cada fila ---------- */
function impFecha(v) {
  const s = String(v == null ? '' : v).trim(); if (!s) return '';
  if (/^\d{4,5}(\.\d+)?$/.test(s) && +s > 1 && +s < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return d.toISOString().slice(0, 10); }
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { let y = m[3]; if (y.length === 2) y = (+y > +hoy().slice(2, 4) ? '19' : '20') + y; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  return 'X';
}
const impValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f) && !isNaN(new Date(f + 'T12:00:00Z')) && new Date(f + 'T12:00:00Z').toISOString().slice(0, 10) === f;
function impFilas() {
  IMP_CAMPOS.forEach(([k]) => { const v = $('im-' + k).value; if (v === '') delete IMP.mapa[k]; else IMP.mapa[k] = +v; });
  const M = IMP.mapa, cel = (f, k) => M[k] === undefined ? '' : String(f[M[k]] == null ? '' : f[M[k]]).trim();
  const datos = IMP.filas.slice(IMP.tit + 1), C = S.catalogos || {}, grupos = (C.grupo || []);
  /* Sexo: si la columna trae F, la M es «masculino»; si no, la M es «mujer» (como en la CURP). */
  const conF = M.sexo !== undefined && datos.some(f => /^f/i.test(cel(f, 'sexo')));
  const progs = programasMios(), fijo = $('imp-p').value, area = $('imp-a').value;
  return datos.map((f, k) => {
    const fila = IMP.tit + k + 2, avisos = [];
    let nombre = cel(f, 'completo') || [cel(f, 'nombres'), cel(f, 'paterno'), cel(f, 'materno')].filter(Boolean).join(' ');
    nombre = nombre.replace(/\s+/g, ' ').trim();
    let curp = cel(f, 'curp').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (curp && !CURP_RE.test(curp)) { avisos.push('CURP con error (' + curp + '): se guarda sin CURP'); curp = ''; }
    let nac = impFecha(cel(f, 'nacimiento'));
    if (nac === 'X' || (nac && (!impValida(nac) || nac > hoy()))) { if (nac) avisos.push('fecha de nacimiento no válida'); nac = ''; }
    const sx = impNorm(cel(f, 'sexo'));
    let sexo = /^(mujer|femenino|f)$/.test(sx) || (!conF && sx === 'm') ? 'Mujer' : /^(hombre|masculino|h)$/.test(sx) || (conF && sx === 'm') ? 'Hombre' : '';
    if (curp) { if (!nac) nac = (/\d/.test(curp[16]) ? '19' : '20') + curp.slice(4, 6) + '-' + curp.slice(6, 8) + '-' + curp.slice(8, 10); if (!sexo) sexo = curp[10] === 'H' ? 'Hombre' : 'Mujer'; }
    const gtxt = cel(f, 'grupos').split(/[,;/|]/).map(x => x.trim()).filter(Boolean);
    const gs = [], otros = [];
    gtxt.forEach(g => { const c = grupos.find(x => impNorm(x) === impNorm(g)); if (c) gs.push(c); else otros.push(g); });
    const tel = cel(f, 'telefono').replace(/\D/g, '').slice(-10), cp = cel(f, 'cp').replace(/\D/g, '');
    const ben = { id: 'IM' + IMP.firma + '-' + fila, tipo: 'persona', curp, nombre, nacimiento: nac, sexo, telefono: tel.length === 10 ? tel : '',
      localidad: cel(f, 'localidad'), colonia: cel(f, 'colonia'), direccion: cel(f, 'direccion'), cp: /^\d{5}$/.test(cp) ? cp : '',
      grupos: gs.concat(otros.length ? ['Otro (especificar)'] : []), grupo_otro: otros.join(', ').slice(0, 80), area,
      fuente: 'Importado: ' + IMP.nombre + (IMP.hojas.length > 1 ? ' / ' + IMP.hojas[IMP.hoja].nombre : '') + ' · fila ' + fila };
    /* Entrega: con programa fijo para todo el archivo, o el nombre del programa en una columna. */
    let ent = null, pid = fijo;
    const pn = cel(f, 'programa');
    if (pn) { const p = progs.find(x => impNorm(x.nombre) === impNorm(pn)); if (p) pid = p.id; else if (!fijo) avisos.push('programa «' + pn + '» no existe en la app: solo se guarda en el padrón'); }
    if (pid) {
      let fe = impFecha(cel(f, 'fecha'));
      if (fe === 'X' || (fe && !impValida(fe)) || fe > hoy()) { avisos.push('fecha de entrega no válida: se usa la de hoy'); fe = ''; }
      const cant = cel(f, 'cantidad').replace(/[^\d.]/g, ''), monto = cel(f, 'monto').replace(/[^\d.]/g, '');
      ent = { id: 'IE' + IMP.firma + '-' + fila, beneficiario_id: ben.id, programa_id: pid, fecha: fe || hoy(), cantidad: cant && +cant > 0 ? +cant : 1,
        monto: monto !== '' && isFinite(+monto) ? +monto : '', recibio: 'beneficiario', fuente: ben.fuente };
    }
    return { fila, ben, ent, avisos, omitir: !nombre };
  });
}
function impRevisa() {
  if (!IMP.filas.length) return;
  const L = impFilas(), ok = L.filter(x => !x.omitir);
  IMP.listas = L;
  const con = ok.filter(x => x.ben.curp).length, ent = ok.filter(x => x.ent).length, av = ok.filter(x => x.avisos.length).length;
  $('imp-v').innerHTML = '<p><b>' + ok.length + '</b> personas para importar · ' + con + ' con CURP · ' + (ok.length - con) + ' sin CURP' +
    (ent ? ' · ' + ent + ' entregas' : '') + '</p>' +
    (L.length - ok.length ? '<p class="st wn">' + (L.length - ok.length) + ' filas sin nombre se omiten.</p>' : '') +
    (av ? '<p class="st wn">' + av + ' filas con aviso (se importan igual; ver abajo).</p>' : '') +
    (ok.length - con ? '<p class="st">Sin CURP nunca se une por nombre: si ya hay alguien con el mismo nombre y fecha de nacimiento, se guarda en «Revisar».</p>' : '') +
    '<div class="gl">' + ok.slice(0, 5).map(x => '<div class="it"><b>' + esc(x.ben.nombre) + '</b><div class="st">' + esc([x.ben.curp || 'sin CURP', x.ben.nacimiento, x.ben.sexo, x.ben.localidad].filter(Boolean).join(' · ')) + '</div></div>').join('') + '</div>' +
    (av ? '<details><summary class="st">Ver avisos</summary>' + ok.filter(x => x.avisos.length).slice(0, 200).map(x => '<div class="st">Fila ' + x.fila + ': ' + esc(x.avisos.join('; ')) + '</div>').join('') + '</details>' : '');
  $('imp-go').textContent = 'Importar ' + ok.length + ' personas' + (ent ? ' y ' + ent + ' entregas' : '');
  $('imp-go').disabled = !ok.length;
}

/* ---------- Envío (en partes; si se corta, se vuelve a tocar Importar y sigue sin duplicar) ---------- */
async function impEnviar() {
  if (soloMirar()) return;
  if (!navigator.onLine && !DEMO) return msg('Importar necesita señal.', 'e');
  const L = IMP.listas.filter(x => !x.omitir); if (!L.length) return;
  if (!confirm('Se van a importar ' + L.length + ' personas del área ' + $('imp-a').value + '. ¿Seguir?')) return;
  const R = { nuevas: 0, ya: 0, revisar: 0, entregas: 0, repetidas: 0, errores: 0, filas: [] };
  const btn = $('imp-go'); btn.disabled = true;
  try {
    for (let i = 0; i < L.length; i += 40) {
      const parte = L.slice(i, i + 40), ops = [];
      parte.forEach(x => { ops.push({ op_id: 'OP-' + x.ben.id + 'B', tipo: 'beneficiario', datos: x.ben }); if (x.ent) ops.push({ op_id: 'OP-' + x.ent.id + 'E', tipo: 'entrega', datos: x.ent }); });
      $('imp-r').innerHTML = '<p>Enviando ' + Math.min(i + 40, L.length) + ' de ' + L.length + '…</p>';
      let x = null;
      for (let intento = 0; intento < 4 && !(x && x.ok); intento++) {
        try { x = await post({ a: 'sync', ops }); } catch (e) { x = null; }
        if (!(x && x.ok)) await new Promise(r => setTimeout(r, 3000 * (intento + 1)));
      }
      if (!(x && x.ok)) throw new Error(x && x.error === 'enlace' ? 'enlace' : 'red');
      parte.forEach(f => {
        const rb = x.resultados.find(r => r.op_id === 'OP-' + f.ben.id + 'B') || {}, re = f.ent ? x.resultados.find(r => r.op_id === 'OP-' + f.ent.id + 'E') || {} : null;
        let res;
        if (!rb.ok) { R.errores++; res = 'No se guardó: ' + (ERR[rb.error] || rb.error || 'error') + (rb.campo ? ' (' + rb.campo + ')' : ''); }
        else if (rb.aviso === 'ya_registrado') { R.ya++; res = 'Ya estaba en el padrón (mismo CURP): se anotó el área'; }
        else if (rb.estado === 'Revisar') { R.revisar++; res = 'Nueva, en «Revisar»: mismo nombre y nacimiento que otra persona sin CURP'; }
        else { R.nuevas++; res = 'Nueva (' + (rb.estado || 'guardada') + ')'; }
        if (re) {
          if (re.ok) { R.entregas++; if ((re.alertas || []).indexOf('repetida_en_periodo') >= 0) { R.repetidas++; res += ' · entrega repetida en el periodo (Revisar)'; } else res += ' · entrega registrada'; }
          else { R.errores++; res += ' · entrega no guardada: ' + (ERR[re.error] || re.error) + (re.campo ? ' (' + re.campo + ')' : ''); }
        }
        R.filas.push([f.fila, f.ben.nombre, f.ben.curp, rb.id || '', res, f.avisos.join('; ')]);
      });
    }
  } catch (e) {
    $('imp-r').innerHTML = '<p class="er">Se cortó en ' + R.filas.length + ' de ' + L.length + (e.message === 'enlace' ? ': su enlace ya no es válido.' : ': sin conexión. Toque «Importar» otra vez: lo ya enviado no se duplica.') + '</p>';
    btn.disabled = false; IMP.resultado = R; return;
  }
  btn.disabled = false; IMP.resultado = R;
  $('imp-r').innerHTML = '<div class="c" style="border-color:var(--ve)"><h2>Listo: ' + esc(IMP.nombre) + '</h2>' +
    '<div class="it ok">' + R.nuevas + ' personas nuevas</div>' +
    '<div class="it">' + R.ya + ' ya estaban en el padrón (mismo CURP): no se duplicaron, se anotó que también son de ' + esc($('imp-a').value) + '</div>' +
    '<div class="it wn">' + R.revisar + ' en «Revisar» (sin CURP y mismo nombre y nacimiento que alguien más)</div>' +
    (R.entregas ? '<div class="it">' + R.entregas + ' entregas registradas' + (R.repetidas ? ', ' + R.repetidas + ' repetidas en el mismo periodo (en «Revisar»)' : '') + '</div>' : '') +
    (R.errores ? '<div class="it er">' + R.errores + ' con error (ver reporte)</div>' : '') +
    '<button class="s" onclick="impReporte()">⬇️ Descargar reporte fila por fila (CSV)</button></div>';
}
function impReporte() {
  const R = IMP.resultado; if (!R) return;
  const q = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }; /* que Excel no lo tome como fórmula */
  const t = [['fila', 'nombre', 'curp', 'id_en_padron', 'resultado', 'avisos']].concat(R.filas).map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv;charset=utf-8' }));
  a.download = 'reporte-importacion-' + IMP.nombre.replace(/\.[^.]+$/, '') + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
}

/* Formato vacío para que cada área llene su padrón ya ordenado: los títulos los reconoce la app sola al importar. */
function impFormato() {
  const t = ['CURP', 'Nombre completo', 'Fecha de nacimiento', 'Sexo', 'Teléfono', 'Localidad', 'Colonia', 'Dirección', 'Código postal',
    'Grupo', 'Programa', 'Fecha de entrega', 'Cantidad', 'Monto'];
  const csv = '\ufeff' + [t].map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n') + '\r\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'Formato padrón de área.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
