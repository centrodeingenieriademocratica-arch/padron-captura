# Plataforma nueva · Padrón Único Municipal de Beneficiarios

Reemplaza a la app de captura v13 (archivos de la raíz del repositorio), que sigue en uso mientras esta se termina. El plan completo está en `requerimientos/PLAN_POR_FASES.md`, en la carpeta del proyecto.

## Cómo está armada

- **servidor/Cargador.gs**: lo único que se pega en cada ayuntamiento. Toma la versión maestra (`Codigo.gs`) de GitHub (pendiente: de la Maestra en el Drive del CID, cada 10 minutos) y la renueva cada 6 horas, así cada mejora llega sola a todos los municipios, cada uno desde su propia cuenta.
- **mando/**: «Padrón · Mando», la app de mando de Javier (orden 36e), copia de Timón · Mando con la Pieza común 1.2. Va en Firebase, sitio `cid-padron-mando`. Se entra con la cuenta de Google del CID (sin PIN ni clave de directorio, como Timón · Mando); claves de mando cifradas solo en su aparato. Una tarjeta por ayuntamiento (vencidos, lo que requiere atención, versión y cargador), «Entrar como administrador», «Personas» con Enlace, WhatsApp y «Ver como», «Ver como» cada tipo de usuario (solo para mirar), bitácora de cada municipio y agregar municipios.
- **mando/demo/**: demo de Padrón · Mando para los actores de prueba, en https://cid-padron-mando.web.app/demo/. Tres ayuntamientos inventados corren el mismo servidor (`demo/servidor.js`, generado con `node plataforma/herramientas/demo.js`) dentro del navegador; nada sale a Google. Botón «💬 Comentar» en cada pantalla (se guardan en el navegador y se mandan por WhatsApp o se copian) y guía «Cómo probar».
- **directorio/**: «Padrón · Directorio», Apps Script en la cuenta del CID con Drive solo para leer: arma la lista de municipios con el archivo «Padrón · registro.json» que cada uno comparte con el CID.
- **Dónde vive todo**: opción B del Arquitecto, 100% Google. Nada en Cloudflare. Ver `INSTALAR.md`.
- **servidor/Codigo.gs** (versión maestra): Apps Script de **un** ayuntamiento, pegado en su hoja, que vive en una cuenta de Google gratuita del ayuntamiento. Menú *Padrón → 1. Configurar* crea las pestañas, los catálogos base y el enlace del administrador. Cómo instalarlo: `INSTALAR.md`.
- **app/**: la app para celular. Como en la herramienta de estructura, la sirve el propio Apps Script del ayuntamiento en su dirección `/exec?u=CODIGO`. El servidor la toma de GitHub y la renueva cada 6 horas, así que las mejoras llegan a todos sin volver a pegar nada. Abierta como archivo suelto, sin servidor, funciona en modo de muestra.
  - Buscar persona, alta (persona, hogar, grupo, institución, obra o unidad productiva; menor con tutor; CURP llena fecha y sexo), entrega en 3 pasos (quién recibe, apoyo y cantidad, evidencia: foto, firma, "no sabe firmar", folio de lista en papel, ubicación), entrega en evento o fila, entrega periódica por lista (se marca entregado, representante o no se presentó; sirve sin señal con la última lista guardada; lista impresa para firmar en papel), solicitudes, pendientes y administración (programas, eventos, lotes, usuarios).
  - Todo se guarda primero en el teléfono y se envía solo cuando hay señal; si se envía dos veces no se duplica.
  - **Importar padrón de un área** (`app/importar.js`, administración y responsables, con señal): ver abajo.
- **pruebas/**: un simulador de Apps Script para probar sin Google.
  - `node plataforma/pruebas/servidor.test.js`: reglas del servidor.
  - `node plataforma/pruebas/app.e2e.js`: la app completa en un navegador sin pantalla (administrador y capturista, sin señal y con señal).
  - `node plataforma/pruebas/cargador.test.js`: el cargador.
  - `node plataforma/pruebas/mando.test.js`: lo que el servidor de cada municipio hace para la app de mando (clave por huella, freno, registro, ver como).
  - `node plataforma/pruebas/mando.e2e.js`: Padrón · Mando en tamaño Pixel 7, claro y oscuro, con el directorio y dos municipios simulados.
  - `node plataforma/pruebas/importar.e2e.js`: simulacro de integración (captura en celular + Excel del DIF + CSV de Bienestar, datos inventados).
  - `node plataforma/pruebas/servidor-local.js`: abre la app con el servidor simulado en http://localhost:8080 para revisarla a mano.

## Cómo se integran los padrones de todas las áreas

Hay dos formas de entrada y las dos terminan en la misma pestaña **Beneficiarios**, con las mismas reglas:

| Entrada | Quién | Qué es |
|---|---|---|
| Captura en el celular | Capturistas | Instrumento de captura (Etapa 1): sin señal primero, quien captura solo ve nombres. |
| Importar Excel o CSV | Administración y responsables de área | Integración de padrones que cada área ya tiene. Pantalla «📥 Importar padrón de un área». |

Pasos para importar:
1. Elegir el archivo (.xlsx o .csv; el .xls viejo se guarda antes como .xlsx). Se lee en el propio aparato.
2. La app encuentra la fila de títulos (aunque haya un título arriba) y propone qué columna es cada dato: CURP, nombre completo o nombre y apellidos en columnas separadas, nacimiento, sexo, teléfono, localidad, colonia, dirección, CP, grupo, programa, fecha de entrega, cantidad y monto. Se corrige con listas. Lo que queda en «no viene» no se guarda.
3. Elegir el área dueña de ese padrón y, si se quiere, el apoyo que recibieron (o una columna con el nombre del programa) para registrar también las entregas.
4. Revisar el resumen (con CURP, sin CURP, filas omitidas, avisos) e «Importar». Al final: nuevas, ya estaban, a «Revisar», entregas y errores, más un reporte CSV fila por fila.

Reglas:
- Mismo CURP = misma persona: no se duplica. Se anota en la columna `areas` que también está en el padrón de esa área (y en Bitacora, acción `tambien_en_area`). No se cambia ningún otro dato.
- Sin CURP nunca se une por nombre: mismo nombre y fecha de nacimiento → se guarda en «Revisar» con `posible_duplicado_de`.
- CURP con error: la persona se guarda sin CURP (queda «Provisional») y la fila sale con aviso en el reporte.
- Si la CURP viene y faltan nacimiento o sexo, se toman de la CURP. Sexo: H/M como en la CURP; si la columna trae F, M es masculino.
- Fechas: de Excel, `dd/mm/aaaa` o `aaaa-mm-dd`.
- `fuente` dice de dónde salió cada registro: «Captura en app» o «Importado: archivo / hoja · fila N».
- Entregas importadas: con su fecha del archivo, no se descuentan de los lotes de hoy y no piden foto (la evidencia es el archivo del área). Si ya hay una entrega del mismo programa en el mismo periodo, queda en «Revisar» (doble apoyo).
- Cada fila lleva un id fijo sacado del archivo: volver a importar el mismo archivo, o reintentar si se cortó la señal, no duplica nada. Si el archivo se edita y se importa otra vez, las personas con CURP no se duplican; las sin CURP caen en «Revisar».
- Se envía en partes de 40 filas. Mientras se importa, los celulares que envían en ese momento esperan unos segundos y reintentan solos.

## Vínculo con Cumplimos y Reportes de entrega (F1.11)

Ninguna app lee a otra (estándar del Arquitecto, sección 7): el vínculo es un folio que teclea o pega quien captura.

- **Cumplimos → Padrón**: «🤝 Cumplir una petición de Cumplimos». Se escribe el folio (PET-0012) o se pega el texto con el folio; la entrega guarda `origen` = «Cumplimos PET-0012» y al final la app da el número de entrega para cerrar la petición en Cumplimos.
- **Padrón → Reportes de entrega**: el paso 1 de la entrega muestra el «Nº de padrón» con botón copiar; en Reportes va en «Número de beneficiario».
- **¿Le sirve esta app?**: 👍 / 🤔 / 👎, parte y comentario, en la pestaña `Opiniones`; Padrón · Mando muestra el conteo.
- Análisis de quién tiene beneficiarios en un municipio: `docs/analisis-beneficiarios-municipio.md`.

## Asistente de Telegram del CID (F1.12)

Ficha aprobada por Javier el 29-dic-2026 (Drive: «02 · Padrón / Documentos / 01 Planes y propuestas»). Formato común del asistente: POST `{version:1, servicio:'padron', accion: pedido|cambio|estado, folio, pedido, datos, cliente:{telegram,...}, clave}`; contesta `{estado: recibido|listo|falta|repetido|rechazado, mensaje, falta, enlace, motivo}`.

- **Apagada** hasta que Javier pone la clave: menú *Padrón → 4. Clave del asistente de Telegram* (mínimo 12 caracteres; solo se guarda su huella; `APAGAR` la apaga). Clave equivocada 5 veces: pausa de 15 minutos.
- **Quién pide**: el enlace operativo liga su Telegram con un código de 6 números que saca en la app (Administración → «Ligar con Telegram»; 15 minutos, una vez). Pide con el rol que ya tiene; el chat no da más permisos. Al darlo de baja, su Telegram deja de servir.
- **Pedidos**: `alta_capturista`, `baja_capturista`, `resumen` (solo números), `formato`, `alta_apoyo`, `alta_evento` (administrador; formato también responsable). `informes` y `falla` se rechazan con motivo para que el asistente los pase a Javier.
- Nunca entran ni salen datos de beneficiarios; si un mensaje de salida trajera una CURP o un teléfono, no se manda. El folio no se repite (pestaña Operaciones, sin enlaces). Todo queda en Bitacora.
- Pruebas: `node plataforma/pruebas/telegram.test.js` (datos inventados).

## Modelo de datos (una pestaña por tabla)

| Pestaña | Para qué |
|---|---|
| Config | Nombre del ayuntamiento, dirección de la app, carpeta de evidencias |
| Usuarios | Enlace personal (solo se guarda su huella), rol (admin, responsable, capturista, consulta) y áreas |
| Catalogos | Áreas, tipos de beneficiario y de apoyo, unidades, periodicidades, grupos poblacionales, etc. |
| Programas | La plantilla de cada apoyo: área, unidad, monto unitario, periodicidad, fuente, evidencia exigida, si es confidencial |
| Beneficiarios | Persona, hogar, grupo, institución, territorio o unidad productiva; CURP opcional; ubicación o "pendiente"; `fuente` (captura o archivo importado) y `areas` (padrones de qué áreas la traen) |
| Integrantes | Quién pertenece a un hogar, grupo o institución; tutor de un menor |
| Eventos | Se dan de alta una vez; las entregas se ligan a ellos |
| Entregas | Cada apoyo entregado: cantidad, monto, periodo, evidencia, representante, alerta |
| Solicitudes | Quien pidió y aún no recibe, con su estatus |
| Lotes | Inventario: lo comprado contra lo entregado |
| Alias | Cuando dos teléfonos dieron de alta a la misma persona (mismo CURP) |
| Operaciones | Cada envío del teléfono, para no duplicar si llega dos veces |
| Bitacora | Quién hizo qué, cuándo, valor anterior y motivo. Nada se borra |
| Opiniones | «¿Le sirve esta app?»: sí, más o menos o no, parte y comentario (sin datos de beneficiarios) |

## Reglas que ya cumple el servidor

- Mismo CURP es la misma persona: no se duplica, aunque se capture en dos teléfonos sin señal.
- Sin CURP, nunca se une por nombre: si el nombre y la fecha de nacimiento coinciden, se guarda en "Revisar".
- Ninguna regla bloquea una entrega real. Entrega repetida en el periodo, lote agotado o falta de evidencia se guardan con alerta.
- En la lista de un programa periódico, quien ya recibió en el periodo de hoy aparece marcado; «no se presentó» no es entrega y queda en Bitacora.
- Cada entrega se descuenta sola del primer lote del programa que tenga existencia.
- Cada usuario solo opera los programas de sus áreas. Quien captura solo recibe nombre y localidad al buscar.
- Los casos confidenciales solo los encuentra su área.
- Las correcciones directas son del administrador o del responsable del área, con motivo. Quien captura pide la corrección.

Estado: probado solo en el simulador (37 pruebas del servidor, 17 de la app y 10 del simulacro de importación). **No probado en Google real ni en un teléfono real.**
