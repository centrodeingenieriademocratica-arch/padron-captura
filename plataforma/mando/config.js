/* Dirección del directorio de municipios: el Apps Script «Padrón · Directorio» en la cuenta del CID
   (plataforma/directorio/Directorio.gs, Drive solo para leer). Es el ÚNICO lugar donde se escribe.
   PENDIENTE: pegar aquí su …/exec cuando se publique (plataforma/INSTALAR.md, «App de mando»).
   En la computadora (localhost) usa el simulador: node plataforma/pruebas/mando-local.js */
self.PADRON_DIRECTORIO = (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1')
  ? '/api/directorio'
  : 'PENDIENTE';
