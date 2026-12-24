// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/listas.js — LISTAS DEL PANEL (la pieza común a todas)
//
// Cada lista tiene arriba los filtros, cada uno con su nombre, y debajo la tabla con su
// barra: «+» para añadir, título, botones, buscador rápido y total (css/listas.css).
//   · Lo que sale en azul se puede pulsar; lo demás, no. Si el usuario no tiene permiso
//     para lo que abriría, sale en negro.
//   · El botón redondo de cada fila abre su menú.
//
// El HTML está en index.html (.lst) y cada lista se define con listaDefinir(id, {
//   cols:   [{ t: título, v: f => texto, h: f => html (si no es solo texto), link: f => función o null, cls, tit }]
//   datos:  () => filas ya filtradas      menu: (f, i) => [{ txt, hacer, peligro }]  (lo falso se ignora)
//   buscar: () => {}  carga o filtra y pinta, al pulsar «Buscar»: hasta entonces la tabla está vacía
//   abrir:  () => {}  al entrar en la sección: rellena los desplegables y las cuentas de la barra
//   vaciar: () => {}  olvida lo buscado. Solo las de Registros: se piden al servidor con los filtros puestos
//   accion: (boton, f) => {}  los demás botones de dentro de una celda
//   pestanas: [{ t, filtro: { idDelFiltro: valor }, n: () => cuántos, tipo }]  encima de la tabla; al pulsar una se busca
//           con ese filtro. La primera es la de todo (sin filtro). pestanaSuma: true → respeta los demás filtros puestos
//   vacio:  texto cuando no hay filas     defecto: { idDelFiltro: valor } al pulsar «Limpiar»
// }) y se pinta con listaPintar(id). La i de cada fila es su posición en datos().
// ════════════════════════════════════════════════════════════════════════════
const LISTAS = {};
const _lstNorm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

function listaDefinir(id, d) {
  const p = document.getElementById('tab-panel-' + id);
  LISTAS[id] = Object.assign(d, { panel: p, tbody: p.querySelector('tbody'), q: p.querySelector('.lst-q'), total: p.querySelector('.lst-total') });
  p.querySelector('thead').innerHTML = `<tr><th class="lst-m"><span class="adm-sr">Menú</span></th>${d.cols.map(c => `<th${c.cls ? ` class="${c.cls}"` : ''}>${c.t}</th>`).join('')}</tr>`;
  d.q.addEventListener('input', () => listaPintar(id));
  p.querySelector('.lst-filtros').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); listaBuscar(id); } });
  d.q.addEventListener('keydown', e => { if (e.key === 'Enter' && !d.buscado) listaBuscar(id); });
  p.querySelector('[data-buscar]').onclick = () => listaBuscar(id);
  p.querySelectorAll('[data-limpiar]').forEach(b => { b.onclick = () => listaLimpiar(id); });
  if (d.pestanas) {
    d.tabs = document.createElement('div');
    d.tabs.className = 'an-tabs';
    d.tabs.setAttribute('role', 'tablist');
    p.querySelector('.lst-caja').before(d.tabs);
    d.tabs.addEventListener('click', e => { const b = e.target.closest('[data-pest]'); if (b) listaPestana(id, +b.dataset.pest); });
  }
  d.tbody.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const tr = b.closest('tr'), i = +tr.dataset.i, f = d.datos()[i];
    if (!f) return;
    if (b.classList.contains('lst-menu')) { abrirMenu(b, tr, (d.menu(f, i) || []).filter(Boolean)); return; }
    if (!b.dataset.c) { d.accion(b, f); return; }
    const ir = d.cols[+b.dataset.c].link(f);
    if (ir) ir();
  });
}

function listaPintar(id) {
  const d = LISTAS[id];
  if (!d) return;
  cerrarMenuLista();
  if (!d.buscado) { listaEnBlanco(id); return; }
  listaPestanas(id);
  const datos = d.datos(), palabras = _lstNorm(d.q.value).split(/\s+/).filter(Boolean);
  let n = 0;
  const html = datos.map((f, i) => {
    const txt = d.cols.map(c => c.v(f) ?? '');
    if (palabras.length) { const todo = _lstNorm(txt.join(' ')); if (!palabras.every(p => todo.includes(p))) return ''; }
    n++;
    return `<tr data-i="${i}"><td class="lst-m"><button type="button" class="lst-menu" aria-label="Menú de la fila" aria-haspopup="menu"><i></i><i></i><i></i></button></td>${d.cols.map((c, k) => {
      const dentro = c.h ? c.h(f) : esc(String(txt[k]));
      const tit = c.tit ? ` title="${esc(String(txt[k]))}"` : '';
      return `<td${c.cls ? ` class="${c.cls}"` : ''}${tit}>${txt[k] !== '' && c.link && c.link(f) ? `<button type="button" class="lst-link" data-c="${k}">${dentro}</button>` : dentro}</td>`;
    }).join('')}</tr>`;
  }).join('');
  d.tbody.innerHTML = html || `<tr><td colspan="${d.cols.length + 1}" class="lst-vacio">${datos.length ? 'Nada de la lista coincide con lo que has escrito en el buscador.' : d.vacio}</td></tr>`;
  d.total.innerHTML = palabras.length && n !== datos.length ? `<b>${n}</b> de ${datos.length}` : `Total <b>${datos.length}</b>`;
}

/** Mientras se busca o si falla. */
function listaAviso(id, txt) {
  const d = LISTAS[id];
  if (!d.buscado) return;
  if (/^No se pudo/.test(txt) && consultaRecienCancelada()) txt = 'Búsqueda cancelada. Pulsa «Buscar» para volver a intentarlo.';
  d.tbody.innerHTML = `<tr><td colspan="${d.cols.length + 1}" class="lst-vacio${esTextoCarga(txt) ? ' cargando-linea' : ''}">${esc(txt)}</td></tr>`;
  d.total.textContent = '';
}

function listaBuscar(id) {
  LISTAS[id].buscado = true;
  LISTAS[id].buscar();
}

/** Pone esos filtros (los demás, como al entrar) y busca. */
function listaFiltrar(id, valores) {
  _lstFiltrosInicio(LISTAS[id], fechaActual);
  Object.entries(valores).forEach(([k, v]) => { document.getElementById(k).value = v; });
  listaBuscar(id);
}

/** Pestañas de encima de la tabla: [{ t, n, tipo }]. El número solo sale si hay alguno; en las listas, además, después de buscar. */
function lstPestanasHtml(pestanas, activa) {
  return pestanas.map((p, i) => `<button type="button" role="tab" data-pest="${i}" aria-selected="${i === activa}">${esc(p.t)}${p.n ? `<em class="${p.tipo || ''}">${p.n}</em>` : ''}</button>`).join('');
}
/** Pinta las de una lista. Marcada: la que tenga su filtro puesto; hasta que se busca, ninguna. */
function listaPestanas(id) {
  const d = LISTAS[id];
  if (!d || !d.tabs) return;
  const puesta = d.pestanas.findIndex((p, i) => i && Object.entries(p.filtro).every(([k, v]) => document.getElementById(k).value === v));
  const html = lstPestanasHtml(d.pestanas.map(p => ({ ...p, n: d.buscado && p.n ? p.n() : 0 })), !d.buscado ? -1 : Math.max(0, puesta));
  if (d.tabsHtml === html) return;
  const foco = d.tabs.contains(document.activeElement) ? document.activeElement.dataset.pest : null;
  d.tabs.innerHTML = d.tabsHtml = html;
  if (foco !== null) d.tabs.querySelector(`[data-pest="${foco}"]`).focus({ preventScroll: true });
}
function listaPestana(id, i) {
  const d = LISTAS[id], filtro = d.pestanas[i].filtro;
  if (!d.pestanaSuma) { listaFiltrar(id, filtro); return; }
  Object.entries(filtro).forEach(([k, v]) => { document.getElementById(k).value = v; });
  listaBuscar(id);
}

/** Al entrar en la sección. Si ya se había buscado, se pone al día (las de Registros se quedan como estaban). */
function listaAlAbrir(id) {
  const d = LISTAS[id];
  if (!d) return;
  if (d.abrir) d.abrir();
  if (d.buscado && !d.vaciar) d.buscar(); else listaEnBlanco(id);
}

/** Ninguna busca sola: hasta que se pulsa «Buscar» solo se ve esta indicación. */
function listaEnBlanco(id) {
  const d = LISTAS[id];
  if (d.buscado) return;
  listaPestanas(id);
  d.tbody.innerHTML = `<tr><td colspan="${d.cols.length + 1}" class="lst-vacio">Elige los filtros y pulsa «Buscar».</td></tr>`;
  d.total.textContent = '';
}

function _lstFiltrosInicio(d, fecha) {
  d.panel.querySelectorAll('.lst-filtros input, .lst-filtros select').forEach(el => {
    if (d.defecto && el.id in d.defecto) el.value = d.defecto[el.id];
    else if (el.type === 'date') el.value = fecha;
    else if (el.tagName === 'SELECT') el.selectedIndex = 0;
    else el.value = '';
  });
  d.q.value = '';
}

function listaLimpiar(id) {
  const d = LISTAS[id];
  _lstFiltrosInicio(d, fechaActual);
  cerrarMenuLista();
  d.buscado = false;
  if (d.vaciar) d.vaciar();
  listaEnBlanco(id);
}

/** Al cerrar sesión: el siguiente usuario empieza de cero. */
function listasReiniciar() {
  cerrarMenuLista();
  Object.values(LISTAS).forEach(d => {
    d.buscado = false;
    if (d.vaciar) d.vaciar();
    _lstFiltrosInicio(d, '');
    d.tbody.innerHTML = '';
    d.total.textContent = '';
  });
}

// ── Menú de la fila ──────────────────────────────────────────────────────────
const _lstCaja = document.createElement('aside');
_lstCaja.id = 'lst-caja-menu';
_lstCaja.setAttribute('role', 'menu');
document.body.appendChild(_lstCaja);
let _lstAbierto = null;   // { boton, tr, ops }

// Icono de cada opción del menú: se puede dar con `ico` o se elige por el texto
const _LST_ICONOS = {
  ver:      '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  ficha:    '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16.2c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h3.5M14.5 13.5h3.5"/>',
  pdf:      '<path d="M7 8V3.5h10V8M7 17H4.5a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1H17"/><path d="M7 14h10v6.5H7z"/>',
  editar:   '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  borrar:   '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  reloj:    '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 4v4h4M12 7.5V12l3 2"/>',
  mas:      '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  enlace:   '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copiar:   '<rect x="8.5" y="8.5" width="11" height="12" rx="1.5"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v10A1.5 1.5 0 0 0 6 16.5h2.5"/>',
  devolver: '<path d="M9 14l-5-5 5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  candado:  '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0"/>',
  abrir:    '<rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 6.8-1.2"/>',
  ok:       '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.5"/>',
  baja:     '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  alta:     '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  persona:  '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  quitar:   '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.8-3.6 3.3-5.5 6.5-5.5 1.6 0 3 .5 4.1 1.3M15.5 17.5h5"/>',
  cambiar:  '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  llave:    '<circle cx="8" cy="14" r="4"/><path d="M11 11.5L19.5 3M16 6.5l2.5 2.5M14 8.5l2 2"/>',
  lista:    '<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11"/><circle cx="4.5" cy="6.5" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="17.5" r=".9"/>',
  coche:    '<path d="M3.5 16.5V12l2-5h9l2.5 4h3v5.5z"/><circle cx="7.5" cy="16.8" r="1.8"/><circle cx="16.5" cy="16.8" r="1.8"/>',
  punto:    '<circle cx="12" cy="12" r="3"/>'
};
function _lstIcono(o) {
  if (o.ico && _LST_ICONOS[o.ico]) return _LST_ICONOS[o.ico];
  const t = String(o.txt || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const k =
    o.peligro || /^(eliminar|borrar)/.test(t) ? 'borrar' :
    /pdf|justificante|imprimir/.test(t) ? 'pdf' :
    /ficha|permisos/.test(t) ? 'ficha' :
    /^(editar|corregir|cambiar los|modificar)/.test(t) ? 'editar' :
    /contrasena/.test(t) ? 'llave' :
    /^registrar|^anadir/.test(t) ? 'mas' :
    /^vincular/.test(t) ? 'enlace' :
    /^copiar/.test(t) ? 'copiar' :
    /^devolver/.test(t) ? 'devolver' :
    /^desbloquear/.test(t) ? 'abrir' :
    /^bloquear/.test(t) ? 'candado' :
    /resuelta|resolvio/.test(t) ? 'ok' :
    /dar de baja/.test(t) ? 'baja' :
    /dar de alta/.test(t) ? 'alta' :
    /^quitar/.test(t) ? 'quitar' :
    /^pasar a/.test(t) ? 'cambiar' :
    /ultimos|dias/.test(t) ? 'reloj' :
    /cobros|lista/.test(t) ? 'lista' :
    /vehiculos/.test(t) ? 'coche' :
    /^ver/.test(t) ? 'ver' : 'punto';
  return _LST_ICONOS[k];
}

function abrirMenu(boton, tr, ops) {
  const era = _lstAbierto && _lstAbierto.boton === boton;
  cerrarMenuLista();
  if (era || !ops.length) return;
  _lstCaja.innerHTML = ops.map((o, i) => `<button type="button" role="menuitem" data-op="${i}"${o.peligro ? ' class="peligro"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${_lstIcono(o)}</svg><span>${esc(o.txt)}</span></button>`).join('');
  const r = boton.getBoundingClientRect(), alto = _lstCaja.offsetHeight;
  _lstCaja.style.left = Math.round(r.left) + 'px';
  _lstCaja.style.top = Math.round(r.bottom + 4 + alto > window.innerHeight - 8 ? Math.max(8, r.top - 4 - alto) : r.bottom + 4) + 'px';
  _lstCaja.classList.add('ver');
  tr.classList.add('sel');
  boton.setAttribute('aria-expanded', 'true');
  _lstAbierto = { boton, tr, ops };
  _lstCaja.querySelector('button').focus({ preventScroll: true });
}
function cerrarMenuLista(foco) {
  if (!_lstAbierto) return;
  const { boton, tr } = _lstAbierto;
  _lstAbierto = null;
  _lstCaja.classList.remove('ver');
  tr.classList.remove('sel');
  boton.removeAttribute('aria-expanded');
  if (foco && boton.isConnected) boton.focus({ preventScroll: true });
}
_lstCaja.onclick = e => {
  const b = e.target.closest('[data-op]');
  if (!b || !_lstAbierto) return;
  const op = _lstAbierto.ops[+b.dataset.op];
  cerrarMenuLista(true);
  op.hacer();
};
document.addEventListener('pointerdown', e => { if (_lstAbierto && !_lstCaja.contains(e.target) && !_lstAbierto.boton.contains(e.target)) cerrarMenuLista(); }, true);
document.addEventListener('scroll', e => { if (_lstAbierto && e.target !== _lstCaja) cerrarMenuLista(); }, true);
window.addEventListener('resize', () => cerrarMenuLista());
document.addEventListener('keydown', e => {
  if (!_lstAbierto) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrarMenuLista(true); }
  else if (e.key === 'Tab') cerrarMenuLista(true);
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const ops = [..._lstCaja.querySelectorAll('button')], i = ops.indexOf(document.activeElement);
    e.preventDefault();
    ops[(i + (e.key === 'ArrowDown' ? 1 : -1) + ops.length) % ops.length].focus();
  }
}, true);

// ── Lo azul: a dónde lleva. Devuelven la función que lo abre, o null si no se puede ──
function irAVehiculo(matricula) {
  const m = String(matricula || '').trim().toUpperCase();
  return m && _registroGrupoActual(m) ? () => abrirFichaVehiculo(m) : null;
}
function irAConductor(nombre) {
  if (!nombre || !tienePermiso('panel_conductores')) return null;
  const n = _lstNorm(nombre).trim(), i = CONDUCTORES.findIndex(c => _lstNorm(c.nombre).trim() === n);
  return i < 0 ? null : () => abrirFichaConductor(i);
}
function irATarjeta(codigo) {
  return codigo && !esEfectivo(codigo) && tienePermiso('panel_tarjetas') ? () => verTarjetaPorCodigo(String(codigo).trim()) : null;
}

// ── Trozos que se repiten ────────────────────────────────────────────────────
const lstFecha = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const lstHora = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '').trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
const lstFechaHora = v => { const d = new Date(v); return v && !isNaN(d) ? d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : ''; };
const lstTurno = v => v === 'MANANA' ? 'Mañana' : v === 'TARDE' ? 'Tarde' : (v || '');
/** Punto de color con texto: ok (verde), aviso (naranja), mal (rojo), gris. */
const lstPunto = (tipo, txt) => `<span class="lst-p ${tipo}">${esc(txt)}</span>`;
/** Rellena un desplegable sin perder lo elegido; si solo hay una opción, no se enseña. */
function lstOpciones(id, todas, valores) {
  const s = document.getElementById(id), antes = s.value;
  s.innerHTML = `<option value="">${todas}</option>` + valores.map(v => `<option>${esc(v)}</option>`).join('');
  s.value = valores.includes(antes) ? antes : '';
  s.closest('label').hidden = valores.length < 2;
}
/** Para los filtros de escribir: todas las palabras, sin mirar acentos ni mayúsculas. */
const lstContiene = (texto, campos) => { const t = _lstNorm(campos.join(' ')); return _lstNorm(texto).split(/\s+/).filter(Boolean).every(p => t.includes(p)); };

/**
 * Las fichas que se abren al pulsar (tarjeta, taller, conductor, usuario) son para ver.
 * El lápiz, junto a la ✕ y solo si tiene permiso, deja editarlas: se activan los campos y sale
 * el pie (dar de baja, cancelar, guardar…). «Cancelar» vuelve a la ficha sin cambios (volver).
 * Lo que tenga data-siempre (p. ej. un enlace a otra sección) se puede usar sin editar.
 */
function fichaSoloVer(ficha, puede, volver) {
  if (ficha._editar) ficha._editar(true);   // la del conductor se reutiliza: se deja como estaba
  const campos = [...ficha.querySelectorAll('input, select, textarea, button')]
    .filter(c => !c.closest('.cond-ficha-head') && !c.closest('.cond-ficha-pie') && !c.hasAttribute('data-siempre'));
  const antes = campos.map(c => c.disabled);
  campos.forEach(c => { c.disabled = true; });
  ficha.classList.add('viendo');
  const editar = callado => {
    ficha._editar = null;
    ficha.classList.remove('viendo');
    campos.forEach((c, i) => { c.disabled = antes[i]; });
    const l = ficha.querySelector('.cond-ficha-lapiz');
    if (l) l.remove();
    if (callado) return;
    const cancelar = ficha.querySelector('.cond-ficha-pie [data-cancelar]');
    if (cancelar && volver) cancelar.onclick = volver;
    const p = ficha.querySelector('.cond-ficha-body input:not([type=radio]):not([type=checkbox]):not(:disabled), .usu-cuerpo input:not([type=radio]):not([type=checkbox]):not(:disabled)');
    if (p) p.focus();
  };
  ficha._editar = editar;
  if (!puede) return;
  const lapiz = document.createElement('button');
  lapiz.type = 'button';
  lapiz.className = 'cond-ficha-lapiz';
  lapiz.title = lapiz.ariaLabel = 'Editar';
  lapiz.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>';
  lapiz.onclick = () => editar();
  ficha.querySelector('.cond-ficha-x').before(lapiz);
}

/**
 * Ventana «Detalle»: lo que hay detrás de un número que se puede pulsar (en Análisis).
 * cols: [[título, fila => html, clase]], filas: [...]. Se cierra con la ✕ o Escape.
 * Si dentro se abre otra cosa (la ficha de un vehículo), queda debajo y se vuelve a ella al cerrar.
 */
function abrirDetalle(sup, titulo, cols, filas, pie) {
  cerrarDetalle();
  const ov = document.createElement('div');
  ov.id = 'modal-detalle';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha det-ficha" role="dialog" aria-modal="true" aria-labelledby="det-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-tit"><div class="cond-ficha-sup">${esc(sup)}</div><h2 id="det-tit">${esc(titulo)}</h2></div>
        <span class="det-n">${filas.length} ${filas.length === 1 ? 'fila' : 'filas'}</span>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="lst-tabla det-tabla"><table>
        <thead><tr>${cols.map(([t, , cls]) => `<th class="${cls || ''}">${esc(t)}</th>`).join('')}</tr></thead>
        <tbody>${filas.length ? filas.map((f, i) => `<tr data-i="${i}">${cols.map(([, h, cls]) => `<td class="${cls || ''}">${h(f)}</td>`).join('')}</tr>`).join('')
          : `<tr><td class="lst-vacio" colspan="${cols.length}">No hay nada.</td></tr>`}</tbody></table></div>
      ${pie ? `<div class="det-pie">${pie}</div>` : ''}
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const foco = document.activeElement;
  ov._cerrar = () => { ov.remove(); document.removeEventListener('keydown', teclas, true); if (foco && document.contains(foco)) foco.focus(); };
  const teclas = e => {
    if (e.key !== 'Escape' || document.getElementById('modal-ficha-vehiculo')?.offsetWidth || document.getElementById('modal-ficha-conductor')?.style.display === 'flex') return;
    e.preventDefault(); e.stopPropagation(); ov._cerrar();
  };
  document.addEventListener('keydown', teclas, true);
  ov.querySelector('[data-cerrar]').onclick = ov._cerrar;
  ov._filas = filas;
  setTimeout(() => ov.querySelector('[data-cerrar]').focus(), 30);
  return ov;
}
function cerrarDetalle() { const ov = document.getElementById('modal-detalle'); if (ov) ov._cerrar(); }

// ── Fichas: los botones (Eliminar, Cancelar, Guardar…) arriba, junto a la ✕ ──────
// Cada ficha trae su pie (.cond-ficha-pie) abajo; al aparecer se pasa a la cabecera. Los de enviar
// el formulario siguen enviándolo (atributo form). Con la ficha en «solo ver» no salen.
let _fichaN = 0;
/** El botón de guardar de una ficha (puede estar ya en la cabecera, fuera del formulario). */
function fichaBotonGuardar(form) {
  return form.querySelector('[type=submit]') || (form.id ? document.querySelector(`[type=submit][form="${form.id}"]`) : null);
}
function fichaBotonesArriba(ficha) {
  if (!ficha || ficha.dataset.arriba) return;
  const head = ficha.querySelector('.cond-ficha-head'), pie = ficha.querySelector('.cond-ficha-pie');
  if (!head || !pie) return;
  ficha.dataset.arriba = '1';
  const form = pie.closest('form');
  if (form) {
    if (!form.id) form.id = 'ficha-form-' + (++_fichaN);
    pie.querySelectorAll('button').forEach(b => { if ((b.getAttribute('type') || 'submit') === 'submit') b.setAttribute('form', form.id); });
  }
  pie.classList.add('en-cabecera');
  pie.querySelectorAll('button').forEach(_fichaBotonIcono);
  head.insertBefore(pie, head.querySelector('.cond-ficha-lapiz') || head.querySelector('.cond-ficha-x'));
}

// Arriba los botones van solo con icono; el texto queda de título (al pasar el ratón) y para lectores.
// Si el código cambia el texto (p. ej. «Guardando…»), sale un reloj; al volver, el icono.
const _FICHA_ICONOS = {
  guardar:  '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  cancelar: '<path d="M9 14l-5-5 5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  borrar:   '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  alta:     '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5"/><path d="M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5"/><path d="M4 20v-4.5h4.5"/>',
  baja:     '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  espera:   '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  otro:     '<circle cx="12" cy="12" r="2"/><circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>'
};
function _fichaIconoDe(b, txt) {
  const t = txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return (b.getAttribute('type') === 'submit' || /^(guardar|anadir|crear|aceptar)/.test(t)) ? 'guardar'
    : /cancelar/.test(t) ? 'cancelar'
    : /eliminar|borrar/.test(t) ? 'borrar'
    : /dar de baja/.test(t) ? 'baja'
    : /dar de alta|reactivar/.test(t) ? 'alta' : 'otro';
}
function _fichaBotonIcono(b) {
  const txt = b.textContent.trim();
  if (!txt) return;
  const ico = _fichaIconoDe(b, txt);
  const poner = (k, etiqueta) => {
    b._icoPoniendo = true;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${_FICHA_ICONOS[k]}</svg>`;
    b.title = etiqueta; b.setAttribute('aria-label', etiqueta);
    b._icoPoniendo = false;
  };
  b.classList.add('ficha-ico', 'ico-' + ico);
  poner(ico, txt);
  new MutationObserver(() => {
    if (b._icoPoniendo || b.querySelector(':scope > svg')) return;
    const nuevo = b.textContent.trim();
    if (!nuevo) poner(ico, txt);                       // lo vuelven a dejar como estaba
    else if (nuevo === txt) poner(ico, txt);
    else poner(/…|\.\.\./.test(nuevo) ? 'espera' : _fichaIconoDe(b, nuevo), nuevo);   // «Guardando…» u otro texto
  }).observe(b, { childList: true, characterData: true, subtree: true });
}
(function () {
  const mirar = n => {
    if (n.nodeType !== 1) return;
    if (n.matches('.cond-ficha')) fichaBotonesArriba(n);
    n.querySelectorAll('.cond-ficha').forEach(fichaBotonesArriba);
  };
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(mirar))).observe(document.body, { childList: true, subtree: true });
  const ya = () => document.querySelectorAll('.cond-ficha').forEach(fichaBotonesArriba);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ya); else ya();
})();
