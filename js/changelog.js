// ---------------------------------------------------------------
// FLOTA PRIMOR · js/changelog.js — Historial de versiones (pestaña
// "Novedades" de la ventana "Acerca de", js/acerca-de.js).
//
// Con cada versión nueva: añadir una entrada ARRIBA del todo (la más
// reciente primero) y subir version.json al mismo número.
// tipo: 'nuevo' | 'mejora' | 'correccion'
// fecha: 'AAAA-MM-DD'
// Redacción en impersonal (la lee todo el equipo).
// ---------------------------------------------------------------
const CHANGELOG_FLOTA = [
  {
    version: '3.18.0',
    fecha: '2026-12-24',
    cambios: [
      { tipo: 'nuevo', texto: 'Repostaje en efectivo: en "Número de tarjeta" se puede elegir EFECTIVO cuando se reposta sin tarjeta. A la vuelta se apuntan los niveles, el nº de ticket y el importe, como siempre. No se compara con la factura del gasoil, y en Análisis › Repostajes sale como "Efectivo"' },
      { tipo: 'nuevo', texto: 'Al devolver la tarjeta se indica qué se ha echado: gasoil y AdBlue, solo gasoil o solo AdBlue. Lo que no se ha echado conserva el nivel que tenía y ya no hace saltar el aviso de nivel igual' },
      { tipo: 'nuevo', texto: 'AdBlue en la ficha del vehículo: se indica una sola vez si lo lleva o no, y al repostar ya no hay que marcar "Sin AdBlue" cada vez' },
      { tipo: 'nuevo', texto: 'Chofer puntual: en el cuadrante se puede asignar un vehículo a alguien que no está en Conductores, con su nombre, DNI y sociedad. Sale con la etiqueta "Puntual", y su DNI aparece en la Orden de Trabajo y en el certificado. Si vuelve otro día, se encuentra al buscarlo' },
      { tipo: 'nuevo', texto: 'Sociedades (Personal): página para registrar, modificar y dar de baja las sociedades. Al cambiar el nombre de una, cambia también en los conductores y vehículos que la tienen' },
      { tipo: 'nuevo', texto: 'Tres permisos nuevos en Usuarios y permisos: "Chofer puntual", "Sociedades" y "Añadir sociedades"' },
      { tipo: 'mejora', texto: 'En conductores y vehículos la sociedad se elige de la lista de las registradas, sin escribirla a mano' },
      { tipo: 'mejora', texto: 'Incidencias: en los vehículos que están en el taller se ve desde qué día y cuántos días llevan, también al imprimir' },
      { tipo: 'correccion', texto: 'En el historial del cuadrante ya no salen filas vacías de vehículos que se reasignaron y se quedaron sin chofer' }
    ]
  },
  {
    version: '3.17.0',
    fecha: '2026-12-22',
    cambios: [
      { tipo: 'nuevo',   texto: 'Certificado de conductor: en Registros › Historial del cuadrante, en el menú de cada fila, imprime una hoja con quién llevaba un vehículo un día y de qué hora a qué hora, para cuando llega una multa. Al poner la hora de la multa, marca al chofer que lo tenía. Los responsables salen solo con su número' },
      { tipo: 'nuevo',   texto: 'Infracciones: en Personal › Conductores se pueden registrar las infracciones de cada conductor, con fecha, hora, matrícula, expediente, motivo, lugar e importe. Desde cada una se puede sacar su certificado' },
      { tipo: 'nuevo',   texto: 'Al sacar un certificado se pregunta si se quiere vincular la infracción al perfil del conductor' },
      { tipo: 'nuevo',   texto: 'Tres permisos nuevos en Usuarios y permisos: "Certificado de conductor", "Ver infracciones" y "Registrar infracciones". De entrada solo los tienen los administradores' },
      { tipo: 'nuevo',   texto: 'Una avería se puede pasar al taller, con su orden de traslado o sin ella, aunque el vehículo no esté bloqueado y siga circulando' },
      { tipo: 'mejora', texto: 'Ficha del conductor con diseño nuevo: los datos a la izquierda, y a la derecha los vehículos habituales y las últimas infracciones' },
      { tipo: 'mejora', texto: 'Los vehículos habituales de un conductor se añaden, se quitan o se pasan a suplente en una ventana desde su propia ficha. Al cerrarla se vuelve a la ficha' },
      { tipo: 'mejora', texto: 'Los contadores de Incidencias activas, Vehículos, Conductores, Choferes habituales y Repostajes son ahora pestañas encima de la tabla, y al pulsarlas se filtra la lista' },
      { tipo: 'mejora', texto: 'En Usuarios y permisos, consultar y añadir van por separado en vehículos, conductores, talleres, usuarios y tarjetas' },
      { tipo: 'mejora', texto: 'Los iconos del menú y de la cabecera se ven en blanco, con más contraste' },
      { tipo: 'correccion', texto: 'Eliminar un registro del historial del cuadrante borra solo esa fila. Antes se borraban también las de los demás choferes que habían llevado ese vehículo en el mismo turno' },
      { tipo: 'correccion', texto: 'Al apuntar un repostaje, el kilometraje ya no se rechaza como no válido cuando el camión ha hecho más de 500 km desde el día anterior' }
    ]
  },
  {
    version: '3.16.0',
    fecha: '2026-12-19',
    cambios: [
      { tipo: 'nuevo',  texto: 'Nuevo menú: barra fija de iconos a la izquierda, con los submenús que se abren al pasar el ratón. Recargar e Imprimir están en la barra, y en la cabecera sale el número de usuario' },
      { tipo: 'nuevo',  texto: 'Selector de nave en la cabecera: al entrar sale la nave del usuario y se puede cambiar a otra o a todas. El cuadrante, las incidencias, los registros y las demás listas muestran la nave elegida. Sustituye a "Naves que ve" y al botón "Otra nave"' },
      { tipo: 'mejora', texto: 'Incidencias pasa a ser una pantalla del menú en vez de una ventana encima del cuadrante' },
      { tipo: 'mejora', texto: 'El menú se ordena en Cuadrante, Incidencias, Flota, Personal, Registros, Análisis y Config ("Admin" pasa a llamarse "Config" y, al abrirse, "Configuración")' },
      { tipo: 'mejora', texto: 'Todas las listas con un formato nuevo: filtros arriba, barra oscura con buscador y total, botón redondo de menú en cada fila y en azul lo que se puede pulsar. Las listas no buscan solas al abrirse: hay que pulsar "Buscar"' },
      { tipo: 'mejora', texto: 'Las listas usan una letra más nítida, con las filas un poco más altas y el rayado más marcado' },
      { tipo: 'mejora', texto: 'Ya no se desplaza la pantalla completa en ninguna sección, solo las tablas de datos' },
      { tipo: 'mejora', texto: 'Las fichas que se abren al pulsar (tarjeta, taller, conductor, usuario…) son solo para consultar. Quien tiene permiso puede editarlas con el lápiz que hay junto a la X' },
      { tipo: 'nuevo',  texto: 'Análisis › Repostajes: gasto, cada cuánto reposta cada camión, kilómetros, coste por 100 km, datos por vehículo, chofer y tarjeta, y avisos de lo que no cuadra' },
      { tipo: 'nuevo',  texto: 'Análisis › Incidencias: resumen de incidencias, averías y accidentes. Al pulsar un número sale el detalle' },
      { tipo: 'nuevo',  texto: 'Análisis › Factura del gasoil: se sube el PDF de la factura mensual de la gasolinera y se compara cobro a cobro con los repostajes de la app, avisando de lo que no cuadra. El gasoil y el AdBlue del mismo ticket cuentan como un solo repostaje' },
      { tipo: 'nuevo',  texto: 'Análisis › Historial de acciones: todo lo que hacen los usuarios en la app (entradas, asignaciones, partes, bloqueos, repostajes, cambios…)' },
      { tipo: 'nuevo',  texto: 'Tarjetas gasoil (Config): registro de las tarjetas con su número, la nave donde está cada una y la fecha de caducidad' },
      { tipo: 'nuevo',  texto: 'Ventana "Cargando…" igual que la de SALIDAS en todas las pantallas que cargan datos, también al cargar el cuadrante. Si tarda más de 10 segundos sale "Está tardando más de lo normal" con el botón "Cancelar consulta"' },
      { tipo: 'mejora', texto: 'El importe del ticket de gasoil tiene que estar entre 5 € y 1.200 €, para evitar importes mal escritos' },
      { tipo: 'mejora', texto: 'Usuarios y permisos: sin la columna "Acceso" ni la casilla "Usuario externo". Los usuarios nuevos se crean con los mismos permisos que el resto de responsables' },
      { tipo: 'correccion', texto: 'Un repostaje antiguo apuntado con 0,01 € porque no se echó gasoil sale ahora como "Sin repostar"' }
    ]
  },
  {
    version: '3.15.0',
    fecha: '2026-12-17',
    cambios: [
      { tipo: 'nuevo',  texto: 'Usuarios y permisos (Panel Admin): sustituye a Responsables. Se puede crear, editar, desactivar y eliminar usuarios, cambiarles la contraseña y marcar qué puede hacer cada uno, con 32 permisos. Lo que no esté marcado no sale ni se puede usar' },
      { tipo: 'nuevo',  texto: 'Naves que ve cada usuario: se puede limitar a unas naves concretas el cuadrante, su impresión, las incidencias activas y los repostajes' },
      { tipo: 'nuevo',  texto: 'Las órdenes de traslado y de recogida del taller solo las pueden sacar los administradores y los usuarios con ese permiso. Reimprimir una orden ya sacada tiene su propio permiso' },
      { tipo: 'nuevo',  texto: 'Incidencias activas: botones para sacar la orden de traslado o de recogida y para reimprimir las que ya se han sacado, con los mismos datos' },
      { tipo: 'nuevo',  texto: 'Incidencias activas: nuevo botón "🖨️ Imprimir listado", que imprime las que se están viendo' },
      { tipo: 'mejora', texto: 'Incidencias activas: cada tarjeta muestra la nave, si el vehículo es propio o de alquiler y el taller asignado, con la fecha más grande' },
      { tipo: 'mejora', texto: 'Hojas de traslado y recogida del taller: el chofer sale solo con su número de usuario, la fecha es la de impresión y ya no sale quién bloqueó el vehículo' },
      { tipo: 'mejora', texto: 'El sello de la empresa sale más grande en la Orden de Trabajo y en las hojas del taller' },
      { tipo: 'mejora', texto: 'Más seguridad: las contraseñas y los permisos los comprueba el servidor' },
      { tipo: 'mejora', texto: 'Los administradores y quien tenga el permiso "Otros días y fuera de horario" ya no tienen que escribir la contraseña de administrador para autorizar cambios' },
      { tipo: 'correccion', texto: 'Cambiar el conductor en los 10 minutos siguientes a asignarlo cuenta como corregir un error: el primero ya no sale como conductor anterior' }
    ]
  },
  {
    version: '3.14.0',
    fecha: '2026-12-15',
    cambios: [
      { tipo: 'nuevo',  texto: 'Orden de traslado al taller: en los vehículos bloqueados, nuevo botón "🔧 Traslado" en el cuadrante (y en "Ver motivo del bloqueo") que imprime la hoja para llevarlo al taller, conduciendo o en grúa. Al sacarla, la avería pasa sola a "En taller" con el nombre del taller' },
      { tipo: 'nuevo',  texto: 'Orden de recogida del taller: si el vehículo ya está en un taller, el botón pasa a "🔧 Recogida" e imprime la hoja para ir a buscarlo, con un cuadro grande para que el taller escriba sus observaciones a mano' },
      { tipo: 'nuevo',  texto: 'Talleres (Panel Admin): nueva sección para dar de alta, modificar y dar de baja talleres, que muestra cuáles tienen ahora un vehículo' },
      { tipo: 'nuevo',  texto: 'Nueva ventana de actualización, igual que en SALIDAS, con la opción "Actualizar dentro de 10 segundos". Si hay una ventana abierta, el aviso espera a que se cierre' },
      { tipo: 'mejora', texto: 'En averías y mantenimientos, el taller se elige de la lista de talleres en vez de escribirlo a mano' },
      { tipo: 'mejora', texto: 'Las órdenes de traslado y de recogida quedan apuntadas en el historial de la ficha del vehículo' },
      { tipo: 'correccion', texto: 'La sesión caduca a los 10 minutos sin uso también con la app minimizada o el equipo suspendido. Al volver, el login avisa de que se ha cerrado por inactividad' },
      { tipo: 'correccion', texto: 'Imprimir cuadrante: los vehículos reasignados que se quedaban sin conductor nuevo no salían en la hoja. Ahora salen con el último conductor que los llevó' },
      { tipo: 'correccion', texto: 'Imprimir cuadrante: salen también las reasignaciones hechas desde otro equipo, sin tener que recargar antes' }
    ]
  },
  {
    version: '3.13.0',
    fecha: '2026-11-28',
    cambios: [
      { tipo: 'nuevo',  texto: 'Repostajes (Panel Admin): nuevo estado "🚫 Sin repostar" en el filtro y nuevo contador. "Completados" ya no cuenta las devoluciones sin repostar' },
      { tipo: 'nuevo',  texto: 'Repostajes: en las filas pendientes, el botón 🚫 abre directamente la devolución sin repostar' },
      { tipo: 'nuevo',  texto: 'Historial (Panel Admin): nuevos filtros de conductor, responsable que entrega y responsable que recibe. Se aplican al pulsar Buscar, y el CSV y el PDF salen con los filtros puestos' },
      { tipo: 'mejora', texto: 'Historial pasa al grupo Operativa del Panel Admin, como primera pestaña' },
      { tipo: 'mejora', texto: 'Ya no se pueden borrar registros desde Historial ni repostajes desde Repostajes (sin botón de papelera)' },
      { tipo: 'mejora', texto: 'Las tablas del Panel Admin se ven en blanco' },
      { tipo: 'correccion', texto: 'En la ficha del vehículo, la pestaña Documentos daba "No se pudieron cargar los documentos"' }
    ]
  },
  {
    version: '3.12.1',
    fecha: '2026-11-28',
    cambios: [
      { tipo: 'mejora', texto: 'Si una tarjeta se devuelve sin repostar, en el cuadrante vuelve a salir el botón "⛽ Repostaje" para poder darla otra vez. La devolución sin repostar sigue apuntada en el listado de repostajes y en el historial' },
      { tipo: 'correccion', texto: 'Con dos repostajes del mismo vehículo en el mismo día, el cuadrante muestra el último' },
      { tipo: 'correccion', texto: 'Al actualizar la app a una versión nueva ya no sale la pregunta "¿Desea salir de la aplicación?"' },
      { tipo: 'correccion', texto: 'Las casillas que se rellenan solas (Resp. recibe, horas…) ya no parecen editables al hacer clic en ellas' }
    ]
  },
  {
    version: '3.12.0',
    fecha: '2026-11-28',
    cambios: [
      { tipo: 'nuevo',  texto: 'Devolver la tarjeta GASOIL sin repostar: nuevo botón "Devolver sin repostar" en la ventana de devolución, que pide el motivo (no hacía falta, sin tiempo, gasolinera cerrada, tarjeta no funciona u otro). Ya no hace falta anular la entrega' },
      { tipo: 'mejora', texto: 'Las tarjetas devueltas sin repostar salen en ámbar en el cuadrante y como "Sin repostar" con su motivo en el listado de repostajes, el CSV, el PDF y el historial de la ficha, sin ticket ni importe' },
      { tipo: 'mejora', texto: 'Nueva cabecera en "Devolver tarjeta GASOIL": placa de matrícula, quién entregó la tarjeta y cuándo (fecha y hora), y los datos del vehículo, el nº de tarjeta y el chofer más fáciles de leer' },
      { tipo: 'nuevo',  texto: 'Botones de ayuda "?" en Referencia ticket e Importe: enseñan dónde está cada dato en el ticket normal y en el ticket en modo factura' },
      { tipo: 'mejora', texto: 'Los correos de aviso (incidencia, accidente, avería, bloqueo e ITV próxima a vencer) se envían ahora desde el servidor de la app, igual que en SALIDAS y GIDT. La app ya no depende de Google para nada' },
      { tipo: 'nuevo',  texto: 'Ventana "Enviando correo electrónico…" mientras se manda un aviso, que confirma cuando se ha enviado' },
      { tipo: 'mejora', texto: 'Las ventanas abren más rápido y sin tirones en los PCs del trabajo, y el cuadrante solo se vuelve a dibujar cuando hay cambios' },
      { tipo: 'mejora', texto: 'Botones del cuadrante más cortos: "⛽ Repostaje" y "🔑 Devolución"' },
      { tipo: 'correccion', texto: 'Al entrar en la app, algunas tarjetas ya devueltas salían en amarillo como pendientes hasta pulsar Recargar' },
      { tipo: 'correccion', texto: 'Al subir el informe de la ITV, a veces la fecha detectada no se guardaba en la ficha del vehículo' }
    ]
  },
  {
    version: '3.11.0',
    fecha: '2026-11-12',
    cambios: [
      { tipo: 'nuevo',  texto: 'Fotos en los accidentes: al dar parte de un accidente se pueden hacer o adjuntar fotos del golpe, y añadir más después desde la ficha del vehículo' },
      { tipo: 'nuevo',  texto: 'Nuevo bloque "Accidentes y golpes" en la pestaña Averías de la ficha, con todos los accidentes del vehículo, sus fotos y su estado, y botón "+ Dar parte de accidente"' },
      { tipo: 'nuevo',  texto: 'Un accidente se puede cerrar como "Reparado" o como "Revisado" (se ha mirado y no se repara), con comentario opcional. Un accidente revisado se puede marcar como reparado más adelante' },
      { tipo: 'mejora', texto: 'Las fotos de los accidentes se ven también en Incidencias activas, y en las incidencias resueltas se distingue si el accidente se reparó o solo se revisó' },
      { tipo: 'mejora', texto: 'Pestaña Averías de la ficha en dos columnas: averías a la izquierda y accidentes y golpes a la derecha' },
      { tipo: 'mejora', texto: 'En un accidente ya cerrado no se pueden añadir más fotos' },
      { tipo: 'nuevo',  texto: 'Antes de enviar cualquier correo de aviso (incidencia, accidente, avería o bloqueo) se pregunta si se quiere enviar al responsable' },
      { tipo: 'nuevo',  texto: 'Acceso solo desde el centro de trabajo, igual que en SALIDAS y GIDT. Los responsables marcados como usuario externo pueden entrar desde fuera y llevan la etiqueta "🌍 Externo" en Responsables' },
      { tipo: 'mejora', texto: 'Nueva pantalla de inicio de sesión con el mismo diseño que SALIDAS y GIDT. La app abre directamente en el inicio de sesión, sin pantalla de carga' },
      { tipo: 'mejora', texto: 'App adaptada al móvil: cada vehículo del cuadrante se ve como una tarjeta, y el menú, la ficha del vehículo, Incidencias activas, el Panel Admin y las ventanas se ajustan a la pantalla. La app instalada se puede usar en vertical' },
      { tipo: 'correccion', texto: 'La ventana "Acerca de" ya no va a tirones al abrirla, y la app va más ligera una vez dentro' }
    ]
  },
  {
    version: '3.10.0',
    fecha: '2026-11-09',
    cambios: [
      { tipo: 'mejora', texto: 'Nueva ventana de Orden de Trabajo: cabecera con vehículo, chofer, fecha y turno en una franja, empresa en pestañas y rutas en tarjetas por parejas de ida y vuelta (GAITE a la izquierda y el resto a la derecha)' },
      { tipo: 'mejora', texto: 'Un clic en la tarjeta marca la ida y la vuelta; pulsando un sentido se quita solo ese. Al abrir no hay ninguna empresa marcada' },
      { tipo: 'nuevo',  texto: 'Rutas habituales de cada vehículo: se marcan con la ★ de la tarjeta y, al elegir la empresa, vienen ya marcadas para imprimir directamente' },
      { tipo: 'nuevo',  texto: 'Atajos en la Orden de Trabajo: ⭐ Habituales, ↺ Como ayer (las rutas del último día que se imprimió ese vehículo) y ✕ Ninguna' },
      { tipo: 'mejora', texto: 'Reimprimir todo de golpe: si las rutas ya están impresas, el botón pasa a "Reimprimir orden" y las saca todas juntas. Si se mezclan nuevas y ya impresas, se imprimen juntas y en el registro solo se apuntan las nuevas' },
      { tipo: 'nuevo',  texto: 'Nueva pestaña "Historial" en la ficha del vehículo (solo administradores): cambios de nave, bloqueos, averías y demás movimientos del vehículo' },
      { tipo: 'mejora', texto: 'Los cuadrantes de días pasados respetan la nave que tenía cada vehículo ese día: cambiar un vehículo de nave ya no altera los cuadrantes anteriores' },
      { tipo: 'mejora', texto: 'Los cuadrantes de días pasados muestran como bloqueado o no disponible el vehículo que lo estuvo esos días, aunque ya se haya desbloqueado' },
      { tipo: 'mejora', texto: '"Incidencias pendientes" pasa a llamarse "Incidencias activas" y se divide en dos columnas: sin gestionar a la izquierda y en reparación (averías en taller) a la derecha' },
      { tipo: 'mejora', texto: 'En Incidencias activas el tipo de incidencia solo se muestra y ya no se puede cambiar' },
      { tipo: 'mejora', texto: 'La ventana "¿Qué quieres añadir?" del cuadrante queda con Incidencia, Avería y Accidente' },
      { tipo: 'mejora', texto: 'Los textos de incidencias, averías y accidentes del cuadrante se escriben siempre en mayúsculas' },
      { tipo: 'correccion', texto: 'Al borrar una incidencia se borra también su avería si sigue abierta; si la avería ya está en taller o reparada, la incidencia no se puede borrar y se avisa de que está gestionada' }
    ]
  },
  {
    version: '3.9.0',
    fecha: '2026-10-21',
    cambios: [
      { tipo: 'nuevo',  texto: 'Nueva sección "Asignaciones" en el Panel Admin: choferes habituales de cada vehículo, separados por turno, y suplentes para cuando no puede ir el habitual. Se puede descargar en PDF' },
      { tipo: 'nuevo',  texto: 'Los conductores tienen turno (Turno 1, Turno 2 o sin turno). Los dos turnos se alternan mañana y tarde cada lunes, solos' },
      { tipo: 'nuevo',  texto: 'Al asignar un chofer en el cuadrante salen primero los habituales de ese vehículo para el turno abierto (★) y después los suplentes, antes que el resto' },
      { tipo: 'mejora', texto: 'Panel Admin › Conductores rediseñado: lista en tabla y ficha de cada conductor en una ventana al pulsarlo' },
      { tipo: 'nuevo',  texto: 'Nuevo apartado "Tacógrafo" en la ficha: próxima revisión con su semáforo y barra, revisiones realizadas con factura y certificado, y aviso cuando está a punto de caducar. Los vehículos sin tacógrafo lo indican y no dan avisos' },
      { tipo: 'nuevo',  texto: 'ITV: el informe se sube desde el propio apartado ITV y la app lee del PDF escaneado la fecha de la próxima inspección y pregunta si se guarda. Avisa si la matrícula no coincide o el resultado no es favorable. La fecha solo se edita a mano si no se ha podido leer' },
      { tipo: 'mejora', texto: 'En ITV se ve el informe actual y los anteriores quedan en un historial plegado; la tarjeta ITV del Resumen lleva barra de días, como la del seguro' },
      { tipo: 'nuevo',  texto: 'Los datos del vehículo se editan desde la propia ficha (botón Editar) y la nueva pestaña "Gestión" (solo administradores) reúne bloquear, restringir y dar de baja o de alta' },
      { tipo: 'mejora', texto: 'Panel Admin › Vehículos: al pulsar una fila se abre su ficha, y el orden del cuadrante se cambia con las flechas ↑↓ de cada fila' },
      { tipo: 'nuevo',  texto: 'Los vehículos tienen Sociedad, y Nave, Propiedad y Sociedad se eligen en listas desplegables (con opción de añadir una nueva)' },
      { tipo: 'mejora', texto: 'Nueva cabecera de la ficha: título en franja roja y, junto a la matrícula, vehículo, nave, propiedad y sociedad' },
      { tipo: 'mejora', texto: 'Documentos muestra solo lo esencial (ficha técnica, permiso y póliza) en tarjetas grandes, sin los informes de ITV; "Subir documento" abre una ventana sencilla para elegir el tipo y el archivo' },
      { tipo: 'mejora', texto: 'Las facturas y certificados de los mantenimientos se guardan con su mantenimiento y no en Documentos; cada mantenimiento puede llevar factura y certificado' },
      { tipo: 'mejora', texto: 'Las ventanas ya no se cierran al pulsar fuera de ellas: solo con la ✕ o su botón de cerrar' },
      { tipo: 'correccion', texto: 'Las filas del cuadrante con datos tienen la misma altura que las vacías, para que quepan más vehículos sin desplazar la pantalla; el botón "Asignar tarjeta" sale centrado' }
    ]
  },
  {
    version: '3.8.1',
    fecha: '2026-10-19',
    cambios: [
      { tipo: 'nuevo',  texto: 'Nueva pestaña "Mantenimiento" en la ficha del vehículo, con sus averías, las próximas revisiones y el historial de mantenimientos' },
      { tipo: 'nuevo',  texto: 'Cualquier responsable puede dar parte de una avería. Si se marca que el vehículo no puede circular, pasa a NO DISPONIBLE en el cuadrante (con el correo de aviso) hasta que se marca como reparada' },
      { tipo: 'nuevo',  texto: 'Los administradores pueden pasar una avería a taller y marcarla como reparada, con taller, coste y qué se ha hecho; al repararla, el vehículo vuelve a estar disponible' },
      { tipo: 'nuevo',  texto: 'Registro de mantenimientos (revisiones, aceite, neumáticos, frenos…) con fecha, kilómetros, taller, coste y factura; la factura queda también en Documentos' },
      { tipo: 'nuevo',  texto: 'Revisiones programadas por fecha o por kilómetros, que avisan 15 días o 1.000 km antes; el kilometraje actual sale del último repostaje' },
      { tipo: 'nuevo',  texto: 'Aviso en el cuadrante: una llave junto a la matrícula indica una avería abierta o una revisión vencida (roja) o próxima (naranja); al pulsarla se abre la ficha en Mantenimiento' },
      { tipo: 'mejora', texto: 'El botón "Añadir Incidencia" del cuadrante abre una ventana "¿Qué quieres añadir?": incidencia del turno, avería, fotos y documentos para todos, y mantenimiento y revisiones para administradores, sin entrar al Panel Admin' },
      { tipo: 'mejora', texto: 'Desde el cuadrante se pueden subir fotos y documentos; borrarlos sigue siendo solo para administradores' },
      { tipo: 'nuevo',  texto: 'Las incidencias tienen tipo (Avería, Accidente, Revisión u Otro), que se elige al registrarlas; si es una avería, queda también en Mantenimiento, enlazada a la incidencia' },
      { tipo: 'nuevo',  texto: 'En Incidencias pendientes se ve y se puede cambiar el tipo de cada incidencia, el estado de su avería (abierta, en taller o reparada) y hay un botón "Pasar a avería"' },
      { tipo: 'mejora', texto: 'Al marcar una avería como reparada, la incidencia de la que viene se resuelve sola con el comentario de la reparación' },
      { tipo: 'mejora', texto: 'La pestaña Mantenimiento muestra también las incidencias pendientes del vehículo (accidentes, revisiones…), y la llave del cuadrante avisa de ellas' },
      { tipo: 'mejora', texto: '"Dar parte de avería" registra también la incidencia (tipo Avería) con su correo de aviso, para que aparezca en Incidencias pendientes junto con todo lo pendiente' }
    ]
  },
  {
    version: '3.8.0',
    fecha: '2026-10-19',
    cambios: [
      { tipo: 'nuevo',  texto: 'Ventana "Acerca de" al pulsar el logo (en el login, en la barra lateral o en la barra superior del móvil), con la licencia y estas Novedades, igual que en SALIDAS y GIDT' },
      { tipo: 'nuevo',  texto: 'Nueva pantalla de carga animada: el camión avanza por la carretera a medida que se comprueban la configuración, el servidor y la versión, y al terminar se convierte en la pantalla de acceso' },
      { tipo: 'mejora', texto: 'Nueva pantalla de acceso más clara: marca a la izquierda con un camión en movimiento y el formulario a la derecha, con el estado del servidor, la fecha y la versión a la vista' },
      { tipo: 'mejora', texto: 'Si no hay conexión con el servidor al arrancar, se avisa en la pantalla de carga y en la de acceso' },
      { tipo: 'mejora', texto: 'Los usuarios con permiso de administrador entran al panel de administración directamente, sin contraseña' }
    ]
  }
];
