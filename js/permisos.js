// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/permisos.js — PERMISOS DE CADA USUARIO
//
// · CATALOGO_PERMISOS: todos los permisos, por grupos (los pinta la ficha de
//   usuario, js/admin-responsables.js). Las claves son las mismas que usan las
//   políticas de Supabase: si se añade una aquí, hay que añadirla allí.
// · Un administrador puede todo. A un responsable, lo que no tenga marcado ni le
//   sale ni lo puede usar: los botones se esconden (clase «sin-<clave>» en
//   <body>) y las funciones comprueban el permiso antes de hacer nada.
// · Va después de los demás archivos: envuelve funciones que ya existen.
// ════════════════════════════════════════════════════════════════════════════
const CATALOGO_PERMISOS = [
  { grupo: 'Cuadrante', items: [
    ['asignar',            'Asignar vehículos',        'Poner chofer a un vehículo y entregar las llaves'],
    ['chofer_puntual',     'Chofer puntual',           'Asignar a alguien que no está en Conductores, con su DNI (con «Asignar vehículos»)'],
    ['recibir',            'Recibir llaves',           'Registrar la devolución de las llaves'],
    ['reasignar',          'Reasignar',                'Cambiar el chofer de un vehículo ya asignado'],
    ['corregir',           'Corregir una asignación',  'Cambiar el chofer en los 10 minutos siguientes, si fue un error'],
    ['otros_dias',         'Otros días y fuera de horario', 'Hacer cambios sin que se pida la contraseña de administrador'],
    ['orden_trabajo',      'Orden de Trabajo',         'Imprimir y reimprimir las órdenes de trabajo'],
    ['imprimir_cuadrante', 'Imprimir el cuadrante',    ''] ] },
  { grupo: 'Tarjeta GASOIL', items: [
    ['gasoil_entregar', 'Entregar tarjeta', 'Dar la tarjeta a un chofer'],
    ['gasoil_devolver', 'Devolver tarjeta', 'Registrar ticket e importe, o devolver sin repostar'],
    ['gasoil_manual',   'Ticket antiguo',   'Apuntar a mano un repostaje de otro día'] ] },
  { grupo: 'Incidencias', items: [
    ['inc_registrar', 'Registrar',        'Dar parte de incidencia, avería o accidente'],
    ['inc_resolver',  'Resolver',         'Cerrar una incidencia, avería o accidente'],
    ['inc_imprimir',  'Imprimir listado', 'Listado de incidencias activas'] ] },
  { grupo: 'Bloqueos y taller', items: [
    ['bloquear',         'Bloquear vehículo',    ''],
    ['desbloquear',      'Desbloquear vehículo', ''],
    ['orden_traslado',   'Orden de traslado',    'Sacar la hoja. La avería pasa a «En taller»'],
    ['orden_recogida',   'Orden de recogida',    'Sacar la hoja para ir a buscarlo'],
    ['orden_reimprimir', 'Reimprimir órdenes',   'Volver a imprimir una orden ya sacada'] ] },
  { grupo: 'Ficha del vehículo', items: [
    ['ficha_datos',       'Editar datos',            'Matrícula, tipo, nave, propiedad, sociedad y AdBlue'],
    ['ficha_seguro',      'Seguro, ITV y tacógrafo', ''],
    ['ficha_docs_subir',  'Subir documentos y fotos', ''],
    ['ficha_docs_borrar', 'Eliminar documentos y fotos', ''],
    ['ficha_mant',        'Mantenimiento',           'Registrar revisiones y llevar las averías'],
    ['ficha_historial',   'Ver el historial',        'Pestaña Historial de la ficha'] ] },
  { grupo: 'Flota', items: [
    ['panel_vehiculos',  'Vehículos',         'Consultar la lista; bajas, acceso restringido y orden en el cuadrante'],
    ['vehiculos_anadir', 'Añadir vehículos',  'Dar de alta vehículos nuevos (con «Vehículos»)'],
    ['panel_talleres',   'Talleres',          'Consultar y editar los talleres'],
    ['talleres_anadir',  'Añadir talleres',   'Dar de alta talleres nuevos (con «Talleres»)'] ] },
  { grupo: 'Personal', items: [
    ['panel_conductores',  'Conductores',                 'Consultar y editar los conductores'],
    ['conductores_anadir', 'Añadir conductores',          'Dar de alta conductores nuevos (con «Conductores»)'],
    ['panel_sociedades',   'Sociedades',                  'Consultar y editar las sociedades de conductores y vehículos'],
    ['sociedades_anadir',  'Añadir sociedades',           'Dar de alta sociedades nuevas (con «Sociedades»)'],
    ['infracciones_ver',    'Ver infracciones',         'Consultar las infracciones de cada conductor'],
    ['infracciones_editar', 'Registrar infracciones',   'Registrarlas, corregirlas, eliminarlas y vincularlas al sacar un certificado'],
    ['panel_asignaciones', 'Choferes habituales y turnos', ''] ] },
  { grupo: 'Registros', items: [
    ['panel_historial',    'Historial, órdenes y reasignaciones', 'Historial del cuadrante, órdenes de trabajo impresas y reasignaciones: consultar y exportar'],
    ['certificado_conductor', 'Certificado de conductor', 'Imprimir, para una multa, quién llevaba un vehículo; lleva su DNI (con «Historial, órdenes y reasignaciones»)'],
    ['panel_incidencias',  'Incidencias y repostajes', 'Listados completos: consultar y exportar'],
    ['registros_eliminar', 'Eliminar registros', 'Borrar filas del historial, órdenes impresas, reasignaciones, incidencias y repostajes'] ] },
  { grupo: 'Análisis', items: [
    ['analisis_repostajes', 'Repostajes', 'Gasto, km, cada cuántos días y avisos de lo que no cuadra'],
    ['analisis_incidencias', 'Incidencias', 'Cuántas y de qué tipo, tiempo en resolver, días parados, talleres y avisos'],
    ['analisis_factura', 'Factura del gasoil', 'Subir la factura de la gasolinera y ver si lo cobrado cuadra con los repostajes'],
    ['analisis_acciones', 'Historial de acciones', 'Todo lo que han hecho los usuarios: quién, cuándo y qué'] ] },
  { grupo: 'Config', items: [
    ['panel_usuarios',  'Usuarios y permisos', 'Consultar, editar, dar permisos y ver los usuarios conectados'],
    ['usuarios_anadir', 'Añadir usuarios',     'Crear usuarios nuevos (con «Usuarios y permisos»)'],
    ['panel_tarjetas',  'Tarjetas gasoil',     'Ver y cambiar el número, la ubicación y la caducidad'],
    ['tarjetas_anadir', 'Añadir tarjetas',     'Dar de alta tarjetas nuevas (con «Tarjetas gasoil»)'],
    ['panel_config',   'Ajustes generales',   'Correos, rutas y contraseñas'] ] }
];
const PERMISOS_CLAVES = CATALOGO_PERMISOS.flatMap(g => g.items.map(i => i[0]));
// Con lo que empieza un responsable nuevo (igual que el valor por defecto en Supabase)
const PERMISOS_BASE = ['asignar', 'recibir', 'reasignar', 'corregir', 'orden_trabajo', 'imprimir_cuadrante', 'gasoil_entregar',
  'gasoil_devolver', 'inc_registrar', 'inc_resolver', 'inc_imprimir', 'bloquear', 'desbloquear', 'orden_reimprimir', 'ficha_docs_subir'];

// Los que salen ya marcados al añadir un usuario nuevo: los mismos que tenía el
// Nº 15235 en diciembre de 2026 (la plantilla de los responsables).
const PERMISOS_NUEVO_USUARIO = ['analisis_incidencias', 'analisis_repostajes', 'asignar', 'bloquear', 'conductores_anadir', 'corregir',
  'desbloquear', 'ficha_docs_subir', 'ficha_historial', 'gasoil_devolver', 'gasoil_entregar', 'gasoil_manual', 'imprimir_cuadrante',
  'inc_imprimir', 'inc_registrar', 'inc_resolver', 'orden_reimprimir', 'orden_trabajo', 'panel_asignaciones', 'panel_conductores',
  'panel_historial', 'panel_incidencias', 'panel_talleres', 'panel_vehiculos', 'reasignar', 'recibir'];

/** ¿El usuario conectado tiene ALGUNO de estos permisos? */
function tienePermiso(...claves) {
  if (!usuarioActual) return false;
  if (usuarioEsAdmin()) return true;
  const p = usuarioActual.permisos || Object.fromEntries(PERMISOS_BASE.map(k => [k, true]));
  return claves.some(k => p[k] === true);
}

// ── Nave que se está viendo ──────────────────────────────────────────────────
// Todos pueden ver todas. Al entrar sale la de su ficha y arriba eligen otra o todas
// (js/nave.js); la siguen el cuadrante, su impresión y todas las listas.
/** Lista con la nave elegida en la cabecera, o null si se están viendo todas. */
function navesVisibles() { const n = typeof naveElegida === 'function' ? naveElegida() : ''; return n ? [n] : null; }
/** Para listas de personas: quien no tiene nave puesta no se esconde. */
function enNaveVisible(nombre) { return !String(nombre || '').trim() || puedeVerNave(String(nombre).trim()); }
function puedeVerNave(nombre) { const n = navesVisibles(); return !n || n.includes(String(nombre || '').toUpperCase()); }
function gruposVisibles() { return navesVisibles() ? GRUPOS.filter(g => puedeVerNave(g.nombre)) : GRUPOS; }
/** De un vehículo que ya no está en la flota no se sabe la nave: no se esconde. */
function puedeVerVehiculo(matricula) { const n = _registroGrupoActual(matricula); return !n || puedeVerNave(n); }

// Pestañas del panel y el permiso que abre cada una
const PERMISOS_PESTANAS = {
  vehiculos: ['panel_vehiculos'], conductores: ['panel_conductores'], asignaciones: ['panel_asignaciones'], sociedades: ['panel_sociedades'], talleres: ['panel_talleres'],
  historial: ['panel_historial'], log: ['panel_historial'], reasignaciones: ['panel_historial'],
  incidencias: ['panel_incidencias'], repostajes: ['panel_incidencias', 'gasoil_manual'],
  responsables: ['panel_usuarios'], activos: ['panel_usuarios'], tarjetas: ['panel_tarjetas'], config: ['panel_config'],
  anrepostajes: ['analisis_repostajes'], anincidencias: ['analisis_incidencias'], anfactura: ['analisis_factura'], anacciones: ['analisis_acciones']
};
function puedeAbrirPanel() { return Object.values(PERMISOS_PESTANAS).some(p => tienePermiso(...p)); }

/** Esconde o enseña lo que toca según el usuario conectado. Se llama al entrar, al salir y si cambian sus permisos. */
function aplicarPermisosUI() {
  if (!usuarioActual) { cerrarInfracciones(true); const hab = document.querySelector('#modal-cond-habituales [data-cerrar]'); if (hab) hab.click(); listasReiniciar(); if (window.analisisRepostajesOlvidar) analisisRepostajesOlvidar(); if (window.analisisIncidenciasOlvidar) analisisIncidenciasOlvidar(); if (window.analisisFacturaOlvidar) analisisFacturaOlvidar(); }
  PERMISOS_CLAVES.forEach(k => document.body.classList.toggle('sin-' + k, !!usuarioActual && !tienePermiso(k)));
  const btn = document.getElementById('btn-panel-admin');
  if (btn) btn.style.display = puedeAbrirPanel() ? 'block' : 'none';
  Object.entries(PERMISOS_PESTANAS).forEach(([t, p]) => {
    const b = document.getElementById('tab-btn-' + t);
    if (b) b.style.setProperty('display', tienePermiso(...p) ? '' : 'none', 'important');   // gana al !important del panel
  });
  // Títulos de grupo del menú sin ninguna pestaña debajo
  document.querySelectorAll('#modal-admin .admin-nav-grupo').forEach(g => {
    let hay = false;
    for (let e = g.nextElementSibling; e && !e.classList.contains('admin-nav-grupo'); e = e.nextElementSibling) if (e.style.display !== 'none') hay = true;
    g.style.setProperty('display', hay ? '' : 'none', 'important');
  });
}

/** Autorización de administrador: quien tiene «Otros días y fuera de horario» no escribe la contraseña. */
function pedirAutorizacionAdmin(alAutorizar) {
  if (tienePermiso('otros_dias')) { alAutorizar(); return; }
  _pendingAdminCallback = alAutorizar;
  const inp = document.getElementById('inp-admin-password');
  if (inp) inp.value = '';
  const err = document.getElementById('admin-error-msg');
  if (err) err.style.display = 'none';
  document.getElementById('modal-login-admin').classList.add('open');
  setTimeout(() => { if (inp) inp.focus(); }, 100);
}

function avisoSinPermiso() { mostrarToast('No tienes permiso para hacer esto. Pídeselo a un administrador.', 'error'); }

// ── Funciones protegidas: si falta el permiso, avisan y no hacen nada ────────
(function protegerFunciones() {
  const reglas = {
    asignar:            ['_procesarSeleccionOperario', '_continuarProcesoAsignacion', '_abrirConfirmarAsignacion'],
    chofer_puntual:     ['abrirChoferPuntual'],
    recibir:            ['pedirConfirmacionRecibirLlave', 'confirmarRecibirLlave', 'abrirModalRecibirLlaves', 'reabrirModalDevolPendientes'],
    imprimir_cuadrante: ['imprimirCuadrante'],
    gasoil_entregar:    ['abrirModalRepostaje', 'abrirModalRepostajeConMat', 'enviarRegistroRepostaje'],
    gasoil_devolver:    ['abrirDevolucionDirecta', 'confirmarDevolucionDirecta', 'devolverSinRepostar', 'devolverSinRepostarFila', 'confirmarDevolucionRepostaje'],
    gasoil_manual:      ['abrirModalRegistroManual', 'guardarRegistroManual'],
    inc_registrar:      ['mantMenuAnadir', 'mantDarParteAccidente', 'mantAbrirFormAveria', 'mantPasarIncidenciaAAveria', 'mantAccAnadirFotos'],
    inc_resolver:       ['mostrarFormResolverModal', 'confirmarResolverModal', 'mantCerrarAccidente', 'mantAccidenteRevisadoAReparado'],
    inc_imprimir:       ['imprimirIncidenciasActivas'],
    bloquear:           ['abrirModalBloqueoRapido', 'abrirModalBloqueo'],
    desbloquear:        ['confirmarDesbloqueoRapido', 'desbloquearVehiculoAdmin'],
    orden_reimprimir:   ['reimprimirOrdenTaller'],
    ficha_datos:        ['editarVehiculo'],
    ficha_seguro:       ['editarITV', 'editarSeguro', 'fichaTacografo', 'fichaTacoAdjuntar'],
    ficha_docs_subir:   ['fichaSubirDocumento', 'fichaSubirInformeItv', '_gCrearCarpeta', '_gSubirDocumento', '_gSubirFotos'],
    ficha_docs_borrar:  ['docsEliminarCarpeta', '_docsEliminar'],
    panel_vehiculos:    ['toggleRestringido', 'eliminarVehiculo', 'desarchivarVehiculo', 'moverVehiculoOrden'],
    vehiculos_anadir:   ['abrirModalNuevoVehiculo', 'confirmarNuevoVehiculo'],
    conductores_anadir: ['abrirModalNuevoConductor', 'confirmarNuevoConductor'],
    panel_talleres:     ['abrirFichaTaller'],
    panel_sociedades:   ['abrirFichaSociedad'],
    panel_usuarios:     ['abrirFichaUsuario'],
    panel_tarjetas:     ['abrirFichaTarjeta'],
    panel_config:       ['abrirLoginConfig'],
    certificado_conductor: ['abrirCertificado'],
    registros_eliminar: ['eliminarHistorial', 'eliminarLog', 'eliminarReasignacion', 'eliminarIncidencia', 'eliminarRepostajeAdmin']
  };
  // Abrir una ficha vacía es dar de alta: hace falta el permiso de añadir
  [['abrirFichaTaller', 'talleres_anadir'], ['abrirFichaSociedad', 'sociedades_anadir'], ['abrirFichaTarjeta', 'tarjetas_anadir'], ['abrirFichaUsuario', 'usuarios_anadir']].forEach(([fn, permiso]) => {
    const orig = window[fn];
    if (typeof orig !== 'function') return;
    window[fn] = function (id, ...resto) {
      if (usuarioActual && (id === undefined || id === null || id === '') && !tienePermiso(permiso)) { avisoSinPermiso(); return; }
      return orig.call(this, id, ...resto);
    };
  });
  Object.entries(reglas).forEach(([permiso, fns]) => fns.forEach(fn => {
    const orig = window[fn];
    if (typeof orig !== 'function') { console.warn('permisos.js: no existe la función', fn); return; }
    window[fn] = function (...args) {
      if (usuarioActual && !tienePermiso(permiso)) { avisoSinPermiso(); return; }
      return orig.apply(this, args);
    };
  }));

  // Cambiar el chofer: en los 10 primeros minutos es corregir un error; después, reasignar
  const reasignar = window.pedirReasignacion;
  window.pedirReasignacion = function (matricula, forzar) {
    const d = getDato(matricula);
    const error = esReasignacionPorError({ fecha: fechaActual, timestamp: new Date().toISOString(), hora_entrega: d.hora_entrega,
      hora_reasignacion: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) });
    if (!tienePermiso('reasignar') && !(error && tienePermiso('corregir'))) {
      if (tienePermiso('corregir')) mostrarToast('Ya han pasado los 10 minutos para corregirlo. Pídele a un administrador que lo reasigne.', 'error');
      else avisoSinPermiso();
      return;
    }
    return reasignar.call(this, matricula, forzar);
  };

  // La Orden de Trabajo se abre sola al asignar: sin permiso, no sale y no avisa
  const orden = window.abrirModalOrden;
  window.abrirModalOrden = function (matricula, autoOpen) {
    if (!tienePermiso('orden_trabajo')) { if (!autoOpen) avisoSinPermiso(); return; }
    return orden.call(this, matricula, autoOpen);
  };

  // Incidencia: verla, todos; registrarla, con permiso
  const incid = window.abrirModalIncidencia;
  window.abrirModalIncidencia = function (matricula, opts) {
    const hay = String(getDato(matricula).incidencias || '').trim();
    if (!hay && !tienePermiso('inc_registrar')) { avisoSinPermiso(); return; }
    return incid.call(this, matricula, opts);
  };

  // Las llaves de un turno anterior sin recibir: solo quien puede recibirlas
  const ocupado = window.mostrarModalVehiculoOcupado;
  window.mostrarModalVehiculoOcupado = function (mat, ...resto) {
    if (!tienePermiso('recibir')) {
      mostrarToast(`${mat} tiene las llaves sin recibir de un turno anterior. Tiene que recibirlas alguien con permiso.`, 'error');
      renderTabla();
      return;
    }
    return ocupado.call(this, mat, ...resto);
  };
  const devol = window.comprobarDevolPendientes;
  window.comprobarDevolPendientes = function () { if (tienePermiso('recibir')) return devol.apply(this, arguments); };

  // Panel: cada pestaña, con su permiso
  const tab = window.cambiarTab;
  window.cambiarTab = function (t) {
    if (t && PERMISOS_PESTANAS[t] && !tienePermiso(...PERMISOS_PESTANAS[t])) { avisoSinPermiso(); return; }
    return tab.call(this, t);
  };
})();
