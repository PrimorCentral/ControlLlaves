// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/incidencias-lista.js — Incidencias (activas y resueltas) como lista
// ════════════════════════════════════════════════════════════════════════════
// La pantalla de Incidencias se ve como las demás listas (css/listas.css): filtros arriba,
// tabla con su barra y el botón ☰ de cada fila con lo que se puede hacer.
// La carga sigue en js/llaves-repostaje.js (cargarIncidenciasPendientesModal): aquí se
// cambia cómo se pinta (renderListaIncidenciasPendientes) y el «Resolver», que pasa a
// una ventanita (con los mismos campos, así confirmarResolverModal sigue igual).
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const $ = id => document.getElementById(id);
  let _vista = null;   // { filas, modoResueltas, averias, fotos, ordenes } de la última carga

  const PEST = ['', 'sin', 'taller'];   // pestañas de encima de la tabla = valores del filtro «Estado»
  const TIPOS = () => (typeof MANT_TIPOS_INCID !== 'undefined' ? MANT_TIPOS_INCID : {});
  const enTaller = f => _vista && (_vista.averias[f.id] || {}).estado === 'en_taller';
  const diasDe = f => { const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(f.fecha + 'T00:00:00')) / 864e5); return isNaN(d) ? null : d; };

  // ── Filtros: «Ver» activas/resueltas, tipo y estado ─────────────────────────
  function aplicarVer() {
    const res = $('incid-pend-ver').value === 'resueltas';
    incidPendModalState.verResueltas = res;
    $('incid-pend-estado-lbl').hidden = res;
  }
  addEventListener('load', () => {
    const cargar = window.cargarIncidenciasPendientesModal;
    window.cargarIncidenciasPendientesModal = function (...a) { aplicarVer(); return cargar.apply(this, a); };
    const abrir = window.abrirModalIncidenciasPendientes;
    window.abrirModalIncidenciasPendientes = function (...a) {
      $('incid-pend-ver').value = 'activas'; $('incid-pend-tipo').value = ''; $('incid-pend-estado').value = '';
      return abrir.apply(this, a);
    };
    const limpiar = window.limpiarFiltroIncidenciasPendientesModal;
    window.limpiarFiltroIncidenciasPendientesModal = function (...a) {
      $('incid-pend-tipo').value = ''; $('incid-pend-estado').value = '';
      return limpiar.apply(this, a);
    };
    // El botón antiguo «Ver incidencias resueltas» (otras partes lo pueden llamar)
    const alternar = window.toggleIncidenciasResueltasModal;
    window.toggleIncidenciasResueltasModal = function () {
      $('incid-pend-ver').value = incidPendModalState.verResueltas ? 'activas' : 'resueltas';
      return window.cargarIncidenciasPendientesModal();
    };
    void alternar;
  });
  ['incid-pend-ver', 'incid-pend-tipo', 'incid-pend-estado'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('change', () => id === 'incid-pend-ver' ? window.cargarIncidenciasPendientesModal() : pintar());
  });

  // ── Pintar ───────────────────────────────────────────────────────────────
  window.renderListaIncidenciasPendientes = function (filas, modoResueltas, averiasMap, fotosMap, ordenesMap) {
    filas.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    incidPendModalFilas = filas;
    incidPendModalAverias = averiasMap || {};
    _vista = { filas, modoResueltas, averias: averiasMap || {}, fotos: fotosMap || {}, ordenes: ordenesMap || {} };
    const subt = $('incid-pend-subtitulo');
    if (subt) subt.textContent = `${filas.length} incidencia${filas.length === 1 ? '' : 's'} ${modoResueltas ? 'resuelta' : 'activa'}${filas.length === 1 ? '' : 's'}`;
    const btnImpr = $('btn-imprimir-incid');
    if (btnImpr) btnImpr.style.display = modoResueltas || !filas.length ? 'none' : '';
    pintar();
  };

  function filasVisibles() {
    if (!_vista) return [];
    const tipo = $('incid-pend-tipo').value, est = _vista.modoResueltas ? '' : $('incid-pend-estado').value;
    return _vista.filas.map((f, i) => ({ f, i })).filter(({ f }) =>
      (!tipo || (tipo === 'sin' ? !f.tipo : f.tipo === tipo)) &&
      (!est || (est === 'taller') === !!enTaller(f)));
  }

  function columnas() {
    const T = TIPOS(), res = _vista.modoResueltas;
    const veh = f => buscarVehiculoPorMatricula(f.matricula);
    const fecha = v => { try { return new Date(String(v).substring(0, 10) + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (e) { return v || ''; } };
    const mat = f => irAVehiculo(f.matricula) ? `<button type="button" class="lst-link" data-ficha>${esc(f.matricula)}</button>` : esc(f.matricula || '—');
    const tipo = f => {
      const av = _vista.averias[f.id], t = T[f.tipo];
      const est = { abierta: 'Abierta', en_taller: 'En taller', reparada: 'Reparada' };
      if (av) return `<span class="inc-pill av-${esc(av.estado)}">Avería · ${est[av.estado] || 'Abierta'}</span>`;
      return t ? `<span class="inc-pill">${esc(t.txt)}</span>` : '<span class="an-cero">Incidencia</span>';
    };
    const antig = f => {
      const d = diasDe(f);
      if (d == null) return '';
      const cls = d <= 0 ? 'ok' : d <= 3 ? 'aviso' : 'mal';
      return `<span class="inc-dias ${cls}">${d <= 0 ? 'Hoy' : `Hace ${d} día${d === 1 ? '' : 's'}`}</span>`;
    };
    const fotos = f => (_vista.fotos[f.id] || []).length;
    const cols = [
      ['Fecha', f => fecha(f.fecha)],
      !res && ['Antigüedad', antig],
      ['Matrícula', mat],
      ['Tipo vehículo', f => esc((veh(f) || {}).tipo || '')],
      ['Nave', f => esc(veh(f) ? _registroGrupoActual(f.matricula) || '' : '')],
      ['Propiedad', f => esc(_incidPropiedad(veh(f)) || '')],
      ['Incidencia', tipo],
      ['Descripción', f => esc(f.descripcion || '—') + (fotos(f) ? ` <button type="button" class="inc-fotos" data-fotos title="Ver las fotos">📷 ${fotos(f)}</button>` : ''), 'lst-largo inc-desc'],
      !res && ['Taller', f => { const av = _vista.averias[f.id]; return av && av.estado === 'en_taller' ? esc(av.taller || 'Sin indicar') : ''; }, 'lst-nom'],
      !res && ['En taller desde', f => esc(mantEnTallerDesde(_vista.averias[f.id]))],   // js/mantenimiento.js
      ['Registrada por', f => esc(f.responsable || '—'), 'lst-nom'],
      !res && ['Estado', f => enTaller(f) ? lstPunto('aviso', 'En reparación') : lstPunto('mal', 'Sin gestionar')],
      res && ['Resuelta', f => {
        const rev = f.tipo === 'accidente' && f.resolucion === 'revisado';
        return `${esc(rev ? 'Revisado (sin reparar)' : f.tipo === 'accidente' ? 'Reparado' : 'Resuelta')} · ${esc(fecha(f.fecha_resolucion))}<small class="inc-sub">${esc(f.resuelto_por || '—')}</small>`;
      }, 'lst-nom'],
      res && ['Comentario', f => esc(f.comentario_resolucion || ''), 'lst-largo']
    ];
    return cols.filter(Boolean);
  }

  function pintar() {
    const lista = $('incidencias-pendientes-lista');
    if (!lista || !_vista) return;
    const res = _vista.modoResueltas, vis = filasVisibles(), cols = columnas();
    const sin = _vista.filas.filter(f => !enTaller(f)).length, taller = _vista.filas.length - sin;
    const est = $('incid-pend-estado').value;
    const pestanas = res ? '' : `<div class="an-tabs" role="tablist">${lstPestanasHtml([
      { t: 'Todas' }, { t: 'Sin gestionar', n: sin }, { t: 'En reparación', n: taller, tipo: 'aviso' }], PEST.indexOf(est))}</div>`;
    const foco = lista.contains(document.activeElement) && document.activeElement.dataset.pest;
    const vacio = _vista.filas.length
      ? 'Ninguna coincide con los filtros.'
      : res ? 'No hay incidencias resueltas con estos filtros.' : 'No hay incidencias activas. ✓';
    lista.innerHTML = `${pestanas}<div class="lst-caja">
      <div class="lst-barra">
        <h2>${res ? 'Incidencias resueltas' : 'Incidencias activas'}</h2>
        <span class="lst-hueco"></span>
        ${!res && _vista.filas.length && tienePermiso('inc_imprimir') ? '<button type="button" class="lst-acc" data-imprimir>Imprimir</button>' : ''}
        <input type="search" class="lst-q" id="inc-q" placeholder="Buscar en la lista…" aria-label="Buscar en la lista" autocomplete="off">
        <span class="lst-total" role="status" id="inc-total"></span>
      </div>
      <div class="lst-tabla"><table>
        <thead><tr><th class="lst-m"><span class="adm-sr">Menú</span></th>${cols.map(([t, , c]) => `<th${c ? ` class="${c}"` : ''}>${t}</th>`).join('')}</tr></thead>
        <tbody>${vis.length ? vis.map(({ f, i }) => `<tr data-i="${i}" class="${!res && diasDe(f) > 3 ? 'inc-vieja' : ''}"><td class="lst-m"><button type="button" class="lst-menu" aria-label="Menú de la fila" aria-haspopup="menu"><i></i><i></i><i></i></button></td>${cols.map(([, h, c]) => `<td${c ? ` class="${c}"` : ''}>${h(f)}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${cols.length + 1}" class="lst-vacio">${vacio}</td></tr>`}</tbody>
      </table></div></div>`;
    lista.style.overflowY = 'hidden';
    filtrarTexto();
    if (foco) { const t = lista.querySelector(`[data-pest="${foco}"]`); if (t) t.focus({ preventScroll: true }); }
  }
  function filtrarTexto() {
    const q = $('inc-q'), tot = $('inc-total');
    if (!q) return;
    const pal = _lstNorm(q.value).split(/\s+/).filter(Boolean);
    let n = 0, total = 0;
    document.querySelectorAll('#incidencias-pendientes-lista tbody tr[data-i]').forEach(tr => {
      total++;
      const ok = !pal.length || pal.every(p => _lstNorm(tr.textContent).includes(p));
      tr.hidden = !ok;
      if (ok) n++;
    });
    tot.innerHTML = n === total ? `Total <b>${total}</b>` : `<b>${n}</b> de ${total}`;
  }

  // ── Menú de cada fila ────────────────────────────────────────────────────
  function opciones(f, i) {
    const av = _vista.averias[f.id], res = _vista.modoResueltas, v = buscarVehiculoPorMatricula(f.matricula);
    const ops = [];
    const ficha = irAVehiculo(f.matricula);
    if (!res) {
      if (tienePermiso('inc_resolver')) ops.push({ txt: f.tipo === 'accidente' ? 'Resolver (revisado o reparado)' : 'Resolver la incidencia', ico: 'ok', hacer: () => abrirResolver(i) });
      if (!av && f.id && typeof mantPasarIncidenciaAAveria === 'function' && tienePermiso('inc_registrar')) ops.push({ txt: 'Pasar a avería', ico: 'editar', hacer: () => mantPasarIncidenciaAAveria(f) });
      // Al taller se puede llevar esté o no bloqueado: hay averías con las que se sigue circulando
      const ord = _vista.ordenes[f.matricula] || {};
      if (av && av.estado === 'en_taller') {
        if (ord.traslado && tienePermiso('orden_reimprimir')) ops.push({ txt: 'Reimprimir la orden de traslado', ico: 'pdf', hacer: () => reimprimirOrdenTaller(f.matricula, false) });
        if (ord.recogida) { if (tienePermiso('orden_reimprimir')) ops.push({ txt: 'Reimprimir la orden de recogida', ico: 'pdf', hacer: () => reimprimirOrdenTaller(f.matricula, true) }); }
        else if (v && tienePermiso('orden_recogida')) ops.push({ txt: 'Orden de recogida', ico: 'pdf', hacer: () => abrirOrdenTraslado(f.matricula, false, av.id) });
      } else if (av && av.estado === 'abierta') {
        if (v && tienePermiso('orden_traslado')) ops.push({ txt: 'Orden de traslado al taller', ico: 'pdf', hacer: () => abrirOrdenTraslado(f.matricula, true, av.id) });
        if (tienePermiso('ficha_mant')) ops.push({ txt: 'Pasar a taller sin sacar la orden', ico: 'cambiar', hacer: () => mantAveriaEnTaller(f.matricula, av.id) });
      }
    }
    if ((_vista.fotos[f.id] || []).length) ops.push({ txt: 'Ver las fotos del accidente', ico: 'ver', hacer: () => verFotos(f) });
    if (av && ficha) ops.push({ txt: 'Ver la avería en la ficha', ico: 'ver', hacer: () => { abrirFichaVehiculo(f.matricula); fichaTabSwitch('averias'); } });
    if (ficha) ops.push({ txt: 'Ver la ficha del vehículo', hacer: ficha });
    ops.push({ txt: `Ver solo las de ${f.matricula}`, ico: 'coche', hacer: () => { $('incid-pend-filtro-matricula').value = f.matricula; window.cargarIncidenciasPendientesModal(); } });
    return ops;
  }
  function verFotos(f) {
    const fotos = _vista.fotos[f.id] || [];
    if (!fotos.length) return;
    abrirVisorDoc(fotos[0].ref, fotos[0].nombre || '', 'imagen');
  }

  // ── Resolver: ventanita con el comentario (mismos ids que antes) ─────────
  function cerrarResolver() { const m = $('inc-resolver'); if (m) m.remove(); }
  function abrirResolver(i) {
    cerrarResolver();
    const f = _vista.filas[i];
    if (!f) return;
    const av = _vista.averias[f.id], acc = f.tipo === 'accidente' && !(av && av.estado !== 'reparada');
    const m = document.createElement('div');
    m.id = 'inc-resolver';
    m.className = 'af-modal';
    m.innerHTML = `<div class="af-modal-caja" role="dialog" aria-modal="true" aria-labelledby="inc-res-t" id="form-resolver-${i}">
      <h3 id="inc-res-t">${f.tipo === 'accidente' ? 'Resolver el accidente' : 'Resolver la incidencia'}</h3>
      <dl class="af-modal-datos"><dt>Vehículo</dt><dd>${esc(f.matricula)}</dd><dt>Fecha</dt><dd>${esc(lstFecha(f.fecha))}</dd>
        <dt>Descripción</dt><dd>${esc(f.descripcion || '—')}</dd></dl>
      ${av && av.estado !== 'reparada' ? '<p class="af-modal-txt inc-aviso-av">La avería enlazada se marcará también como reparada en Mantenimiento, con este comentario.</p>' : ''}
      <label class="af-modal-campo">Comentario (opcional)<textarea id="comentario-resolver-${i}" rows="3" placeholder="Qué se ha hecho…"></textarea></label>
      <div class="af-modal-pie">
        <button type="button" class="lst-btn" data-cancelar>Cancelar</button>
        ${acc ? `<button type="button" class="lst-btn" data-res="revisado" title="Se ha revisado y no se va a reparar">Revisado (sin reparar)</button>
                 <button type="button" class="lst-btn pri inc-ok" data-res="reparado">Reparado</button>`
              : `<button type="button" class="lst-btn pri inc-ok" data-res="${f.tipo === 'accidente' ? 'reparado' : ''}">Resolver</button>`}
      </div></div>`;
    document.body.appendChild(m);
    $(`comentario-resolver-${i}`).focus();
    m.querySelector('[data-cancelar]').onclick = cerrarResolver;
    m.querySelectorAll('[data-res]').forEach(b => { b.onclick = async () => {
      await confirmarResolverModal(i, b.dataset.res || undefined);
      // Si salió bien, los botones se quedan desactivados; si falló, se vuelven a activar y la ventana sigue
      if ([...m.querySelectorAll('[data-res]')].some(x => x.disabled)) cerrarResolver();
    }; });
    m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarResolver(); } });
  }
  // Por si algo llama todavía a los de antes
  window.mostrarFormResolverModal = abrirResolver;
  window.ocultarFormResolverModal = cerrarResolver;

  // ── Clics en la lista ────────────────────────────────────────────────────
  const lista = $('incidencias-pendientes-lista');
  if (lista) {
    lista.addEventListener('input', e => { if (e.target.id === 'inc-q') filtrarTexto(); });
    lista.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !_vista) return;
      if (b.dataset.pest) { $('incid-pend-estado').value = PEST[+b.dataset.pest]; pintar(); return; }
      if ('imprimir' in b.dataset) { imprimirIncidenciasActivas(); return; }
      const tr = b.closest('tr[data-i]');
      if (!tr) return;
      const f = _vista.filas[+tr.dataset.i];
      if (b.classList.contains('lst-menu')) { abrirMenu(b, tr, opciones(f, +tr.dataset.i)); return; }
      if ('ficha' in b.dataset) { const ir = irAVehiculo(f.matricula); if (ir) ir(); return; }
      if ('fotos' in b.dataset) verFotos(f);
    });
  }
})();
