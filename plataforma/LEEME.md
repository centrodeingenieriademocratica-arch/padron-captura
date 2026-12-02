# Plataforma nueva · Padrón Único Municipal de Beneficiarios

Reemplaza a la app de captura v13 (archivos de la raíz del repositorio), que sigue en uso mientras esta se termina. El plan completo está en `requerimientos/PLAN_POR_FASES.md`, en la carpeta del proyecto.

## Cómo está armada

- **servidor/Cargador.gs**: lo único que se pega en cada ayuntamiento. Toma la versión maestra (`Codigo.gs`) de GitHub (pendiente: de la Maestra en el Drive del CID, cada 10 minutos) y la renueva cada 6 horas, así cada mejora llega sola a todos los municipios, cada uno desde su propia cuenta.
- **mando/**: «Padrón · Mando», la app de mando de Javier (orden 36e), copia de Timón · Mando con la Pieza común 1.2. Va en Firebase, sitio `cid-padron-mando`. PIN una vez al abrir; claves de mando y de directorio cifradas solo en su aparato. Una tarjeta por ayuntamiento (vencidos, lo que requiere atención, versión y cargador), «Entrar como administrador», «Personas» con Enlace, WhatsApp y «Ver como», «Ver como» cada tipo de usuario (solo para mirar), bitácora de cada municipio y agregar municipios.
- **directorio/**: «Padrón · Directorio», Apps Script en la cuenta del CID con Drive solo para leer: arma la lista de municipios con el archivo «Padrón · registro.json» que cada uno comparte con el CID.
- **Dónde vive todo**: opción B del Arquitecto, 100% Google. Nada en Cloudflare. Ver `INSTALAR.md`.
- **servidor/Codigo.gs** (versión maestra): Apps Script de **un** ayuntamiento, pegado en su hoja, que vive en una cuenta de Google gratuita del ayuntamiento. Menú *Padrón → 1. Configurar* crea las pestañas, los catálogos base y el enlace del administrador. Cómo instalarlo: `INSTALAR.md`.
- **app/**: la app para celular. Como en la herramienta de estructura, la sirve el propio Apps Script del ayuntamiento en su dirección `/exec?u=CODIGO`. El servidor la toma de GitHub y la renueva cada 6 horas, así que las mejoras llegan a todos sin volver a pegar nada. Abierta como archivo suelto, sin servidor, funciona en modo de muestra.
  - Buscar persona, alta (persona, hogar, grupo, institución, obra o unidad productiva; menor con tutor; CURP llena fecha y sexo), entrega en 3 pasos (quién recibe, apoyo y cantidad, evidencia: foto, firma, "no sabe firmar", folio de lista en papel, ubicación), entrega en evento o fila, entrega periódica por lista (se marca entregado, representante o no se presentó; sirve sin señal con la última lista guardada; lista impresa para firmar en papel), solicitudes, pendientes y administración (programas, eventos, lotes, usuarios).
  - Todo se guarda primero en el teléfono y se envía solo cuando hay señal; si se envía dos veces no se duplica.
- **pruebas/**: un simulador de Apps Script para probar sin Google.
  - `node plataforma/pruebas/servidor.test.js`: reglas del servidor.
  - `node plataforma/pruebas/app.e2e.js`: la app completa en un navegador sin pantalla (administrador y capturista, sin señal y con señal).
  - `node plataforma/pruebas/cargador.test.js`: el cargador.
  - `node plataforma/pruebas/mando.test.js`: lo que el servidor de cada municipio hace para la app de mando (clave por huella, freno, registro, ver como).
  - `node plataforma/pruebas/mando.e2e.js`: Padrón · Mando en tamaño Pixel 7, claro y oscuro, con el directorio y dos municipios simulados.
  - `node plataforma/pruebas/servidor-local.js`: abre la app con el servidor simulado en http://localhost:8080 para revisarla a mano.

## Modelo de datos (una pestaña por tabla)

| Pestaña | Para qué |
|---|---|
| Config | Nombre del ayuntamiento, dirección de la app, carpeta de evidencias |
| Usuarios | Enlace personal (solo se guarda su huella), rol (admin, responsable, capturista, consulta) y áreas |
| Catalogos | Áreas, tipos de beneficiario y de apoyo, unidades, periodicidades, grupos poblacionales, etc. |
| Programas | La plantilla de cada apoyo: área, unidad, monto unitario, periodicidad, fuente, evidencia exigida, si es confidencial |
| Beneficiarios | Persona, hogar, grupo, institución, territorio o unidad productiva; CURP opcional; ubicación o "pendiente" |
| Integrantes | Quién pertenece a un hogar, grupo o institución; tutor de un menor |
| Eventos | Se dan de alta una vez; las entregas se ligan a ellos |
| Entregas | Cada apoyo entregado: cantidad, monto, periodo, evidencia, representante, alerta |
| Solicitudes | Quien pidió y aún no recibe, con su estatus |
| Lotes | Inventario: lo comprado contra lo entregado |
| Alias | Cuando dos teléfonos dieron de alta a la misma persona (mismo CURP) |
| Operaciones | Cada envío del teléfono, para no duplicar si llega dos veces |
| Bitacora | Quién hizo qué, cuándo, valor anterior y motivo. Nada se borra |

## Reglas que ya cumple el servidor

- Mismo CURP es la misma persona: no se duplica, aunque se capture en dos teléfonos sin señal.
- Sin CURP, nunca se une por nombre: si el nombre y la fecha de nacimiento coinciden, se guarda en "Revisar".
- Ninguna regla bloquea una entrega real. Entrega repetida en el periodo, lote agotado o falta de evidencia se guardan con alerta.
- En la lista de un programa periódico, quien ya recibió en el periodo de hoy aparece marcado; «no se presentó» no es entrega y queda en Bitacora.
- Cada entrega se descuenta sola del primer lote del programa que tenga existencia.
- Cada usuario solo opera los programas de sus áreas. Quien captura solo recibe nombre y localidad al buscar.
- Los casos confidenciales solo los encuentra su área.
- Las correcciones directas son del administrador o del responsable del área, con motivo. Quien captura pide la corrección.

Estado: probado solo en el simulador (35 pruebas del servidor y 15 de la app). **No probado en Google real ni en un teléfono real.**
