/* Simulacro: un ayuntamiento junta los padrones de sus áreas en uno solo.
   - Atención Ciudadana ya capturó a una persona con la app del celular.
   - DIF entrega su padrón en Excel (.xlsx, con título arriba, nombre en 3 columnas, fechas de Excel y el apoyo por fila).
   - Bienestar entrega un CSV guardado desde Excel en Windows (acentos en Windows-1252, separado por punto y coma).
   Todos los datos son inventados. Correr: node plataforma/pruebas/importar.e2e.js */
const assert = require('assert');
const { chromium } = require('playwright');
const { arrancar } = require('./servidor-local');
const { xlsx, serie } = require('./xlsx-prueba');

const CURP_ANA = 'GOMA800101MPLMRN09', CURP_JUAN = 'PELJ750315HPLRPN02', CURP_JOSE = 'NUPJ900220HPLXXS08';
const id = p => p + '-' + Math.random().toString(36).slice(2, 10).toUpperCase();
const op = (tipo, datos) => ({ op_id: id('OP'), tipo, datos });

(async () => {
  const { srv, S, base, admin } = await arrancar(8093);
  const hoja = n => S.hojas[n].datos, filas = n => hoja(n).length - 1, col = (n, c) => hoja(n)[0].indexOf(c);
  const reg = (n, campo, v) => hoja(n).slice(1).filter(r => String(r[col(n, campo)]) === v);
  const sync = ops => { const r = S.post({ token: admin, a: 'sync', ops }); assert.ok(r.ok); r.resultados.forEach(x => assert.ok(x.ok, JSON.stringify(x))); };
  /* Lo que ya existe en el ayuntamiento: dos programas, un lote y una persona capturada en el celular. */
  sync([
    op('programa', { id: 'P-DESPENSA', nombre: 'Despensa bimestral', area: 'DIF', unidad: 'paquetes', monto_unitario: 350, periodicidad: 'bimestral', evidencia: ['foto', 'firma'] }),
    op('programa', { id: 'P-PENSION', nombre: 'Pensión adulto mayor', area: 'Desarrollo Social o Bienestar', unidad: 'pesos', monto_unitario: 1000, periodicidad: 'bimestral', evidencia: ['firma'] }),
    op('lote', { id: 'L-DESP0001', programa_id: 'P-DESPENSA', cantidad: 50, descripcion: 'Compra diciembre' }),
    op('beneficiario', { id: 'T-CAPT0001', tipo: 'persona', curp: CURP_ANA, nombre: 'Ana Gómez Martínez', nacimiento: '1980-01-01', sexo: 'Mujer', area: 'Atención Ciudadana', localidad: 'Centro' })
  ]);

  const dif = xlsx([
    { nombre: 'Padrón DIF', filas: [
      ['PADRÓN DE BENEFICIARIOS DIF 2025 (DATOS INVENTADOS)'],
      ['No.', 'Nombre(s)', 'Apellido Paterno', 'Apellido Materno', 'CURP', 'Fecha de Nacimiento', 'Sexo', 'Localidad', 'Teléfono', 'Apoyo', 'Fecha de entrega'],
      [1, 'Ana', 'Gómez', 'Martínez', CURP_ANA, serie('1980-01-01'), 'M', 'Centro', '222 100 0001', 'Despensa bimestral', serie('2025-11-10')],
      [2, 'Juan', 'Pérez', 'López', CURP_JUAN, serie('1975-03-15'), 'H', 'San Juan', '2221000002', 'Despensa bimestral', serie('2025-11-10')],
      [3, 'María', 'Luna', 'Ríos', '', serie('1960-05-05'), 'M', 'Centro', '', '', ''],
      [4, 'Pedro', 'Sánchez', 'Ruiz', 'PESR12345', '', 'H', 'Centro', '', '', ''],
      ['5', '', '', '', '', '', '', '', '', '', '']
    ] },
    { nombre: 'Notas', filas: [['Este archivo es de prueba']] }
  ]);
  const bien = Buffer.from([
    'NOMBRE COMPLETO;CURP;F. NAC.;SEXO;COMUNIDAD;DOMICILIO',
    'JUAN PEREZ LOPEZ;' + CURP_JUAN + ';15/03/1975;M;San Juan;Calle 5 de Mayo 10',
    'MARÍA LUNA RÍOS;;05/05/1960;F;Centro;',
    'José Ñuñez Peña;' + CURP_JOSE + ';;M;Centro;"Av. Reforma 3; int. 2"'
  ].join('\r\n'), 'latin1');

  const nav = await chromium.launch();
  const ctx = await nav.newContext({ acceptDownloads: true });
  const pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
  const errores = []; pg.on('pageerror', e => errores.push(e.message)); pg.on('dialog', d => d.accept());
  let n = 0, fallas = 0;
  const paso = async (nombre, f) => { n++; try { await f(); console.log('ok   ' + nombre); } catch (e) { fallas++; console.log('FALLA ' + nombre + '\n      ' + e.message.split('\n')[0]); } };
  const listo = () => pg.waitForSelector('#imp-r h2', { timeout: 20000 });

  await paso('el administrador ve «Importar padrón» y la pantalla abre', async () => {
    await pg.goto(base + '/?u=' + admin);
    await pg.waitForFunction(() => document.getElementById('hola').textContent.startsWith('Hola'));
    await pg.click('#b-imp');
    assert.ok(await pg.isVisible('#imp-f'));
  });

  await paso('Excel del DIF: encuentra la fila de títulos y propone las columnas', async () => {
    await pg.setInputFiles('#imp-f', { name: 'Padron DIF 2025.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: dif });
    await pg.waitForSelector('#imp-2:not([hidden])');
    assert.ok(await pg.isVisible('#imp-hb'), 'tiene dos hojas: deja elegir');
    assert.strictEqual(await pg.inputValue('#imp-t'), '2');
    const m = await pg.evaluate(() => Object.fromEntries(['curp', 'nombres', 'paterno', 'materno', 'nacimiento', 'sexo', 'localidad', 'telefono', 'programa', 'fecha'].map(k => [k, document.getElementById('im-' + k).value])));
    assert.deepStrictEqual(m, { curp: '4', nombres: '1', paterno: '2', materno: '3', nacimiento: '5', sexo: '6', localidad: '7', telefono: '8', programa: '9', fecha: '10' });
    await pg.selectOption('#imp-a', 'DIF');
    assert.match(await pg.textContent('#imp-v'), /4 personas para importar · 2 con CURP · 2 sin CURP · 2 entregas/);
    assert.match(await pg.textContent('#imp-v'), /1 filas sin nombre se omiten/);
    assert.match(await pg.innerHTML('#imp-v'), /Fila 6: CURP con error/);
  });

  let benAntes = 0;
  await paso('importa el DIF: no duplica a quien ya se capturó en el celular y anota el área', async () => {
    benAntes = filas('Beneficiarios');
    await pg.click('#imp-go'); await listo();
    const r = await pg.textContent('#imp-r');
    assert.match(r, /3 personas nuevas/); assert.match(r, /1 ya estaban/); assert.match(r, /2 entregas registradas/);
    assert.strictEqual(filas('Beneficiarios'), benAntes + 3);
    const ana = reg('Beneficiarios', 'curp', CURP_ANA); assert.strictEqual(ana.length, 1);
    assert.strictEqual(ana[0][col('Beneficiarios', 'areas')], 'Atención Ciudadana; DIF');
    assert.strictEqual(ana[0][col('Beneficiarios', 'fuente')], 'Captura en app');
    const juan = reg('Beneficiarios', 'curp', CURP_JUAN)[0];
    assert.strictEqual(juan[col('Beneficiarios', 'nombre')], 'Juan Pérez López');
    assert.strictEqual(juan[col('Beneficiarios', 'telefono')], '2221000002');
    assert.strictEqual(juan[col('Beneficiarios', 'nacimiento')], '1975-03-15');
    assert.strictEqual(juan[col('Beneficiarios', 'estado')], 'Completo');
    assert.match(juan[col('Beneficiarios', 'fuente')], /^Importado: Padron DIF 2025\.xlsx \/ Padrón DIF · fila 4$/);
    const pedro = reg('Beneficiarios', 'nombre', 'Pedro Sánchez Ruiz')[0];
    assert.strictEqual(pedro[col('Beneficiarios', 'curp')], ''); assert.strictEqual(pedro[col('Beneficiarios', 'estado')], 'Provisional');
  });

  await paso('las entregas importadas llevan fecha del Excel, no gastan el lote de hoy ni piden foto', async () => {
    const e = hoja('Entregas').slice(1);
    assert.strictEqual(e.length, 2);
    e.forEach(r => {
      assert.strictEqual(r[col('Entregas', 'fecha')], '2025-11-10');
      assert.strictEqual(r[col('Entregas', 'lote_id')], '');
      assert.strictEqual(r[col('Entregas', 'estado')], 'Valida');
      assert.ok(!/falta_evidencia/.test(r[col('Entregas', 'alerta')]));
      assert.match(r[col('Entregas', 'fuente')], /^Importado:/);
    });
    const ana = reg('Beneficiarios', 'curp', CURP_ANA)[0][col('Beneficiarios', 'id')];
    assert.ok(e.some(r => r[col('Entregas', 'beneficiario_id')] === ana), 'la entrega quedó en la persona que ya existía');
  });

  await paso('el reporte fila por fila se descarga', async () => {
    const [d] = await Promise.all([pg.waitForEvent('download'), pg.click('text=Descargar reporte')]);
    const t = require('fs').readFileSync(await d.path(), 'utf8');
    assert.match(t, /Ya estaba en el padrón/); assert.match(t, /"6","Pedro Sánchez Ruiz"/);
  });

  await paso('volver a importar el mismo Excel no duplica nada', async () => {
    const b = filas('Beneficiarios'), e = filas('Entregas');
    await pg.click('#imp-go'); await listo();
    assert.strictEqual(filas('Beneficiarios'), b); assert.strictEqual(filas('Entregas'), e);
  });

  await paso('CSV de Bienestar (Windows, punto y coma): acentos bien, mismo CURP se une, sin CURP va a «Revisar»', async () => {
    await pg.setInputFiles('#imp-f', { name: 'bienestar.csv', mimeType: 'text/csv', buffer: bien });
    await pg.waitForFunction(() => /3 personas/.test(document.getElementById('imp-v').textContent));
    assert.ok(await pg.isHidden('#imp-hb'));
    assert.strictEqual(await pg.inputValue('#im-completo'), '0');
    assert.strictEqual(await pg.inputValue('#im-direccion'), '5');
    await pg.selectOption('#imp-a', 'Desarrollo Social o Bienestar');
    await pg.selectOption('#imp-p', 'P-PENSION');
    const antes = filas('Beneficiarios');
    await pg.click('#imp-go'); await listo();
    const r = await pg.textContent('#imp-r');
    assert.match(r, /1 personas nuevas/); assert.match(r, /1 ya estaban/); assert.match(r, /1 en «Revisar»/); assert.match(r, /3 entregas registradas/);
    assert.strictEqual(filas('Beneficiarios'), antes + 2);
    const juan = reg('Beneficiarios', 'curp', CURP_JUAN);
    assert.strictEqual(juan.length, 1);
    assert.strictEqual(juan[0][col('Beneficiarios', 'areas')], 'DIF; Desarrollo Social o Bienestar');
    const marias = reg('Beneficiarios', 'nombre_norm', 'maria luna rios');
    assert.strictEqual(marias.length, 2);
    const nueva = marias.find(m => m[col('Beneficiarios', 'estado')] === 'Revisar');
    assert.ok(nueva); assert.strictEqual(nueva[col('Beneficiarios', 'posible_duplicado_de')], marias.find(m => m !== nueva)[col('Beneficiarios', 'id')]);
    assert.strictEqual(nueva[col('Beneficiarios', 'sexo')], 'Mujer');
    const jose = reg('Beneficiarios', 'curp', CURP_JOSE)[0];
    assert.strictEqual(jose[col('Beneficiarios', 'nombre')], 'José Ñuñez Peña');
    assert.strictEqual(jose[col('Beneficiarios', 'sexo')], 'Hombre', 'con F en la columna, M es masculino');
    assert.strictEqual(jose[col('Beneficiarios', 'direccion')], 'Av. Reforma 3; int. 2');
    const pens = hoja('Entregas').slice(1).filter(x => x[col('Entregas', 'programa_id')] === 'P-PENSION');
    assert.strictEqual(pens.length, 3);
    assert.ok(pens.some(x => x[col('Entregas', 'beneficiario_id')] === juan[0][col('Beneficiarios', 'id')]));
  });

  await paso('la bitácora guarda que la persona también está en el padrón de otra área', async () => {
    const b = hoja('Bitacora').slice(1).filter(r => r[col('Bitacora', 'accion')] === 'tambien_en_area');
    assert.strictEqual(b.length, 2);
    assert.ok(b.some(r => /bienestar\.csv/.test(r[col('Bitacora', 'motivo')])));
  });

  await paso('un capturista no ve el botón de importar', async () => {
    const tok = S.post({ token: admin, a: 'crearUsuario', nombre: 'Rosa', rol: 'capturista', areas: ['DIF'] }).token;
    const p2 = await (await nav.newContext()).newPage();
    await p2.goto(base + '/?u=' + tok);
    await p2.waitForFunction(() => document.getElementById('hola').textContent.startsWith('Hola'));
    assert.ok(await p2.isHidden('#b-imp'));
  });

  await paso('sin errores de JavaScript en la página', async () => assert.deepStrictEqual(errores, []));
  console.log('\n' + (n - fallas) + ' de ' + n + ' pruebas de importación pasaron.');
  await nav.close(); srv.close();
  process.exit(fallas ? 1 : 0);
})();
