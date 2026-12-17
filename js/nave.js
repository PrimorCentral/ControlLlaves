// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/nave.js — SELECTOR DE NAVE
//
// · En la cabecera, al lado del usuario, la nave que se está viendo. Al pulsarla se abre
//   una ventanita para elegir otra o todas. En el móvil, un desplegable en el menú lateral.
// · Al entrar sale la nave que el usuario tiene en su ficha. Si la cambia, se queda la que
//   elija hasta que cierre sesión.
// · Solo se ofrecen las naves que tiene permitidas («Naves que ve», js/permisos.js).
// · Todo lo que pregunta por navesVisibles(), gruposVisibles(), puedeVerNave() o
//   puedeVerVehiculo() la sigue: cuadrante, impresión, incidencias y listas del panel.
// ════════════════════════════════════════════════════════════════════════════
let _naveElegida = null;   // null = la de su ficha · '' = todas · 'GAITE'…

/** Naves entre las que puede elegir. */
function navesParaElegir() {
  const p = navesPermitidas(), todas = GRUPOS.map(g => String(g.nombre).toUpperCase());
  return p ? (todas.length ? todas.filter(n => p.includes(n)) : p) : todas;
}

/** La nave que está viendo, o '' si está viendo todas las que puede. */
function naveElegida() {
  if (!usuarioActual) return '';
  const ops = navesParaElegir();
  if (_naveElegida === '' && ops.length > 1) return '';
  const vale = n => n && (!ops.length || ops.includes(n));
  if (vale(_naveElegida)) return _naveElegida;
  const suya = String(usuarioActual.rol || '').trim().toUpperCase();
  return vale(suya) ? suya : ops.length === 1 ? ops[0] : '';
}

(function () {
  const svg = d => `<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const textoTodas = () => navesPermitidas() ? 'Todas mis naves' : 'Todas las naves';

  // ── Listas del panel que se rellenan al pulsar «Buscar»: si ya se buscó, se repite con la nave nueva ──
  const LISTAS = ['cargarHistorial', 'cargarLog', 'cargarReasignaciones', 'cargarTabIncidencias', 'cargarTabRepostajes'];
  const buscadas = new Set();
  LISTAS.forEach(f => {
    const orig = window[f];
    window[f] = function () { buscadas.add(f); return orig.apply(this, arguments); };
  });

  function elegir(n) {
    cerrar(true);
    if (n === naveElegida()) return;
    _naveElegida = n;
    _asigAñadiendo = null;      // por si tenía abierto el buscador de un vehículo que ya no sale
    renderTabla();
    actualizarBotonIncidenciasPendientes();
    if (document.getElementById('modal-incidencias-pendientes').classList.contains('open')) cargarIncidenciasPendientesModal();
    poblarSelectsMatricula();
    renderAdminStats();
    renderAdminVehiculos();
    renderAdminConductores();
    renderAdminAsignaciones();
    if (responsablesCache.length) renderAdminResponsables();
    if (document.getElementById('tab-btn-activos').classList.contains('active')) cargarUsuariosActivos();
    buscadas.forEach(f => window[f]());
  }

  // ── Ordenador: botón en la cabecera y ventanita ────────────────────────────
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.id = 'nave-boton';
  boton.setAttribute('aria-haspopup', 'menu');
  document.querySelector('#menu-cab [data-clave]').before(boton);
  // Siempre hecha y fuera de los div: al abrir solo cambia una clase (ver js/menu.js)
  const vent = document.createElement('aside');
  vent.id = 'nave-vent';
  vent.setAttribute('role', 'menu');
  vent.setAttribute('aria-label', 'Elige la nave');
  document.body.appendChild(vent);

  const abierta = () => vent.classList.contains('ver');
  function cerrar(foco) {
    if (!abierta()) return;
    vent.classList.remove('ver');
    pintar();
    if (foco) boton.focus({ preventScroll: true });
  }
  function abrir() {
    const ops = navesParaElegir(), actual = naveElegida(), suya = String(usuarioActual.rol || '').trim().toUpperCase();
    const cuenta = gs => {
      const v = gs.flatMap(g => g.vehiculos).filter(x => !x.archivado);
      return `${v.filter(x => String(getDato(x.matricula).operario || '').trim()).length} de ${v.length}`;
    };
    const fila = (n, txt, gs, cls) => `<button type="button" role="menuitemradio" aria-checked="${n === actual}" data-nave="${esc(n)}" class="${n === actual ? 'on ' : ''}${cls || ''}">
      <i aria-hidden="true">${n === actual ? '✓' : ''}</i><b>${esc(txt)}${n && n === suya ? '<em>La tuya</em>' : ''}</b><small>${cuenta(gs)}</small></button>`;
    const suyas = GRUPOS.filter(g => ops.includes(String(g.nombre).toUpperCase()));
    vent.innerHTML = '<h2>Elige la nave<small>asignados</small></h2>' +
      suyas.map(g => fila(String(g.nombre).toUpperCase(), g.nombre, [g])).join('') + fila('', textoTodas(), suyas, 'todas');
    const r = boton.getBoundingClientRect();
    vent.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + 'px';
    vent.classList.add('ver');
    pintar();
    (vent.querySelector('.on') || vent.querySelector('button')).focus({ preventScroll: true });
  }
  boton.onclick = () => { if (abierta()) cerrar(); else abrir(); };
  vent.onclick = e => { const b = e.target.closest('[data-nave]'); if (b) elegir(b.dataset.nave); };
  document.addEventListener('pointerdown', e => { if (abierta() && !vent.contains(e.target) && !boton.contains(e.target)) cerrar(); }, true);
  document.addEventListener('keydown', e => {
    if (!abierta()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(true); }
    else if (e.key === 'Tab') cerrar(true);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const ops = [...vent.querySelectorAll('button')], i = ops.indexOf(document.activeElement);
      e.preventDefault();
      ops[(i + (e.key === 'ArrowDown' ? 1 : -1) + ops.length) % ops.length].focus();
    }
  }, true);
  window.addEventListener('resize', () => cerrar());

  // ── Móvil: desplegable en la tarjeta del turno ─────────────────────────────
  const movil = document.createElement('select');
  movil.id = 'nave-movil';
  movil.setAttribute('aria-label', 'Nave');
  movil.onchange = () => elegir(movil.value);
  document.querySelector('#sb-turno-info .turno-btns').after(movil);

  function pintar() {
    const n = naveElegida(), ops = usuarioActual ? navesParaElegir() : [], varias = ops.length > 1;
    const html = `<span>${n ? `<s>Nave </s>${esc(n)}` : textoTodas().replace(/ .*/, '<s>$&</s>')}</span>` + svg('M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6') + (varias ? svg('M6 9l6 6 6-6') : '');
    if (boton._html !== html) { boton._html = html; boton.innerHTML = html; }
    if (boton.disabled === varias) boton.disabled = !varias;
    const oculto = !usuarioActual || !ops.length;
    if (boton.hidden !== oculto) boton.hidden = oculto;
    const t = varias ? 'Cambiar de nave' : 'Nave';
    if (boton.title !== t) boton.title = t;
    boton.classList.toggle('ab', abierta());
    boton.setAttribute('aria-expanded', abierta());
    const op = ops.map(x => `<option value="${esc(x)}">Nave ${esc(x)}</option>`).join('') + (varias ? `<option value="">${textoTodas()}</option>` : '');
    if (movil._html !== op) { movil._html = op; movil.innerHTML = op; }
    if (movil.value !== n) movil.value = n;
    if (movil.disabled === varias) movil.disabled = !varias;
  }

  const aplicar = window.aplicarPermisosUI;
  window.aplicarPermisosUI = function () {
    if (!usuarioActual) _naveElegida = null;   // al salir: el siguiente empieza en la suya
    aplicar();
    if (!usuarioActual) cerrar();
    pintar();
  };
  // Las naves llegan con la flota, después de entrar
  const tabla = window.renderTabla;
  window.renderTabla = function () { const r = tabla.apply(this, arguments); pintar(); return r; };
  pintar();
})();
