# 2026-12-09 · Análisis · Quién tiene beneficiarios en un municipio y cómo entran al Padrón

Para: Javier (CID) · App: Padrón integral de beneficiarios (02) · Versión del servidor: F1.11.
Sin leyes, cifras ni programas inventados: los ejemplos son tipos de apoyo, no programas de un municipio en particular. Las únicas cifras vienen de la libreta real de oficialía de partes que se revisó para Cumplimos (documento «07 · Análisis de todo lo que llega al ayuntamiento», 17-nov-2026).

## 1. En corto

- Casi todas las áreas de un ayuntamiento entregan algo a alguien. El problema no es que falten datos: es que cada área guarda su lista a su modo y nadie ve a la misma persona en todas.
- El Padrón junta todo en una sola hoja por municipio, con una sola regla para identificar: **la CURP**. Sin CURP, nunca se une por nombre.
- Hay 6 puertas de entrada: captura en el celular (con foto en el momento), evento o fila, lista periódica, importar el Excel de un área, una petición de Cumplimos que se cumple con una entrega, y el número de padrón que usa Reportes de entrega.

## 2. Por dónde sale un apoyo en un ayuntamiento

| Puerta | Qué pasa | Cómo entra al Padrón |
|---|---|---|
| Programa de un área | El área tiene su lista (despensas, becas, pensión municipal, insumos al campo). | Importar su Excel una vez; después, captura o lista periódica. |
| Ventanilla o petición | Alguien pide un apoyo por oficio, audiencia o visita. Lo sigue Cumplimos. | Al cumplirse con una entrega: «🤝 Cumplir una petición de Cumplimos» con su folio. |
| Evento o gira | Entrega masiva en una plaza, escuela o junta auxiliar. | «👥 Entrega en evento o fila»: el apoyo queda fijo y se busca o registra a cada persona. |
| Programa estatal o federal operado por el municipio | El ayuntamiento entrega y debe comprobar con fotos y relación. | Se registra en el Padrón y el reporte se arma en Reportes de entrega con el mismo número de padrón. |
| Emergencia | Incendio, inundación: muchas entregas el mismo día. | Evento de emergencia + captura sin señal. |
| Obra o servicio a un lugar | Calle, colonia, escuela o pozo. El beneficiario no es una persona. | Alta de «Calle, colonia o localidad» o «Institución». |

En la libreta real de oficialía revisada (1,378 registros, ene-2025 a ene-2026) hubo 232 pedidos de apoyo económico y 33 de defunción, prótesis, aparatos o equipo: esas son las peticiones que, si se cumplen, terminan en el Padrón. Lo demás (notificaciones, oficios de juzgado, invitaciones, permisos) es solo de Cumplimos.

## 3. Quién entrega y a quién (por área)

Áreas que ya trae el catálogo base del Padrón. Cada municipio activa las suyas.

| Área | Qué suele entregar (tipo) | A quién | Cómo se identifica |
|---|---|---|---|
| Presidencia y Atención Ciudadana | Apoyos directos por petición o gira | Persona, hogar, grupo | CURP; folio de Cumplimos como origen |
| DIF | Despensas, aparatos, consultas, rehabilitación | Persona, hogar | CURP; tutor si es menor |
| Desarrollo Social o Bienestar | Apoyos económicos o en especie; enlace de programas estatales y federales | Persona, hogar | CURP |
| Educación | Becas, útiles, mantenimiento a escuelas | Persona (alumno, con tutor), institución | CURP; escuela por su clave de centro de trabajo |
| Salud | Consultas, estudios, medicamentos, jornadas | Persona | CURP |
| Obras Públicas, Agua, Servicios Públicos | Obra, material, pipa, luminaria | Calle, colonia o localidad; hogar | Localidad y calle; ubicación GPS |
| Desarrollo Rural o Agropecuario | Semilla, fertilizante, animales, árboles | Persona productora, unidad productiva | CURP del productor; parcela o unidad |
| Desarrollo Económico | Créditos, capacitación, apoyo a comercios | Persona, unidad productiva | CURP |
| Deporte, Cultura, Juventud | Uniformes, premios, talleres | Persona, grupo (equipo, banda) | CURP; grupo con su representante |
| Instituto de la Mujer | Atención, talleres, apoyos | Persona (caso confidencial) | CURP; solo la ve su área |
| Protección Civil | Apoyo en emergencia | Hogar, persona | CURP del jefe o jefa del hogar |
| Tesorería, Registro Civil | Descuentos y campañas de trámites | Persona | CURP |

Juntas o presidencias auxiliares y regidurías no aparecen en el catálogo base: si en un municipio entregan apoyos, el administrador las agrega como área en la pestaña Catalogos.

## 4. Los 6 tipos de beneficiario y cómo se identifican

| Tipo | Ejemplo | Identificador | Si no hay identificador |
|---|---|---|---|
| Persona | Adulta mayor que recibe despensa | CURP (de ahí salen fecha de nacimiento y sexo) | Queda «Provisional»; mismo nombre y nacimiento → «Revisar». Nunca se une por nombre. |
| Hogar o familia | Familia afectada por incendio | Integrantes con CURP | Nombre del hogar + domicilio y ubicación |
| Grupo u organización | Equipo, comité, banda | Representante con CURP | Nombre del grupo + localidad |
| Institución | Escuela, centro de salud | Clave oficial de la institución (anotada en el nombre o dirección) | Nombre + localidad |
| Calle, colonia o localidad | Calle pavimentada | Localidad + calle + ubicación GPS | Localidad |
| Parcela, animal o unidad productiva | Parcela que recibe fertilizante | Productor con CURP | Nombre + localidad |

Quien captura solo ve nombre y localidad. Los casos confidenciales solo los ve su área.

## 5. Mecanismos para documentar, identificar y sistematizar

1. **Captura en el momento, con foto** (celular, sin señal): buscar → registrar → entrega en 3 pasos. La foto abre la cámara, se ve en pantalla con la hora y toma la ubicación sola; firma con el dedo o «no sabe firmar».
2. **Evento o fila**: el apoyo queda fijo y cada entrega se liga al evento.
3. **Lista periódica**: entregado, representante o no se presentó; funciona sin señal con la lista guardada; lista impresa para firmar.
4. **Importar el Excel de un área**: nuevo botón «Descargar formato vacío» para que las áreas llenen su padrón con títulos que la app reconoce sola. Mismo CURP = misma persona; se anota en qué áreas está.
5. **Petición de Cumplimos**: «🤝 Cumplir una petición de Cumplimos». Se teclea o pega el folio (PET-0012); la entrega guarda «Cumplimos PET-0012» y al final la app da el número de entrega para cerrar la petición en Cumplimos.
6. **Reportes de entrega**: en el paso 1 de cada entrega se ve el «Nº de padrón» con botón copiar; es el dato que Reportes de entrega pide como «Número de beneficiario». Así la evidencia que va al estado y el Padrón hablan de la misma persona.

## 6. Por qué el vínculo es por folio y no automático

El estándar del Arquitecto (sección 7) dice que ninguna app lee, copia ni cruza datos de otra, y Reportes de entrega lo repite en su código. Por eso el vínculo lo hace la persona que captura con un folio o número, dentro del mismo municipio, sin que una app lea a la otra. Es lo mismo que ya pedía el diseño de Cumplimos (botón «Anotar entrega en el Padrón», ligado por folio). Si se quiere que sea automático (Cumplimos abre el Padrón con los datos llenos), va como «Propuesta» en el Buzón para que decida el Arquitecto.

## 7. Sección «¿Le sirve esta app?»

Botón en el inicio: 👍 Sí / 🤔 Más o menos / 👎 No, de qué parte y qué cambiaría. Se guarda sin señal en la pestaña «Opiniones» del municipio (sin datos de beneficiarios) y Padrón · Mando muestra el conteo en la tarjeta de cada municipio.

## 8. No probado

- Nada de esto se probó en Google real ni en un teléfono real: solo en el simulador (37 pruebas del servidor, 17 de la app, 15 de mando, 10 de importación).
- No se probó pegar el texto desde la app real de Cumplimos (Cumplimos aún no tiene botón para copiar su folio).
- No se probó en Reportes de entrega el número de padrón (su campo acepta hasta 20 letras, números y guion; el número del Padrón cabe).

## 9. Pendiente

- Pendiente de Javier: lo mismo de antes (crear «Padrón · Directorio», publicar, pegar el Cargador en Atlixco y Chiautzingo). Esta mejora no pide permisos nuevos de Google.
- Cumplimos: botón «Copiar para Padrón» al cerrar una petición con entrega (es de la app Cumplimos; se anota en el Buzón).
- Reportes de entrega: pegar el «Nº de padrón» en «Número de beneficiario» (ya existe; solo falta decirlo en su guía).
