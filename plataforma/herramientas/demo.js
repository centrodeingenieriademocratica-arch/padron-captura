/* Arma plataforma/mando/demo/servidor.js: el MISMO servidor del padrón (plataforma/servidor/Codigo.gs) envuelto para correr
   dentro del navegador sobre la imitación de Apps Script (mando/demo/google.js). Correr: node plataforma/herramientas/demo.js
   Al cambiar Codigo.gs hay que volver a correrlo (la prueba demo.e2e.js revisa que esté al día). */
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), gs = fs.readFileSync(path.join(RAIZ, 'servidor', 'Codigo.gs'), 'utf8');
const SERV = ['SpreadsheetApp', 'PropertiesService', 'CacheService', 'LockService', 'Utilities', 'DriveApp', 'ContentService', 'HtmlService', 'ScriptApp', 'UrlFetchApp', 'Logger'];
const EXPONE = ['doPost', 'instalar_', 'creaUsuario_', 'agrega_', 'ponConfig_', 'registro_'];
const salida = '/* GENERADO por plataforma/herramientas/demo.js a partir de plataforma/servidor/Codigo.gs. No editar a mano. */\n' +
  'self.PadronServidor = function (G) {\n  var ' + SERV.map(s => s + ' = G.' + s).join(', ') + ';\n' + gs +
  '\n  return {' + EXPONE.map(f => f + ': ' + f).join(', ') + '};\n};\n';
module.exports = { salida };
if (require.main === module) { fs.writeFileSync(path.join(RAIZ, 'mando', 'demo', 'servidor.js'), salida); console.log('Listo: mando/demo/servidor.js'); }
