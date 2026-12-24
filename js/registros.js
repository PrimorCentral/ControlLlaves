// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/registros.js — LAS CINCO LISTAS DE «REGISTROS»
//
// Historial del cuadrante, órdenes de trabajo impresas, reasignaciones, todas las incidencias
// y repostajes: qué columnas tienen, qué se puede pulsar y el menú de cada fila. Los datos se
// buscan donde siempre (js/historial.js, js/ordenes-trabajo.js, js/incidencias-repostajes.js)
// y la tabla la pinta js/listas.js.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const ficha = f => { const ir = irAVehiculo(f.matricula); return ir && { txt: 'Ver la ficha del vehículo', hacer: ir }; };

  /** Repite la búsqueda solo con ese vehículo y los últimos 30 días. */
  function ultimos(id, pre, sel, f, txt) {
    const s = document.getElementById(sel);
    if (![...s.options].some(o => o.value === f.matricula)) return null;
    return { txt, hacer: () => {
      const d = new Date(_registroHoyISO() + 'T12:00:00');
      d.setDate(d.getDate() - 30);
      LISTAS[id].panel.querySelectorAll('.lst-filtros select').forEach(x => { x.selectedIndex = 0; });
      LISTAS[id].q.value = '';
      s.value = f.matricula;
      document.getElementById(pre + '-fecha-desde').value = d.toLocaleDateString('sv');
      document.getElementById(pre + '-fecha-hasta').value = _registroHoyISO();
      listaBuscar(id);
    } };
  }

  const matricula = { t: 'Matrícula', v: f => f.matricula, link: f => irAVehiculo(f.matricula) };
  const persona = (t, c) => ({ t, v: f => f[c], cls: 'lst-nom', tit: 1 });
  const chofer = (t, c) => ({ ...persona(t, c), h: f => esc(f[c]) + puntualEtiqueta(f[c]), link: f => irAConductor(f[c]) || irAPuntual(f[c]) });

  listaDefinir('historial', {
    cols: [
      { t: 'Fecha', v: f => lstFecha(f.fecha) }, { t: 'Turno', v: f => lstTurno(f.turno) }, matricula, { t: 'Tipo', v: f => f.tipo },
      chofer('Chofer', 'operario'), persona('Resp. entrega', 'resp_entrega'), persona('Resp. recibe', 'resp_recibe'),
      { t: 'Entrega', v: f => lstHora(f.hora_entrega) }, { t: 'Devolución', v: f => lstHora(f.hora_devolucion) },
      { t: 'Tarjeta', v: f => f.num_tarjeta, link: f => irATarjeta(f.num_tarjeta) }, { t: 'ITV', v: f => lstFecha(f.itv) || f.itv },
      { t: 'Incidencias', v: f => f.incidencias, cls: 'lst-largo', tit: 1 }
    ],
    datos: () => historialCache,
    buscar: () => cargarHistorial(),
    abrir: () => _histRellenarListas(),
    vaciar: () => { historialTodos = historialCache = []; },
    vacio: 'No hay registros con estos filtros.',
    menu: (f, i) => [ficha(f), ultimos('historial', 'hist', 'hist-matricula', f, 'Este vehículo, los últimos 30 días'),
      f.operario && tienePermiso('certificado_conductor') && { txt: 'Certificado de conductor', ico: 'pdf', hacer: () => abrirCertificado(f) },
      tienePermiso('registros_eliminar') && { txt: 'Eliminar el registro', peligro: 1, hacer: () => eliminarHistorial(i) }]
  });

  listaDefinir('log', {
    cols: [
      { t: 'Impresa', v: f => lstFechaHora(f.timestamp) }, matricula, chofer('Chofer', 'operario'), { t: 'Empresa', v: f => f.empresa }, { t: 'Ruta', v: f => f.ruta },
      { t: 'Turno', v: f => lstTurno(f.turno) }, persona('Responsable', 'nombreResponsable'), { t: 'Nº usuario', v: f => f.numUsuario }
    ],
    datos: () => logCache,
    buscar: () => cargarLog(),
    vaciar: () => { logCache = []; },
    vacio: 'No hay órdenes impresas con estos filtros.',
    menu: (f, i) => [{ txt: 'Ver la orden de trabajo', hacer: () => verLogOrden(i) }, ficha(f), tienePermiso('registros_eliminar') && { txt: 'Eliminar el registro', peligro: 1, hacer: () => eliminarLog(i) }]
  });

  listaDefinir('reasignaciones', {
    cols: [
      { t: 'Registrada', v: f => lstFechaHora(f.timestamp) }, { t: 'Turno', v: f => lstTurno(f.turno) }, matricula, chofer('Chofer anterior', 'operario'),
      persona('Resp. entrega', 'resp_entrega'), persona('Resp. recibe', 'resp_recibe'), { t: 'Entrega', v: f => lstHora(f.hora_entrega) }, { t: 'Reasignación', v: f => lstHora(f.hora_reasignacion) }
    ],
    datos: () => reasigCache,
    buscar: () => cargarReasignaciones(),
    vaciar: () => { reasigCache = []; },
    vacio: 'No hay reasignaciones con estos filtros.',
    menu: (f, i) => [ficha(f), tienePermiso('registros_eliminar') && { txt: 'Eliminar el registro', peligro: 1, hacer: () => eliminarReasignacion(i) }]
  });

  const resuelta = f => String(f.estado || '').toUpperCase() === 'COMPLETADO';
  listaDefinir('incidencias', {
    cols: [
      { t: 'Registrada', v: f => lstFechaHora(f.timestamp) }, matricula, { t: 'Tipo', v: f => (MANT_TIPOS_INCID[f.tipo] || {}).txt || '' },
      { t: 'Descripción', v: f => f.descripcion, cls: 'lst-texto' }, persona('Registrada por', 'responsable'),
      { t: 'Estado', v: f => resuelta(f) ? 'Resuelta' : 'Pendiente', h: f => resuelta(f) ? lstPunto('ok', 'Resuelta') : lstPunto('aviso', 'Pendiente') }
    ],
    datos: () => incidenciasCache,
    buscar: () => cargarTabIncidencias(),
    vaciar: () => { incidenciasCache = []; },
    vacio: 'No hay incidencias con estos filtros.',
    menu: (f, i) => [
      resuelta(f) ? { txt: 'Ver cómo se resolvió', hacer: () => verResolucionIncidencia(i) } : { txt: 'Marcar como resuelta', hacer: () => resolverIncidencia(i) },
      ficha(f), tienePermiso('registros_eliminar') && { txt: 'Eliminar la incidencia', peligro: 1, hacer: () => eliminarIncidencia(i) }]
  });

  // «N/A» en AdBlue es que el vehículo no lleva
  const nivel = v => v === 'N/A' ? 'No lleva' : v === '' || v == null ? '' : v + '%';
  const niveles = c => f => { const a = nivel(f[c + '_antes']), d = resuelta(f) ? nivel(f[c + '_despues']) : ''; if (a !== 'No lleva' && resuelta(f) && f.repostado && f.repostado !== 'AMBOS' && f.repostado !== c.toUpperCase()) return ['No se echó', a].filter(Boolean).join(' · '); return a === 'No lleva' ? a : [a, d].filter(Boolean).join(' → '); };
  const cuantos = f => () => repostajesTodos.filter(f).length;   // de lo buscado, sea cual sea la pestaña
  listaDefinir('repostajes', {
    pestanaSuma: true,
    pestanas: [
      { t: 'Todos', filtro: { 'repo-tab-filtro-estado': '' } },
      { t: 'Pendientes de devolver', filtro: { 'repo-tab-filtro-estado': 'PENDIENTE' }, n: cuantos(f => !resuelta(f)), tipo: 'aviso' },
      { t: 'Completados', filtro: { 'repo-tab-filtro-estado': 'COMPLETADO' }, n: cuantos(f => resuelta(f) && !f.sin_repostar), tipo: 'ok' },
      { t: 'Sin repostar', filtro: { 'repo-tab-filtro-estado': 'SIN_REPOSTAR' }, n: cuantos(f => resuelta(f) && f.sin_repostar), tipo: 'gris' }
    ],
    cols: [
      { t: 'Fecha', v: f => lstFecha(f.fecha) }, matricula, chofer('Chofer', 'usuario_chofer'),
      { t: 'Tarjeta', v: f => f.num_tarjeta, h: f => esc(/^\d+$/.test(f.num_tarjeta || '') ? 'Tarjeta ' + f.num_tarjeta : f.num_tarjeta || ''), link: f => irATarjeta(f.num_tarjeta) },
      { t: 'Km', cls: 'lst-num', v: f => f.kilometraje ? Number(f.kilometraje).toLocaleString('es-ES') : '' },
      { t: 'Entrega', v: f => lstHora(f.hora_entrega) }, { t: 'Devolución', v: f => lstHora(f.hora_devolucion) },
      { t: 'Gasoil', v: niveles('gasoil') }, { t: 'AdBlue', v: niveles('adblue') },
      { t: 'Importe', cls: 'lst-num', v: f => f.ticket_importe === '' || f.ticket_importe == null ? '' : Number(f.ticket_importe).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' },
      { t: 'Nº ticket', v: f => f.sin_repostar ? f.motivo_sin_repostar || '' : f.ticket_ref, cls: 'lst-nom', tit: 1 },
      persona('Resp. entrega', 'resp_entrega'), persona('Resp. recibe', 'resp_recibe'),
      { t: 'Estado', v: f => !resuelta(f) ? 'Pendiente' : f.sin_repostar ? 'Sin repostar' : 'Completado',
        h: f => !resuelta(f) ? lstPunto('aviso', 'Pendiente') : f.sin_repostar ? lstPunto('gris', 'Sin repostar') : lstPunto('ok', 'Completado') }
    ],
    datos: () => repostajesCache,
    buscar: () => cargarTabRepostajes(),
    vaciar: () => { repostajesCache = repostajesTodos = []; },
    vacio: 'No hay repostajes con estos filtros.',
    menu: (f, i) => [
      !resuelta(f) && tienePermiso('gasoil_devolver') && { txt: esEfectivo(f.num_tarjeta) ? 'Completar el repostaje' : 'Devolver la tarjeta', hacer: () => abrirDevolucionDirecta(f) },
      !resuelta(f) && tienePermiso('gasoil_devolver') && { txt: esEfectivo(f.num_tarjeta) ? 'Marcar como sin repostar' : 'Devolver sin haber repostado', hacer: () => devolverSinRepostarDesdeTab(i) },
      { txt: 'Ver el justificante (PDF)', hacer: () => generarPDFRepostaje(i) },
      ficha(f), ultimos('repostajes', 'repo-tab', 'repo-tab-filtro-matricula', f, 'Este vehículo, los últimos 30 días'),
      tienePermiso('registros_eliminar') && { txt: 'Eliminar el repostaje', peligro: 1, hacer: () => eliminarRepostajeAdmin(i) }]
  });
})();

// Al devolver una tarjeta desde estas listas, que se vea el cambio
(function () {
  const orig = window.confirmarDevolucionDirecta;
  window.confirmarDevolucionDirecta = async function () {
    const r = await orig.apply(this, arguments);
    const activa = id => document.getElementById('tab-btn-' + id).classList.contains('active') && document.getElementById('modal-admin').classList.contains('open');
    if (activa('repostajes') && LISTAS.repostajes.buscado) cargarTabRepostajes();
    if (activa('tarjetas') && LISTAS.tarjetas.buscado) abrirAdminTarjetas();
    return r;
  };
})();
