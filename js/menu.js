// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/menu.js — BARRA DE ICONOS Y CABECERA (ordenador)
//
// · A la izquierda, una barra de iconos: Cuadrante e Incidencias se abren
//   directamente; Flota, Personal, Registros y Configuración abren un submenú al pasar el ratón
//   (o al pulsar, en pantallas táctiles y con el teclado).
// · Arriba, una cabecera con el turno, la fecha, los asignados, la hora, el usuario y su nave (js/nave.js).
// · Cada uno ve solo lo que sus permisos le dejan (js/permisos.js). Si en un grupo
//   solo puede abrir una cosa, el botón la abre sin submenú.
// · Debajo del menú, Recargar e Imprimir.
// · Las secciones son las pestañas de siempre (#modal-admin), que en el ordenador
//   se ven como una página al lado de la barra (css/menu.css). Incidencias activas, igual.
// · En el móvil (768 px o menos) no sale nada de esto: sigue la barra lateral.
//   Por eso la barra lateral no se quita, solo se esconde: la cabecera copia de
//   ella los datos (turno, fecha, reloj…) y le pasa los cambios.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const ICONOS = {
    cuadrante: 'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11', activas: 'M12 3l9 16H3zM12 10v4M12 17h.01',
    flota: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01', personal: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    registros: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4', analisis: 'M4 20V10M10 20V4M16 20v-7M22 20H2', admin: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    incidencias: 'M5 3h10l4 4v14H5zM15 3v4h4M12 10v5M12 18h.01',
    recargar: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6', imprimir: 'M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z',
    clave: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM10.8 12.2 20 3M16 7l3 3', salir: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0'
  };
  const svg = (d, t) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true">${d.startsWith('<') ? d : `<path d="${d}"/>`}</svg>`;
  // Los iconos de las pestañas se cogen del panel, para no tenerlos dos veces
  const icono = (k, t) => {
    if (ICONOS[k]) return svg(ICONOS[k], t);
    const s = document.querySelector('#tab-btn-' + k + ' svg');
    return svg(s ? s.innerHTML : '', t);
  };

  const MENU = [
    { id: 'cuadrante', txt: 'Cuadrante' },
    { id: 'activas', txt: 'Incidencias' },
    { id: 'flota', txt: 'Flota', sub: [['vehiculos', 'Vehículos'], ['talleres', 'Talleres']] },
    { id: 'personal', txt: 'Personal', sub: [['conductores', 'Conductores'], ['sociedades', 'Sociedades'], ['asignaciones', 'Choferes habituales y turnos']] },
    { id: 'registros', txt: 'Registros', sub: [['historial', 'Historial del cuadrante'], ['log', 'Órdenes de trabajo impresas'],
      ['reasignaciones', 'Reasignaciones'], ['incidencias', 'Todas las incidencias'], ['repostajes', 'Repostajes']] },
    { id: 'analisis', txt: 'Análisis', sub: [['anrepostajes', 'Repostajes'], ['anincidencias', 'Incidencias'], ['anfactura', 'Factura del gasoil'], ['anacciones', 'Historial de acciones']] },
    { id: 'admin', txt: 'Config', titulo: 'Configuración', sub: [['responsables', 'Usuarios y permisos'], ['activos', 'Usuarios conectados'], ['tarjetas', 'Tarjetas gasoil'], ['config', 'Ajustes generales']] }
  ];
  const permitidas = g => g.sub.filter(([t]) => tienePermiso(...PERMISOS_PESTANAS[t]));
  const $ = id => document.getElementById(id);
  const panel = $('modal-admin');

  // ── Estructura ─────────────────────────────────────────────────────────────
  const rail = document.createElement('nav');
  rail.id = 'menu-rail';
  rail.setAttribute('aria-label', 'Menú principal');
  const cab = document.createElement('header');
  cab.id = 'menu-cab';
  cab.innerHTML = `
    <div class="mc-tit"><span data-grupo></span><strong data-tit></strong></div>
    <div class="mc-cuad">
      <div class="mc-turnos" role="group" aria-label="Turno"><button type="button" data-turno-cab="MANANA">☀️ Mañana</button><button type="button" data-turno-cab="TARDE">🌆 Tarde</button></div>
      <label class="mc-fecha"><span data-dia></span><input type="date" aria-label="Fecha del cuadrante"></label>
      <span class="mc-asig"><b data-asig>0</b> asignados de <b data-total>0</b></span>
    </div>
    <span class="mc-hueco"></span>
    <span class="mc-hora" data-hora></span>
    <div class="mc-usu">
      <span class="mc-num"><strong data-usu></strong>${icono('personal', 15)}</span>
      <button type="button" data-clave title="Cambiar mi clave" aria-label="Cambiar mi clave">${icono('clave', 16)}</button>
      <button type="button" data-salir title="Cerrar sesión" aria-label="Cerrar sesión">${icono('salir', 16)}</button>
    </div>`;
  document.body.insertBefore(rail, document.body.firstChild);
  // El aviso «tu sesión va a caducar» está escrito dentro de la barra lateral: escondida ella, no se vería
  document.body.appendChild($('modal-sesion-expira'));
  // Los submenús están siempre hechos y al abrir solo cambia una clase. Crear un div o tocar un
  // style en ese momento obligaría al navegador a repasar todo el cuadrante (por las reglas
  // :has() de css/rendimiento.css) y el menú se abriría con retraso.
  const caja = document.createElement('aside');
  caja.id = 'menu-subs';
  document.body.appendChild(caja);
  const main = document.querySelector('.main');
  main.insertBefore(cab, main.firstChild);
  const c = s => cab.querySelector(s);

  // ── Barra de iconos ────────────────────────────────────────────────────────
  let abierto = null;   // { id, el } del submenú abierto
  let reloj = 0;        // espera antes de abrir o cerrar al mover el ratón

  // Incidencias activas se ve como una página más (en el móvil sigue siendo una ventana)
  const incid = $('modal-incidencias-pendientes');
  const enIncid = () => incid.classList.contains('open');

  function seccionActual() {
    if (enIncid() && esOrdenador()) return 'activas';
    if (!panel.classList.contains('open')) return 'cuadrante';
    const t = panel.querySelector('.admin-tab.active');
    return t ? t.id.replace('tab-btn-', '') : '';
  }
  const grupoDe = sec => MENU.find(g => g.sub ? g.sub.some(([t]) => t === sec) : g.id === sec);

  // Recargar e Imprimir, debajo del menú: lo que se esté viendo, el cuadrante o las incidencias
  function accionesRail(sec) {
    if (!usuarioActual || (sec !== 'cuadrante' && sec !== 'activas')) return '';
    const que = sec === 'activas' ? 'la lista de incidencias' : 'el cuadrante';
    const b = (a, txt) => `<button type="button" class="mr-btn" data-accion-rail="${a}" title="${txt} ${que}">${icono(a, 18)}<span>${txt}</span></button>`;
    return '<hr>' + b('recargar', 'Recargar') + ((sec === 'activas' ? tienePermiso('inc_imprimir') && $('btn-imprimir-incid').style.display !== 'none' : tienePermiso('imprimir_cuadrante')) ? b('imprimir', 'Imprimir') : '');
  }
  function accionRail(a) {
    const inc = seccionActual() === 'activas';
    if (a === 'recargar') { if (inc) cargarIncidenciasPendientesModal(); else cargarCuadrante(); }
    else if (inc) imprimirIncidenciasActivas(); else imprimirCuadrante();
  }

  function pintarRail() {
    const actual = seccionActual(), grupo = grupoDe(actual);
    const num = (/\d+/.exec(($('btn-incidencias-pendientes') || {}).textContent || '') || [''])[0];
    const html = `<button type="button" class="mr-logo" data-acerca title="Acerca de" aria-label="Acerca de">🚛</button>` +
      (usuarioActual ? MENU.filter(g => !g.sub || permitidas(g).length) : []).map(g => {
        const varios = g.sub && permitidas(g).length > 0;
        return `<button type="button" class="mr-btn${grupo === g ? ' on' : ''}" data-menu="${g.id}"${grupo === g ? ' aria-current="page"' : ''}${
          varios ? ' aria-haspopup="true" aria-expanded="false"' : ''}>${icono(g.id, 18)}<span>${g.txt}</span>${
          g.id === 'activas' && num ? `<i title="${num} activas">${num}</i>` : ''}</button>`;
      }).join('') + accionesRail(actual) + '<span class="mr-hueco"></span><img src="logo-fondo.jpg" alt="Primor">';
    if (rail._html !== html) { rail._html = html; prepararSubs(); const foco = rail.contains(document.activeElement) && document.activeElement.dataset.menu; rail.innerHTML = html; if (foco) { const b = rail.querySelector(`[data-menu="${foco}"]`); if (b) b.focus(); } }
    // El submenú abierto se marca aparte: rehacer los botones con el ratón encima podría perder un clic
    rail.querySelectorAll('[aria-haspopup]').forEach(b => {
      const ab = !!abierto && abierto.id === b.dataset.menu;
      b.classList.toggle('ab', ab);
      b.setAttribute('aria-expanded', ab);
    });
    const esCuad = actual === 'cuadrante';
    cab.classList.toggle('en-cuadrante', esCuad);
    poner('[data-grupo]', grupo && grupo.sub ? (grupo.titulo || grupo.txt) : '');
    poner('[data-tit]', esCuad ? 'Cuadrante' : actual === 'activas' ? (incidPendModalState.verResueltas ? 'Incidencias resueltas' : 'Incidencias activas') : ((grupo && grupo.sub && grupo.sub.find(([t]) => t === actual)) || ['', ''])[1]);
  }

  function cerrarSub(devolverFoco) {
    clearTimeout(reloj);
    if (!abierto) return;
    const id = abierto.id;
    abierto.el.classList.remove('ver');
    abierto = null;
    pintarRail();
    if (devolverFoco) { const b = rail.querySelector(`[data-menu="${id}"]`); if (b) b.focus(); }
  }

  function prepararSubs() {
    const html = (usuarioActual ? MENU : []).filter(g => g.sub && permitidas(g).length > 0).map(g =>
      `<section class="menu-sub" data-sub="${g.id}" role="menu" aria-label="${g.titulo || g.txt}"><h2>${g.titulo || g.txt}</h2>` + permitidas(g).map(([t, txt]) =>
        `<button type="button" role="menuitem" data-ir="${t}">${icono(t, 17)}<span>${txt}</span></button>`).join('') + '</section>').join('');
    if (caja._html === html) return;
    caja._html = html;
    caja.innerHTML = html;
    caja.querySelectorAll('.menu-sub').forEach(el => {
      el.addEventListener('pointerenter', () => clearTimeout(reloj));
      el.addEventListener('pointerleave', salirConRaton);
    });
  }

  // A la altura de su botón, sin salirse por abajo. Solo se escribe si ha cambiado
  function colocarSub(el, boton) {
    const y = Math.max(0, Math.min(Math.round(boton.getBoundingClientRect().top), window.innerHeight - el.offsetHeight - 8)) + 'px';
    if (el.style.top !== y) el.style.top = y;
  }
  function colocarSubs() {
    caja.querySelectorAll('.menu-sub').forEach(el => {
      const b = rail.querySelector(`[data-menu="${el.dataset.sub}"]`);
      if (b && esOrdenador()) colocarSub(el, b);
    });
  }

  function abrirSub(g, boton, conTeclado) {
    const actual = seccionActual(), el = caja.querySelector(`[data-sub="${g.id}"]`);
    if (!el) return;
    el.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.ir === actual));
    colocarSub(el, boton);
    el.classList.add('ver');
    abierto = { id: g.id, el };
    pintarRail();
    // Con el ratón no se mueve el foco: podría estar escribiendo en el cuadrante
    if (conTeclado) el.querySelector('button').focus({ preventScroll: true });
  }

  // ── Con el ratón: se abre al pasar por encima y se quita al salir ──────────
  // Es inmediato. Solo se espera un poco si el ratón va hacia la derecha, camino del
  // submenú abierto, para que no se cambie al rozar el botón de al lado.
  function salirConRaton(e) {
    if (e.pointerType !== 'mouse') return;
    clearTimeout(reloj);
    reloj = setTimeout(() => cerrarSub(), 80);
  }
  rail.addEventListener('pointerleave', e => { antes = null; salirConRaton(e); });
  let antes = null, haciaSub = false;
  rail.addEventListener('pointermove', e => {
    if (antes && (e.clientX !== antes.x || e.clientY !== antes.y)) haciaSub = e.clientX - antes.x > Math.abs(e.clientY - antes.y) * 0.4;
    antes = { x: e.clientX, y: e.clientY };
  }, true);
  rail.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    clearTimeout(reloj);
    const b = e.target.closest('button');
    const g = b && MENU.find(x => x.id === b.dataset.menu);
    if (g && abierto && abierto.id === g.id) return;
    const abre = g && g.sub && permitidas(g).length > 0;
    if (!abre && !abierto) return;
    const cambiar = () => {
      cerrarSub();
      const boton = abre && rail.querySelector(`[data-menu="${g.id}"]`);
      if (boton) abrirSub(g, boton);
    };
    if (antes) haciaSub = e.clientX - antes.x > Math.abs(e.clientY - antes.y) * 0.4;
    if (abierto && haciaSub) reloj = setTimeout(cambiar, 120); else cambiar();
  });

  async function ir(sec) {
    cerrarSub();
    if (sec === 'activas') { if (seccionActual() !== 'activas') abrirModalIncidenciasPendientes(); return; }
    cerrarModalIncidenciasPendientes();
    if (sec === 'cuadrante') { if (panel.classList.contains('open')) cerrarAdmin(); return; }
    // Configuración: hay que saber antes si tiene contraseña; si no, entraría sin pedirla
    if (sec === 'config') await cargarConfigHashRemoto();
    if (!panel.classList.contains('open')) abrirAdmin();
    if (sec === 'config') abrirLoginConfig(); else cambiarTab(sec);
  }

  // Si se cancela la contraseña de Configuración sin estar en otra sección, se vuelve al cuadrante
  const cerrarLoginOrig = window.cerrarLoginConfig;
  window.cerrarLoginConfig = function () {
    cerrarLoginOrig.apply(this, arguments);
    if (esOrdenador() && !_configDesbloqueado && panel.classList.contains('open') && !seccionActual()) cerrarAdmin();
  };
  const esOrdenador = () => getComputedStyle(rail).display !== 'none';

  rail.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('acerca' in b.dataset) { cerrarSub(); if (window.mostrarModalAcercaDe) mostrarModalAcercaDe(); return; }
    if (b.dataset.accionRail) { cerrarSub(); accionRail(b.dataset.accionRail); return; }
    const g = MENU.find(x => x.id === b.dataset.menu);
    if (!g.sub) { ir(g.id); return; }
    const eraEste = abierto && abierto.id === g.id, ops = permitidas(g);
    if (eraEste && e.pointerType === 'mouse') return;   // ya lo abrió el ratón al pasar: el clic no lo quita
    cerrarSub();
    if (ops.length === 1) ir(ops[0][0]);
    else if (!eraEste) abrirSub(g, rail.querySelector(`[data-menu="${g.id}"]`), e.detail === 0);
  });
  document.addEventListener('click', e => {
    if (!abierto || rail.contains(e.target)) return;
    const b = abierto.el.contains(e.target) && e.target.closest('[data-ir]');
    if (b) ir(b.dataset.ir); else if (!abierto.el.contains(e.target)) cerrarSub();
  }, true);
  document.addEventListener('keydown', e => {
    if (!abierto) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarSub(true); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (abierto.el.contains(document.activeElement) || rail.contains(document.activeElement))) {
      const ops = [...abierto.el.querySelectorAll('button')], i = ops.indexOf(document.activeElement);
      e.preventDefault();
      ops[(i + (e.key === 'ArrowDown' ? 1 : -1) + ops.length) % ops.length].focus();
    }
  }, true);
  window.addEventListener('resize', () => { cerrarSub(); colocarSubs(); });

  // ── Cabecera: copia lo que la barra lateral ya calcula ─────────────────────
  function poner(sel, txt) { const el = c(sel); if (el.textContent !== txt) el.textContent = txt; }
  const texto = id => (($(id) || {}).textContent || '').trim();

  function pintarCabecera() {
    document.querySelectorAll('.sidebar .turno-btn').forEach(o => {
      const b = c(`[data-turno-cab="${o.dataset.turno}"]`);
      b.classList.toggle('on', o.classList.contains('active'));
      b.setAttribute('aria-pressed', o.classList.contains('active'));
      if (b.style.opacity !== o.style.opacity) b.style.opacity = o.style.opacity;
      if (b.title !== o.title) b.title = o.title;
    });
    const f = c('.mc-fecha input');
    if (document.activeElement !== f && f.value !== fechaActual) f.value = fechaActual || '';
    const dia = fechaActual ? new Date(fechaActual + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' }) : '';
    poner('[data-dia]', dia.charAt(0).toUpperCase() + dia.slice(1));
    poner('[data-asig]', texto('stat-asignados')); poner('[data-total]', texto('stat-total'));
    poner('[data-hora]', texto('sb-clock-time').slice(0, 5));
    poner('[data-usu]', usuarioActual ? usuarioActual.numUsuario || usuarioActual.nombre || '' : '');
    const n = c('.mc-num'), nombre = usuarioActual ? usuarioActual.nombre || '' : '';
    if (n.title !== nombre) n.title = nombre;
  }
  cab.querySelectorAll('[data-turno-cab]').forEach(b => {
    b.onclick = () => { document.querySelector(`.sidebar .turno-btn[data-turno="${b.dataset.turnoCab}"]`).click(); pintarCabecera(); };
  });
  // Escribiendo la fecha a mano, el año pasa por 0002, 0020…: se espera a que esté entera
  c('.mc-fecha input').addEventListener('change', e => {
    if (!/^20\d\d-/.test(e.target.value)) return;
    const o = $('fecha-input');
    if (fechaActual === e.target.value) return;
    o.value = e.target.value;
    o.dispatchEvent(new Event('change', { bubbles: true }));
  });
  c('[data-clave]').onclick = () => abrirModalCambioClave();
  c('[data-salir]').onclick = () => cerrarSesionManual();

  let pendiente = false;
  const repintar = () => {
    if (pendiente) return;
    pendiente = true;
    Promise.resolve().then(() => { pendiente = false; pintarCabecera(); pintarRail(); if (!abierto) colocarSubs(); });
  };
  const obs = new MutationObserver(repintar);
  obs.observe(document.querySelector('.sidebar'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'title'] });
  obs.observe(panel, { attributes: true, attributeFilter: ['class'] });
  obs.observe(incid, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  obs.observe(panel.querySelector('.admin-tabs'), { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });

  // Al entrar, salir o cambiar los permisos
  const aplicarOrig = window.aplicarPermisosUI;
  window.aplicarPermisosUI = function () {
    aplicarOrig();
    cerrarSub();
    if (!usuarioActual) cerrarModalIncidenciasPendientes();
    // Si le acaban de quitar el permiso de la sección que tiene abierta, vuelve al cuadrante
    const p = PERMISOS_PESTANAS[seccionActual()];
    if (usuarioActual && p && !tienePermiso(...p)) cerrarAdmin();
    repintar();
  };
  repintar();
})();
