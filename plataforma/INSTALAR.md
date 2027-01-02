# Instalar el padrón en un ayuntamiento

Igual que la herramienta de estructura: la app vive en la dirección de la aplicación web de Apps Script del ayuntamiento. Cada persona entra con su enlace personal, que termina en `?u=` y un código. Nadie necesita cuenta.

Se hace en computadora, una sola vez.

1. Crear una cuenta de Google gratuita para el ayuntamiento y entrar con ella.
2. Crear una hoja de cálculo llamada «Padrón de beneficiarios – nombre del ayuntamiento». Compartirla como editora con la cuenta del Centro.
3. En la hoja, ir a Extensiones › Apps Script. Copiar todo el texto de `plataforma/servidor/Cargador.gs` desde GitHub, pegarlo en lugar de lo que haya en Código.gs y guardar. El cargador toma solo la versión maestra (`Codigo.gs`) de GitHub (pendiente: de la Maestra en el Drive del CID); no se pega nada más, nunca.
4. Implementar › Nueva implementación › Aplicación web, con «Ejecutar como: Yo» y «Quién tiene acceso: Cualquier usuario». Aceptar los permisos.
5. Volver a la hoja y recargarla. En el menú Padrón › 1. Configurar este ayuntamiento, escribir el nombre del ayuntamiento y dejar vacío el enlace corto.
6. Aparece el enlace del administrador. Ojo: desde la hoja, Google pone en el enlace una dirección que no sirve para el público. Cambie lo que va antes de `?u=` por la dirección /exec que dio Implementar (paso 4), o mejor pegue esa dirección antes, en la pestaña Config, clave `URL_APP`. Entregarlo en persona: no se vuelve a mostrar. Si se pierde, usar Padrón › 2. Nuevo enlace de administrador.
   - Los enlaces que se creen después desde la app ya salen bien.
   - En una computadora con varias cuentas de Google abiertas, la app puede decir «No se pudo abrir el archivo». Ábrala en el celular o en una ventana de incógnito.
7. Abrir ese enlace en el celular. Dar de alta los programas, los eventos y los usuarios desde «Programas, eventos y usuarios».

## Para actualizar

- Si cambia la app (`plataforma/app`), no hay que hacer nada: cada ayuntamiento la toma de GitHub y la renueva cada 6 horas. Para tenerla al momento: Padrón › 3. Actualizar la app ahora.
- Si cambia `Codigo.gs` (la versión maestra), tampoco hay que hacer nada: el cargador la toma sola en máximo 6 horas. Para tenerla al momento en todos: botón «Actualizar todos a la versión maestra» en la app de mando.
- Solo si cambia `Cargador.gs` (casi nunca) hay que pegarlo de nuevo y elegir Implementar › Gestionar implementaciones › Editar › Nueva versión.
- Ayuntamientos instalados antes del cargador (Atlixco, Chiautzingo): pegar `Cargador.gs` en lugar del código completo una sola vez y hacer Nueva versión. Sus datos y enlaces no cambian.

## Dirección del Centro: cid-padron.web.app (órdenes 38 y 39)

Un solo sitio para todos: `https://cid-padron.web.app/<municipio>/`. La app del ayuntamiento se abre dentro de esa página, así que el celular muestra la dirección del Centro, con el ícono del Padrón y su título al mandarla por WhatsApp. Enlace personal: `https://cid-padron.web.app/atlixco/ana-<código>`. Cada municipio tiene su propio manifiesto, así que «Agregar a pantalla de inicio» instala «Padrón» con el ícono marino (sección 10); instalada, abre con el último enlace válido de ese celular.

- Sitio en el proyecto de Firebase «cid-enlaces» (cuenta del CID). Se arma con `node plataforma/enlaces/armar.js`; los íconos salen de `plataforma/enlaces/img/padron-icono.svg` con `node plataforma/enlaces/iconos.js`.
- Los sitios viejos por ayuntamiento (`cid-padron-atlixco.web.app`) se siguen publicando igual: los enlaces ya entregados no cambian de dirección.
- La portada `https://cid-padron.web.app/` no lista ayuntamientos ni enlaces.

Publicar (lo hace Claude desde la PC de Javier, con su sesión de Firebase ya iniciada; Javier no hace nada):
1. Una sola vez: `firebase hosting:sites:create cid-padron --project cid-enlaces`.
2. Desde `plataforma/enlaces`: `node armar.js` y `firebase deploy --only hosting`.
3. Probar en el celular `https://cid-padron.web.app/<municipio>/` con un enlace de prueba.

## Guía por ayuntamiento (una sola sentada)

Primera instalación con un cliente real: pide el sí de Javier antes (estándar, sección 1, punto d).

| # | Quién | Qué | Dónde |
|---|---|---|---|
| 1 | Javier | Crear la cuenta gratuita del ayuntamiento (cid.<municipio>) y dejarla abierta en su Chrome. | https://accounts.google.com/signup |
| 2 | Claude (PC de Javier) | En esa cuenta: carpeta «CID · Padrón · <Municipio>», hoja «Padrón · <Municipio> · Datos» dentro, compartida como editora con la cuenta del CID. | Drive del ayuntamiento |
| 3 | Claude | En la hoja, Extensiones › Apps Script con nombre «Padrón · <Municipio> · servidor»: pegar `plataforma/servidor/Cargador.gs`, implementar como aplicación web (Ejecutar como: yo · Cualquier usuario). | Editor de Apps Script |
| 4 | Javier | Clic «Permitir» de Google la primera vez (un solo clic; Claude le da el enlace directo). | Ventana de Google |
| 5 | Claude | Padrón › 1. Configurar: nombre del ayuntamiento; en Config poner `URL_APP` (la /exec) y `URL_CORTA` = `https://cid-padron.web.app/<municipio>`. | Hoja, pestaña Config |
| 6 | Claude | Renglón nuevo en `plataforma/enlaces/sitios.json` (`ruta`, `municipio`, `exec`; sin `sitio`), commit, `node armar.js` y `firebase deploy --only hosting`. | Repositorio + PC |
| 7 | Claude | Padrón › 2. Nuevo enlace de administrador y entregarlo al ayuntamiento en persona (no por chat). | Hoja |
| 8 | Administrador del ayuntamiento | Dar de alta programas, eventos y capturistas desde «Programas, eventos y usuarios». Aviso de privacidad antes de capturar datos reales. | App en el celular |
| 9 | Claude | Anotar el ayuntamiento en «Maestra / Lista de clientes» (sin claves) y en `00 Empieza aquí`. | Drive del CID |

Prueba final: abrir el enlace del administrador en un celular, capturar una persona inventada sin señal, volver a tener señal y ver que llega a la hoja; luego borrarla a mano.

## Sin señal

Lo capturado sin señal se queda en el teléfono y se envía solo al volver la conexión. Para abrir la app hace falta señal la primera vez de cada jornada. Si la señal se va, no cierre la pestaña.

## Dónde vive todo (estándar del Arquitecto, opción B)

Javier decidió (17-nov) que todo vive en Google: la cuenta del CID guarda solo el código maestro (carpeta «Apps CID / Padrón / Maestra», versiones servidor-vN) y la lista de municipios; los datos, siempre en la cuenta de cada municipio. No se usa Cloudflare.

Pendiente: cargador que tome la Maestra del Drive del CID cada 10 minutos, solo archivos cuyo dueño sea el CID, con copia local (modelo: Timón); hoy todavía la toma de GitHub.

## App de mando «Padrón · Mando» (orden 36e)

Hecha con la Pieza común 1.2 de Timón. Claude nunca escribe ni lee las claves: las inventa Javier en la app.

**Lista para una sola sentada (estándar 3-dic: Javier no pega código ni corre comandos).** Estado al 8-dic: código en main (#29), nada publicado.
- Claude, con la PC de Javier conectada: pasos 1 y 2 (crear y publicar «Padrón · Directorio» en la cuenta del CID, poner su …/exec en `plataforma/mando/config.js` con un commit, crear el sitio y publicar cid-padron-mando); pegar `plataforma/servidor/Cargador.gs` en Atlixco y en Chiautzingo y hacer Nueva versión (sus datos y enlaces no cambian).
- Javier, solo esto: el clic «Permitir» de Google la primera vez en cada proyecto (Directorio, Atlixco, Chiautzingo), tocar «Entrar con Google» con la cuenta del CID, y teclear la clave de mando de cada municipio dentro de su ventana de 15 minutos. Desde el 9-dic ya no hay PIN ni clave de directorio (igual que Timón · Mando, decisión de Javier del 2-dic).

1. **Directorio (una vez, cuenta del CID):** en script.google.com, proyecto nuevo «Padrón · Directorio». Pegar `plataforma/directorio/Directorio.gs`; en Configuración del proyecto activar «Mostrar el archivo de manifiesto» y pegar `plataforma/directorio/appsscript.json`. Ejecutar `instalarDirectorio` (pide Drive solo para leer). En «Servicios» agregar «Drive API». Implementar › Aplicación web dos veces: pública (Ejecutar como: yo · Acceso: cualquier usuario), su …/exec va en `PADRON_DIRECTORIO`; y «Entrar» (Ejecutar como: yo · Acceso: **solo yo**), su …/exec seguido de `?entrar=1` va en `PADRON_DIRECTORIO_ENTRAR`, ambas en `plataforma/mando/config.js`.
2. **Publicar la app:** desde `plataforma/mando`, `firebase hosting:sites:create cid-padron-mando` (una vez) y `firebase deploy --only hosting`. Queda en https://cid-padron-mando.web.app.
3. **Abrirla:** tocar «Entrar con Google». Solo pasa la cuenta de Google del CID (dueña del Directorio); la sesión dura 30 días en ese aparato. Si se pierde un celular: ejecutar `cerrarSesiones` en el Directorio.
4. **Cada ayuntamiento:** en ⚙️ › «Agregar municipio» con su cuenta de Google. En el Apps Script del ayuntamiento, con el servidor F1.8 o más nuevo: la cuenta del CID debe ser editora de la hoja (o escribir su correo en Config, clave `CUENTA_CID`). Ejecutar `nuevaClaveDeMando` y, en menos de 15 minutos, tocar el municipio en Padrón · Mando e inventar su clave de mando. El municipio guarda solo la huella.
5. **Qué ve:** «vencido» = solicitudes sin respuesta en más de 30 días y eventos con fecha pasada sin cerrar; «requiere atención» = alertas de seguridad, personas en Revisar y entregas con alerta.

«Entrar» y «Ver como» piden al servidor del ayuntamiento un acceso temporal de 2 horas (solo se guarda su huella, en memoria). «Ver como» no deja guardar nada. Todo queda en la pestaña Bitacora del ayuntamiento.
