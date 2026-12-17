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
//   buscar: () => {}  la búsqueda en el servidor, al pulsar «Buscar»   o bien
//   filtrar: () => {} si ya están todos cargados: los filtros actúan al momento
//   vaciar: () => {}  olvida lo buscado (solo con buscar): hasta pulsar «Buscar» la tabla está vacía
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
  p.querySelector('.lst-filtros').addEventListener('keydown', e => { if (e.key === 'Enter' && d.buscar && e.target.tagName === 'INPUT') { e.preventDefault(); d.buscar(); } });
  p.querySelectorAll('[data-limpiar]').forEach(b => { b.onclick = () => listaLimpiar(id); });
  if (!d.buscar) p.querySelectorAll('.lst-filtros select').forEach(s => s.addEventListener('change', () => d.filtrar()));
  d.tbody.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const tr = b.closest('tr'), i = +tr.dataset.i, f = d.datos()[i];
    if (!f) return;
    if (b.classList.contains('lst-menu')) { abrirMenu(b, tr, (d.menu(f, i) || []).filter(Boolean)); return; }
    const ir = d.cols[+b.dataset.c].link(f);
    if (ir) ir();
  });
}

function listaPintar(id) {
  const d = LISTAS[id];
  if (!d) return;
  cerrarMenuLista();
  if (d.buscar && !d.buscado) { listaEnBlanco(id); return; }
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
  d.buscado = true;
  d.tbody.innerHTML = `<tr><td colspan="${d.cols.length + 1}" class="lst-vacio">${esc(txt)}</td></tr>`;
  d.total.textContent = '';
}

/** Las de Registros no buscan solas: hasta que se pulsa «Buscar» solo se ve esta indicación. */
function listaEnBlanco(id) {
  const d = LISTAS[id];
  if (!d || !d.buscar || d.buscado) return;
  d.tbody.innerHTML = `<tr><td colspan="${d.cols.length + 1}" class="lst-vacio">Elige los filtros y pulsa «Buscar».</td></tr>`;
  d.total.textContent = '';
}

function listaLimpiar(id) {
  const d = LISTAS[id];
  d.panel.querySelectorAll('.lst-filtros input, .lst-filtros select').forEach(el => {
    if (d.defecto && el.id in d.defecto) el.value = d.defecto[el.id];
    else if (el.type === 'date') el.value = fechaActual;
    else if (el.tagName === 'SELECT') el.selectedIndex = 0;
    else el.value = '';
  });
  d.q.value = '';
  if (d.buscar) { cerrarMenuLista(); d.buscado = false; d.vaciar(); listaEnBlanco(id); } else d.filtrar();
}

/** Al cerrar sesión: el siguiente usuario empieza de cero. */
function listasReiniciar() {
  cerrarMenuLista();
  Object.values(LISTAS).forEach(d => {
    d.buscado = false;
    if (d.vaciar) d.vaciar();
    d.q.value = '';
    d.tbody.innerHTML = '';
    d.total.textContent = '';
    d.panel.querySelectorAll('.lst-filtros input, .lst-filtros select').forEach(el => {
      if (d.defecto && el.id in d.defecto) el.value = d.defecto[el.id];
      else if (el.tagName === 'SELECT') el.selectedIndex = 0;
      else el.value = '';
    });
  });
}

// ── Menú de la fila ──────────────────────────────────────────────────────────
const _lstCaja = document.createElement('aside');
_lstCaja.id = 'lst-caja-menu';
_lstCaja.setAttribute('role', 'menu');
document.body.appendChild(_lstCaja);
let _lstAbierto = null;   // { boton, tr, ops }

function abrirMenu(boton, tr, ops) {
  const era = _lstAbierto && _lstAbierto.boton === boton;
  cerrarMenuLista();
  if (era || !ops.length) return;
  _lstCaja.innerHTML = ops.map((o, i) => `${o.peligro && i ? '<hr>' : ''}<button type="button" role="menuitem" data-op="${i}"${o.peligro ? ' class="peligro"' : ''}>${esc(o.txt)}</button>`).join('');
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
  return codigo && tienePermiso('panel_tarjetas') ? () => verTarjetaPorCodigo(String(codigo).trim()) : null;
}

// ── Trozos que se repiten ────────────────────────────────────────────────────
const lstFecha = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const lstHora = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || '').trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
const lstFechaHora = v => { const d = new Date(v); return v && !isNaN(d) ? d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : ''; };
const lstTurno = v => v === 'MANANA' ? 'Mañana' : v === 'TARDE' ? 'Tarde' : (v || '');
/** Punto de color con texto: ok (verde), aviso (naranja), mal (rojo), gris. */
const lstPunto = (tipo, txt) => `<span class="lst-p ${tipo}">${esc(txt)}</span>`;
