// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/menu.js — BARRA DE ICONOS Y CABECERA (ordenador)
//
// · A la izquierda, una barra de iconos: Cuadrante e Incidencias se abren
//   directamente (y «Otra nave», para quien no ve toda la flota); Flota, Personal, Registros y Admin abren un submenú al pasar el ratón
//   (o al pulsar, en pantallas táctiles y con el teclado).
// · Arriba, una cabecera con el turno, la fecha, los asignados, la hora y el usuario.
// · Cada uno ve solo lo que sus permisos le dejan (js/permisos.js). Si en un grupo
//   solo puede abrir una cosa, el botón la abre sin submenú.
// · Las secciones son las pestañas de siempre (#modal-admin), que en el ordenador
//   se ven como una página al lado de la barra (css/menu.css).
// · En el móvil (768 px o menos) no sale nada de esto: sigue la barra lateral.
//   Por eso la barra lateral no se quita, solo se esconde: la cabecera copia de
//   ella los datos (turno, sesión, reloj…) y le pasa los cambios.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const ICONOS = {
    cuadrante: 'M3 4h18v16H3zM3 9h18M3 14h18M9 9v11', activas: 'M12 3l9 16H3zM12 10v4M12 17h.01',
    flota: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-.01M17 19a2 2 0 1 0 0-.01', personal: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
    registros: 'M4 4h16v5H4zM5 9v11h14V9M10 13h4', admin: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4',
    incidencias: 'M5 3h10l4 4v14H5zM15 3v4h4M12 10v5M12 18h.01',
    recargar: 'M20 11a8 8 0 1 0-2.3 6M20 5v6h-6', imprimir: 'M7 8V3h10v5M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z',
    clave: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM10.8 12.2 20 3M16 7l3 3', salir: 'M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0'
  };
  const svg = (d, t) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" aria-hidden="true">${d.startsWith('<') ? d : `<path d="${d}"/>`}</svg>`;
  // Los iconos de las pestañas se cogen del panel, para no tenerlos dos veces
  const icono = (k, t) => {
    if (ICONOS[k]) return svg(ICONOS[k], t);
    if (k === 'otranave') k = 'repostajes';
    const s = document.querySelector('#tab-btn-' + k + ' svg');
    return svg(s ? s.innerHTML : '', t);
  };

  const MENU = [
    { id: 'cuadrante', txt: 'Cuadrante' },
    { id: 'activas', txt: 'Incidencias' },
    { id: 'otranave', txt: 'Otra nave', ver: () => puedeOtraNave() },   // js/otra-nave.js
    { id: 'flota', txt: 'Flota', sub: [['vehiculos', 'Vehículos'], ['talleres', 'Talleres']] },
    { id: 'personal', txt: 'Personal', sub: [['conductores', 'Conductores'], ['asignaciones', 'Choferes habituales y turnos']] },
    { id: 'registros', txt: 'Registros', sub: [['historial', 'Historial del cuadrante'], ['log', 'Órdenes de trabajo impresas'],
      ['reasignaciones', 'Reasignaciones'], ['incidencias', 'Todas las incidencias'], ['repostajes', 'Repostajes']] },
    { id: 'admin', txt: 'Admin', titulo: 'Administración', sub: [['responsables', 'Usuarios y permisos'], ['activos', 'Usuarios conectados'], ['config', 'Configuración']] }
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
    <div class="mc-cuad">
      <button type="button" class="mc-btn" data-recargar title="Recargar el cuadrante">${icono('recargar', 16)}<span>Recargar</span></button>
      <button type="button" class="mc-btn" onclick="imprimirCuadrante()" title="Imprimir el cuadrante">${icono('imprimir', 16)}<span>Imprimir</span></button>
    </div>
    <span class="mc-hora" data-hora></span>
    <div class="mc-usu">
      <div><strong data-usu></strong><small><span data-nave></span><span data-sesion></span></small></div>
      <button type="button" data-clave title="Cambiar mi clave" aria-label="Cambiar mi clave">${icono('clave', 18)}</button>
      <button type="button" data-salir title="Cerrar sesión" aria-label="Cerrar sesión">${icono('salir', 19)}</button>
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

  function seccionActual() {
    if (!panel.classList.contains('open')) return 'cuadrante';
    const t = panel.querySelector('.admin-tab.active');
    return t ? t.id.replace('tab-btn-', '') : '';
  }
  const grupoDe = sec => MENU.find(g => g.sub ? g.sub.some(([t]) => t === sec) : g.id === sec);

  function pintarRail() {
    const actual = seccionActual(), grupo = grupoDe(actual);
    const num = (/\d+/.exec(($('btn-incidencias-pendientes') || {}).textContent || '') || [''])[0];
    const avisos = { activas: [num, 'activas'], otranave: [otraNavePendientes().length, 'con la tarjeta sin devolver'] };
    const html = `<button type="button" class="mr-logo" data-acerca title="Acerca de" aria-label="Acerca de">🚛</button>` +
      (usuarioActual ? MENU.filter(g => g.sub ? permitidas(g).length : !g.ver || g.ver()) : []).map(g => {
        const varios = g.sub && permitidas(g).length > 1;
        return `<button type="button" class="mr-btn${grupo === g ? ' on' : ''}" data-menu="${g.id}"${grupo === g ? ' aria-current="page"' : ''}${
          varios ? ' aria-haspopup="true" aria-expanded="false"' : ''}>${icono(g.id, 22)}<span>${g.txt}</span>${
          avisos[g.id] && +avisos[g.id][0] ? `<i title="${avisos[g.id].join(' ')}">${avisos[g.id][0]}</i>` : ''}</button>`;
      }).join('') + '<span class="mr-hueco"></span><img src="logo-fondo.jpg" alt="Primor">';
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
    poner('[data-tit]', esCuad ? 'Cuadrante' : ((grupo && grupo.sub && grupo.sub.find(([t]) => t === actual)) || ['', ''])[1]);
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
    const html = (usuarioActual ? MENU : []).filter(g => g.sub && permitidas(g).length > 1).map(g =>
      `<section class="menu-sub" data-sub="${g.id}" role="menu" aria-label="${g.titulo || g.txt}"><h2>${g.titulo || g.txt}</h2>` + permitidas(g).map(([t, txt]) =>
        `<button type="button" role="menuitem" data-ir="${t}">${icono(t, 19)}<span>${txt}</span></button>`).join('') + '</section>').join('');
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
    const abre = g && g.sub && permitidas(g).length > 1;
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
    if (sec === 'cuadrante') { if (panel.classList.contains('open')) cerrarAdmin(); return; }
    if (sec === 'activas') { abrirModalIncidenciasPendientes(); return; }
    if (sec === 'otranave') { abrirOtraNave(); return; }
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
    poner('[data-usu]', usuarioActual ? usuarioActual.nombre || '' : '');
    poner('[data-nave]', usuarioActual ? usuarioActual.rol || '' : '');
    const s = $('session-countdown');
    poner('[data-sesion]', s && s.textContent ? ' · ' + s.textContent : '');
    c('[data-sesion]').className = s ? s.className.replace('session-countdown', '').trim() : '';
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
  c('[data-recargar]').onclick = () => { if (usuarioActual) cargarCuadrante(); };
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
  obs.observe(panel.querySelector('.admin-tabs'), { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });

  // Al entrar, salir o cambiar los permisos
  const aplicarOrig = window.aplicarPermisosUI;
  window.aplicarPermisosUI = function () {
    aplicarOrig();
    cerrarSub();
    // Si le acaban de quitar el permiso de la sección que tiene abierta, vuelve al cuadrante
    const p = PERMISOS_PESTANAS[seccionActual()];
    if (usuarioActual && p && !tienePermiso(...p)) cerrarAdmin();
    repintar();
  };
  repintar();
})();
