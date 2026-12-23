// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/mantenimiento.js — MANTENIMIENTOS Y AVERÍAS
//
// · Pestaña "Mantenimiento" de la ficha del vehículo (junto a Seguro, ITV y
//   Documentos) con tres bloques: Averías, Próximas revisiones y
//   Mantenimientos realizados.
// · Permisos:
//     - Cualquier responsable puede DAR PARTE de una avería.
//     - Solo los administradores pueden cambiar su estado (en taller /
//       reparada), salvo al sacar la orden de traslado, que la pasa a
//       «en taller» (js/talleres.js). También registrar mantenimientos y programar revisiones.
// · Una avería marcada como "no puede circular" pone el vehículo en
//   NO DISPONIBLE (con el correo de aviso de siempre). Al marcarla como
//   reparada se vuelve a dejar disponible, salvo que otra avería abierta
//   también lo inmovilice.
// · Aviso en el cuadrante: llave junto a la matrícula cuando hay una avería
//   abierta o una revisión vencida / próxima (ver mantIconoCuadrante).
// · Tablas en Supabase: averias, mantenimientos, revisiones_programadas.
//   La factura de un mantenimiento se guarda como documento del vehículo
//   (categoría "Otros"), así que también aparece en la pestaña Documentos.
// ════════════════════════════════════════════════════════════════════════════

const MANT_TIPOS = ['Revisión general', 'Aceite y filtros', 'Neumáticos', 'Frenos', 'Batería',
                    'Aire acondicionado', 'Tacógrafo', 'Carrocería', 'Otro'];
const MANT_AVISO_DIAS = 15;    // una revisión está "próxima" si faltan 15 días o menos
const MANT_AVISO_KM   = 1000;  // … o 1.000 km o menos
const MANT_ESTADOS = {
  abierta:   { txt: 'Abierta',   cls: 'abierta' },
  en_taller: { txt: 'En taller', cls: 'taller' },
  reparada:  { txt: 'Reparada',  cls: 'reparada' }
};

// Resumen por matrícula para el aviso del cuadrante:
// { 'IVECO 5118 JZC': { averias: 1, inmoviliza: true, revVencida: false, revProxima: true } }
let mantResumen = {};
let _mantIncidsFicha = []; // incidencias pendientes mostradas en la ficha abierta

/** Abre "Incidencias activas" filtrado por la matrícula. */
function mantVerIncidenciasDe(matricula) {
  if (typeof abrirModalIncidenciasPendientes !== 'function') return;
  cerrarFichaVehiculo();
  abrirModalIncidenciasPendientes();
  const f = document.getElementById('incid-pend-filtro-matricula');
  if (f) { f.value = matricula; if (typeof cargarIncidenciasPendientesModal === 'function') cargarIncidenciasPendientesModal(); }
}

// ── Utilidades ───────────────────────────────────────────────────────────────
// Permiso «Mantenimiento». El tacógrafo se lleva también con «Seguro, ITV y tacógrafo».
function _mantPuede(tipo) { return tienePermiso('ficha_mant') || (tipo === 'Tacógrafo' && tienePermiso('ficha_seguro')); }
function _mantHoyISO() {
  const h = new Date();
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
}
function _mantFecha(iso) {
  if (!iso) return '—';
  const p = String(iso).substring(0, 10).split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}
function _mantDias(iso) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(String(iso).substring(0, 10) + 'T00:00:00') - hoy) / 86400000);
}
function _mantNum(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(/\./g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}
function _mantKm(n)    { return n == null ? '' : Math.round(Number(n)).toLocaleString('es-ES') + ' km'; }
function _mantEuros(n) { return n == null ? '' : Number(n).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' }); }
function _mantUsuario() { return usuarioActual?.nombre || 'Admin'; }

/** Último kilometraje conocido del vehículo (sale de los repostajes). */
async function _mantKmActual(matricula) {
  const { data, error } = await sb.from('repostajes').select('kilometraje')
    .eq('matricula', matricula).not('kilometraje', 'is', null)
    .order('kilometraje', { ascending: false }).limit(1);
  if (error || !data || !data.length) return null;
  return Number(data[0].kilometraje);
}

/** Estado de una revisión programada: 'vencida' | 'proxima' | 'ok', con textos. */
function _mantEstadoRevision(r, kmActual) {
  let estado = 'ok';
  const partes = [];
  if (r.fecha_limite) {
    const d = _mantDias(r.fecha_limite);
    if (d < 0)                     { estado = 'vencida'; partes.push(`vencida hace ${-d} día${d === -1 ? '' : 's'}`); }
    else if (d === 0)              { estado = 'vencida'; partes.push('vence hoy'); }
    else if (d <= MANT_AVISO_DIAS) { estado = 'proxima'; partes.push(`faltan ${d} día${d === 1 ? '' : 's'}`); }
    else                             partes.push(`faltan ${d} días`);
  }
  if (r.km_limite != null) {
    if (kmActual == null) partes.push('sin kilometraje registrado');
    else {
      const rest = Number(r.km_limite) - kmActual;
      if (rest <= 0)                       { estado = 'vencida'; partes.push(`pasada por ${_mantKm(-rest)}`); }
      else if (rest <= MANT_AVISO_KM)      { if (estado !== 'vencida') estado = 'proxima'; partes.push(`faltan ${_mantKm(rest)}`); }
      else                                   partes.push(`faltan ${_mantKm(rest)}`);
    }
  }
  return { estado, texto: partes.join(' · ') };
}

// ── Resumen para el cuadrante ────────────────────────────────────────────────
async function mantCargarResumen() {
  try {
    const [av, rev, inc, enl] = await Promise.all([
      sb.from('averias').select('matricula, inmoviliza, estado, taller').neq('estado', 'reparada'),
      sb.from('revisiones_programadas').select('matricula, fecha_limite, km_limite').eq('activa', true),
      sb.from('incidencias').select('id, matricula, tipo').neq('estado', 'COMPLETADO'),
      sb.from('averias').select('incidencia_id').not('incidencia_id', 'is', null)
    ]);
    if (av.error || rev.error) return;
    const res = {};
    const obtener = m => (res[m] = res[m] || { averias: 0, inmoviliza: false, revVencida: false, revProxima: false, incid: 0, incidTipos: [] });
    (av.data || []).forEach(a => { const r = obtener(a.matricula); r.averias++; if (a.inmoviliza) r.inmoviliza = true; (r.lista = r.lista || []).push(a); });
    // Está en el taller (en el cuadrante sale «Recogida» en vez de «Traslado»)
    Object.values(res).forEach(r => { r.enTaller = averiaEnTaller(r.lista); delete r.lista; });
    // Incidencias pendientes que no tienen avería (las que sí, ya cuentan como avería)
    const conAveria = new Set(((enl && enl.data) || []).map(x => x.incidencia_id));
    ((inc && !inc.error && inc.data) || []).filter(i => !conAveria.has(i.id)).forEach(i => {
      const r = obtener(i.matricula); r.incid++;
      if (i.tipo && !r.incidTipos.includes(i.tipo)) r.incidTipos.push(i.tipo);
    });

    // Kilometraje actual solo de los vehículos con revisiones por km
    const conKm = [...new Set((rev.data || []).filter(r => r.km_limite != null).map(r => r.matricula))];
    const kms = {};
    await Promise.all(conKm.map(async m => { kms[m] = await _mantKmActual(m); }));
    (rev.data || []).forEach(r => {
      const e = _mantEstadoRevision(r, kms[r.matricula] ?? null).estado;
      const o = obtener(r.matricula);
      if (e === 'vencida') o.revVencida = true; else if (e === 'proxima') o.revProxima = true;
    });
    mantResumen = res;
    if (usuarioActual && typeof renderTabla === 'function') renderTabla();
  } catch (e) { /* sin conexión: el aviso del cuadrante no es crítico */ }
}

/** Icono de llave junto a la matrícula en el cuadrante ('' si no hay nada que avisar). */
function mantIconoCuadrante(matricula) {
  const r = mantResumen[matricula];
  if (!r) return '';
  let cls = '', titulo = '';
  const partes = [];
  if (r.averias) partes.push(r.averias === 1 ? 'Avería abierta' : `${r.averias} averías abiertas`);
  if (r.incid) {
    const tipos = (r.incidTipos || []).map(t => (MANT_TIPOS_INCID[t] || {}).txt).filter(Boolean).join(', ');
    partes.push((r.incid === 1 ? 'Incidencia activa' : `${r.incid} incidencias activas`) + (tipos ? ` (${tipos.toLowerCase()})` : ''));
  }
  if (r.revVencida) partes.push('revisión vencida');
  if (r.averias || r.incid) { cls = 'grave'; titulo = partes.join(' · '); }
  else if (r.revVencida) { cls = 'grave'; titulo = 'Revisión vencida'; }
  else if (r.revProxima)   { cls = 'aviso'; titulo = 'Revisión próxima'; }
  else return '';
  return `<span class="mant-badge ${cls}" title="${esc(titulo)} · ver en la ficha" role="button" tabindex="0"
    onclick="event.stopPropagation();abrirFichaVehiculo('${esc(matricula)}');fichaTabSwitch(mantPestanaFicha('${esc(matricula)}'))">`
    + `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg></span>`;
}

// ── Pestaña de la ficha ──────────────────────────────────────────────────────
async function mantCargarFicha(matricula) {
  const contAv = document.getElementById('ficha-averias-content');
  const contMt = document.getElementById('ficha-mant-content');
  if (!contAv && !contMt) return;
  const cargando = `<div class="ficha-docs-loading cargando-linea"><div class="ficha-spinner"></div>Cargando…</div>`;
  // Solo se muestra «Cargando» la primera vez; al refrescar se deja lo que había
  if (!_mantFicha || _mantFicha.matricula !== matricula) {
    if (contAv) contAv.innerHTML = cargando;
    if (contMt) contMt.innerHTML = cargando;
  }
  let averias, mants, revs, kmActual, incids = [];
  try {
    const [a, m, r, km, inc] = await Promise.all([
      sb.from('averias').select('*').eq('matricula', matricula).order('fecha', { ascending: false }).order('created_at', { ascending: false }),
      sb.from('mantenimientos').select('*').eq('matricula', matricula).order('fecha', { ascending: false }).order('created_at', { ascending: false }),
      sb.from('revisiones_programadas').select('*').eq('matricula', matricula).eq('activa', true).order('fecha_limite', { ascending: true, nullsFirst: false }),
      _mantKmActual(matricula),
      sb.from('incidencias').select('*').eq('matricula', matricula).neq('estado', 'COMPLETADO').order('timestamp', { ascending: false })
    ]);
    if (a.error || m.error || r.error) throw new Error((a.error || m.error || r.error).message);
    averias = a.data || []; mants = m.data || []; revs = r.data || []; kmActual = km;
    // Las incidencias que ya tienen avería se ven en la lista de averías
    const conAveria = new Set(averias.map(x => x.incidencia_id).filter(Boolean));
    incids = ((inc && !inc.error && inc.data) || []).filter(i => !conAveria.has(i.id));
  } catch (e) {
    if (_fichaMat === matricula) {
      const err = `<div class="ficha-docs-loading" style="color:#C93636">No se pudo cargar. Revisa la conexión.</div>`;
      if (contAv) contAv.innerHTML = err;
      if (contMt) contMt.innerHTML = err;
    }
    return;
  }
  // Accidentes del vehículo (pendientes y reparados) con sus fotos
  let accidentes = [];
  try {
    const acc = await sb.from('incidencias').select('*').eq('matricula', matricula).eq('tipo', 'accidente').order('timestamp', { ascending: false });
    accidentes = (!acc.error && acc.data) || [];
    const fotos = await mantFotosPorIncidencia(accidentes.map(x => x.id));
    const avPorInc = {};
    averias.forEach(a => { if (a.incidencia_id) avPorInc[a.incidencia_id] = a; });
    accidentes.forEach(x => { x.fotos = fotos[x.id] || []; x.averia = avPorInc[x.id] || null; });
  } catch (e) { /* sin accidentes: el resto de la pestaña se muestra igual */ }
  if (_fichaMat !== matricula) return; // se cambió de vehículo mientras cargaba
  const filtro = (_mantFicha && _mantFicha.matricula === matricula) ? _mantFicha.filtro : 'abiertas';
  _mantFicha = { matricula, averias, mants, revs, kmActual, incids, accidentes, filtro };
  _mantRenderAverias();
  _mantRenderMantenimiento();
}

// Datos de la ficha abierta (para cambiar de filtro sin volver a pedirlos)
let _mantFicha = null;

/** ¿A qué pestaña de la ficha llevar a quien pulsa el aviso de una matrícula? */
function mantPestanaFicha(matricula) {
  const r = mantResumen[matricula];
  return (r && (r.averias || r.incid)) ? 'averias' : 'mant';
}

function mantFiltrarAverias(filtro) {
  if (!_mantFicha) return;
  _mantFicha.filtro = filtro;
  _mantRenderAverias();
  document.querySelector(`#ficha-averias-content .mf-filtro[data-f="${filtro}"]`)?.focus();
}

// Cabecera oscura de cada bloque
function _mfCabecera(icono, titulo, extra, boton) {
  return `<div class="mf-head">
    ${icono}<h3>${titulo}</h3>${extra || ''}
    ${boton ? `<span class="mf-head-esp"></span>${boton}` : ''}
  </div>`;
}
const _MF_ICO_AVERIA = `<svg class="mf-ico av" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3zM12 10v4M12 17h.01"/></svg>`;
const _MF_ICO_REV    = `<svg class="mf-ico rev" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
const _MF_ICO_MANT   = `<svg class="mf-ico mt" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>`;
const _MF_ICO_ACC    = `<svg class="mf-ico av" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.3 5 5.2-2-2 5.2 5 2.3-5 2.3 2 5.2-5.2-2-2.3 5-2.3-5-5.2 2 2-5.2-5-2.3 5-2.3-2-5.2 5.2 2z"/></svg>`;
const _MF_ICO_INCID  = `<svg class="mf-ico av" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/></svg>`;

function _mfHace(iso) {
  if (!iso) return { txt: '', cls: '' };
  const d = -_mantDias(iso);
  return { txt: d <= 0 ? 'hoy' : `hace ${d} día${d === 1 ? '' : 's'}`, cls: d > 14 ? 'tarde' : '' };
}

// ── Pestaña AVERÍAS ──────────────────────────────────────────────────────────
function _mantRenderAverias() {
  const cont = document.getElementById('ficha-averias-content');
  if (!cont || !_mantFicha) return;
  const { matricula, averias, filtro } = _mantFicha;
  const accidentes = _mantFicha.accidentes || [];
  // Los accidentes tienen su propio bloque (con fotos), más abajo
  const incids = _mantFicha.incids.filter(i => i.tipo !== 'accidente' || !accidentes.some(x => x.id === i.id));
  _mantIncidsFicha = incids;
  const admin = _mantPuede();
  const mat = esc(matricula);
  const abiertas  = averias.filter(a => a.estado !== 'reparada');
  const inmov     = abiertas.filter(a => a.inmoviliza);
  const reparadas = averias.filter(a => a.estado === 'reparada');
  const enTaller  = abiertas.filter(a => a.estado === 'en_taller').length;
  let h = '';

  // Aviso: no puede circular
  if (inmov.length) {
    const cuales = inmov.slice(0, 3).map(a => `${esc(a.descripcion)} (${_mantFecha(a.fecha).substring(0, 5)})`).join(', ');
    h += `<div class="mf-aviso mal">${_MF_ICO_AVERIA}<span><strong>No puede circular:</strong> ${inmov.length === 1 ? 'una avería lo impide' : `${inmov.length} averías lo impiden`} · ${cuales}${inmov.length > 3 ? '…' : ''}</span></div>`;
  }

  // Incidencias pendientes que aún no son avería
  if (incids.length) {
    h += `<section class="mf-sec mf-sec-auto">
      ${_mfCabecera(_MF_ICO_INCID, 'INCIDENCIAS ACTIVAS', `<span class="mf-num">${incids.length}</span>`,
        `<button type="button" class="mf-btn-head" onclick="mantVerIncidenciasDe('${mat}')">Ver todas</button>`)}
      <div class="mf-lista">`;
    incids.forEach((i, idx) => {
      const t = MANT_TIPOS_INCID[i.tipo];
      const hace = _mfHace(i.fecha);
      h += `<div class="mf-incid">
        <span class="mant-pill ${t ? 'incid-' + i.tipo : 'incid-sin'}">${t ? esc(t.txt) : 'Sin tipo'}</span>
        <div class="mf-incid-txt"><strong>${esc(i.descripcion || '—')}</strong><span>Registrada por ${esc(i.responsable || '—')} · ${_mantFecha(i.fecha)}${hace.txt ? ' · ' + hace.txt : ''}</span></div>
        <button type="button" class="mf-btn" onclick="mantPasarIncidenciaAAveria(_mantIncidsFicha[${idx}])">Pasar a avería</button>
      </div>`;
    });
    h += `</div></section>`;
  }

  // Lista de averías
  const filtros = [
    ['abiertas',  'Abiertas', abiertas.length],
    ['inmov',     'Impiden circular', inmov.length],
    ['reparadas', 'Reparadas', reparadas.length]
  ];
  const chips = !averias.length ? '' : `<div class="mf-filtros" role="group" aria-label="Filtrar averías">${filtros.map(([f, txt, n]) =>
    `<button type="button" class="mf-filtro${filtro === f ? ' on' : ''}" data-f="${f}" aria-pressed="${filtro === f}" onclick="mantFiltrarAverias('${f}')">${txt} · ${n}</button>`).join('')}</div>`;
  const lista = filtro === 'reparadas' ? reparadas : filtro === 'inmov' ? inmov : abiertas;

  // Averías a la izquierda y accidentes y golpes a la derecha (en pantallas estrechas, uno debajo del otro)
  h += `<div class="mf-columnas mf-cols-av"><section class="mf-sec${lista.length ? ' mf-sec-llena' : ''}">
    ${_mfCabecera(_MF_ICO_AVERIA, 'AVERÍAS', chips,
      `<button type="button" class="mf-btn-head rojo" onclick="mantAbrirFormAveria('${mat}')">+ Dar parte de avería</button>`)}`;

  if (!lista.length) {
    if (filtro === 'abiertas') {
      h += `<div class="mf-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
        <div><strong>Sin averías abiertas</strong><span>${incids.length ? 'Revisa las incidencias activas.' : 'El vehículo puede circular.'}</span></div></div>`;
    } else {
      h += `<div class="mf-vacio">${filtro === 'inmov' ? 'Ninguna avería impide circular.' : 'No hay averías reparadas en el historial.'}</div>`;
    }
  } else {
    h += `<div class="mf-tabla-wrap"><table class="mf-tabla mf-tabla-av">
      <thead><tr><th>Estado</th><th>Avería</th><th>Parte de</th><th>Fecha</th><th class="der">Km</th><th class="der">${admin && filtro !== 'reparadas' ? 'Acciones' : ''}</th></tr></thead>
      <tbody>${lista.map(a => _mfFilaAveria(a, admin)).join('')}</tbody>
    </table></div>`;
  }
  const resumen = [`${abiertas.length} abierta${abiertas.length === 1 ? '' : 's'}`];
  if (enTaller) resumen.push(`${enTaller} en taller`);
  if (reparadas.length) resumen.push(`${reparadas.length} reparada${reparadas.length === 1 ? '' : 's'} en el historial`);
  h += `${averias.length ? `<div class="mf-pie"><span>${resumen.join(' · ')}</span></div>` : ''}</section>`;

  h += _mantHtmlAccidentes(accidentes, tienePermiso('inc_resolver')) + `</div>`;

  cont.innerHTML = h;
  if (typeof docsPintarMiniaturas === 'function') docsPintarMiniaturas(cont);
}

// ── Bloque ACCIDENTES (golpes) de la pestaña Averías ─────────────────────────
// Un accidente es una incidencia de tipo «accidente» (se da de alta desde el
// cuadrante). Aquí se ve su historial con las fotos, se pueden añadir más y
// un administrador lo marca como reparado (= resolver la incidencia).
function _mantAccPendiente(x) { return String(x.estado || '').toUpperCase() !== 'COMPLETADO'; }

function _mantHtmlAccidentes(accidentes, admin) {
  const pend = accidentes.filter(_mantAccPendiente);
  const lista = pend.concat(accidentes.filter(x => !_mantAccPendiente(x))); // pendientes primero
  const num = !accidentes.length ? '' : pend.length
    ? `<span class="mf-num rojo">${pend.length} pendiente${pend.length === 1 ? '' : 's'}</span>`
    : `<span class="mf-num gris">${accidentes.length}</span>`;
  const mat = esc(_mantFicha ? _mantFicha.matricula : '');
  const boton = `<button type="button" class="mf-btn-head rojo" onclick="mantDarParteAccidente('${mat}')">+ Dar parte de accidente</button>`;
  let h = `<section class="mf-sec mf-sec-auto mf-sec-acc">${_mfCabecera(_MF_ICO_ACC, 'ACCIDENTES Y GOLPES', num, boton)}`;
  if (!lista.length) {
    return h + `<div class="mf-vacio">Sin accidentes registrados.</div></section>`;
  }
  h += `<div class="mf-lista">`;
  lista.forEach(x => {
    const idx = accidentes.indexOf(x);
    const pendiente = _mantAccPendiente(x);
    const hace = _mfHace(x.fecha);
    const turno = x.turno === 'MANANA' ? 'mañana' : x.turno === 'TARDE' ? 'tarde' : '';
    let sub = `Parte de ${esc(x.responsable || '—')} · ${_mantFecha(x.fecha)}${turno ? ' · turno de ' + turno : ''}${pendiente && hace.txt ? ' · ' + hace.txt : ''}`;
    const revisado = !pendiente && x.resolucion === 'revisado';
    if (!pendiente) {
      sub += ` · ${revisado ? 'Revisado (sin reparar)' : 'Reparado'} el ${_mantFecha(String(x.fecha_resolucion || '').substring(0, 10))} por ${esc(x.resuelto_por || '—')}${x.comentario_resolucion ? ' · ' + esc(x.comentario_resolucion) : ''}`;
    }
    const av = x.averia;
    const avPill = av && pendiente ? `<span class="mant-pill av-${(MANT_ESTADOS[av.estado] || MANT_ESTADOS.abierta).cls}">Avería · ${(MANT_ESTADOS[av.estado] || MANT_ESTADOS.abierta).txt}</span>` : '';
    const fotos = x.fotos || [];
    const ico = n => (typeof _dIco === 'function') ? _dIco(n, 16, 2) : '';
    // Reparado: ya no se pueden añadir fotos
    const capado = pendiente ? '' : ' disabled';
    const clsFoto = pendiente ? 'mf-btn mf-btn-file' : 'mf-btn mf-btn-file capado';
    const tituloFoto = pendiente ? '' : ' title="Accidente reparado: ya no se pueden añadir fotos" aria-disabled="true"';
    h += `<div class="mf-acc${pendiente ? '' : ' cerrada'}">
      <div class="mf-acc-top">
        <span class="mant-pill ${pendiente ? 'av-abierta' : revisado ? 'acc-revisado' : 'av-reparada'}">${pendiente ? 'Pendiente' : revisado ? 'Revisado' : 'Reparado'}</span>${avPill}
        <div class="mf-incid-txt"><strong>${esc(x.descripcion || '—')}</strong><span>${sub}</span></div>
        <div class="mf-acciones">
          <label class="${clsFoto}"${tituloFoto}>${ico('camara')}Hacer foto<input type="file" accept="image/*" capture="environment"${capado} onchange="mantAccAnadirFotos(this, ${idx})"></label>
          <label class="${clsFoto}"${tituloFoto}>${ico('galeria')}Elegir fotos<input type="file" accept="image/*" multiple${capado} onchange="mantAccAnadirFotos(this, ${idx})"></label>
          ${pendiente && !av ? `<button type="button" class="mf-btn" onclick="mantPasarIncidenciaAAveria(_mantFicha.accidentes[${idx}])">Pasar a avería</button>` : ''}
          ${pendiente && admin && !(av && av.estado !== 'reparada') ? `<button type="button" class="mf-btn" onclick="mantCerrarAccidente(${idx},'revisado')" title="Se ha revisado y no se va a reparar">Revisado</button>` : ''}
          ${pendiente && admin ? `<button type="button" class="mf-btn oscuro" onclick="mantCerrarAccidente(${idx},'reparado')">✓ Reparado</button>` : ''}
          ${revisado && admin ? `<button type="button" class="mf-btn" onclick="mantAccidenteRevisadoAReparado(${idx})" title="Se revisó sin reparar y al final se ha reparado">✓ Marcar reparado</button>` : ''}
        </div>
      </div>
      <div class="mf-acc-fotos" id="mf-acc-fotos-${idx}">
        ${fotos.map(f => `<button type="button" class="mf-acc-foto" onclick="abrirVisorDoc('${esc(f.ref)}','${esc(f.nombre || '')}','imagen')" aria-label="Ver foto ${esc(f.nombre || '')}">
          <img data-path="${esc(f.path)}" alt="" loading="lazy"></button>`).join('')}
        <span class="mf-acc-nota" role="status">${fotos.length ? `${fotos.length} foto${fotos.length === 1 ? '' : 's'}` : 'Sin fotos todavía'}</span>
      </div>
    </div>`;
  });
  return h + `</div></section>`;
}

/**
 * Ficha → Averías → «+ Dar parte de accidente». Abre el mismo parte que el
 * cuadrante («Añadir incidencia» → Accidente), con las mismas condiciones:
 * solo en el cuadrante de hoy, con el vehículo disponible y sin otra
 * incidencia registrada en este turno.
 */
function mantDarParteAccidente(matricula) {
  if (!usuarioActual) { mostrarToast('Inicia sesión para dar parte', 'error'); return; }
  const v = _getVehiculo(matricula);
  const d = (typeof getDato === 'function') ? getDato(matricula) : {};
  const esHoy = typeof esFechaHoy === 'function' ? esFechaHoy() : true;
  let motivo = '';
  if (!esHoy) motivo = 'Solo se puede dar parte de un accidente en el cuadrante de hoy. Vuelve al día de hoy en el cuadrante e inténtalo de nuevo.';
  else if (v && v.bloqueado) motivo = 'El vehículo está NO DISPONIBLE. Si el golpe es nuevo, añade las fotos a la avería o al accidente que ya tiene abierto.';
  else if (d.incidencias && String(d.incidencias).trim()) motivo = 'Este vehículo ya tiene una incidencia registrada en este turno. Si es el mismo golpe, añade las fotos al accidente desde aquí.';
  if (motivo) { appAlert(motivo, { titulo: 'No se puede dar parte ahora', icono: '💥' }); return; }
  abrirModalIncidencia(matricula, { tipo: 'accidente' });
}

/** Nombre de la carpeta de fotos de un accidente (también se ve en Documentos → Fotos). */
function mantCarpetaAccidente(inc) {
  const p = String(inc.fecha || '').substring(0, 10).split('-');
  const fecha = p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : String(inc.fecha || '');
  const turno = inc.turno === 'MANANA' ? ' MAÑANA' : inc.turno ? ' ' + String(inc.turno).toUpperCase() : '';
  return `ACCIDENTE ${fecha}${turno}`;
}

/** Fotos enlazadas a esas incidencias: { incidencia_id: [{ id, path, nombre, ref }] } */
async function mantFotosPorIncidencia(ids) {
  const res = {};
  ids = (ids || []).filter(Boolean);
  if (!ids.length) return res;
  const { data, error } = await sb.from('documentos_vehiculo').select('id, path, nombre, incidencia_id, created_at')
    .in('incidencia_id', ids).order('created_at', { ascending: true });
  if (!error) (data || []).forEach(d => {
    (res[d.incidencia_id] = res[d.incidencia_id] || []).push({ id: d.id, path: d.path, nombre: d.nombre, ref: 'sb:' + d.path });
  });
  return res;
}

/**
 * Sube las fotos de un accidente. inc = { id, matricula, fecha, turno, descripcion }.
 * progreso(i, total) se llama antes de cada foto. Devuelve { ok, fallos[] }.
 */
async function mantSubirFotosAccidente(inc, files, progreso) {
  const carpeta = mantCarpetaAccidente(inc);
  let ok = 0; const fallos = [];
  for (let i = 0; i < files.length; i++) {
    if (progreso) progreso(i + 1, files.length);
    try {
      let { blob, nombre } = await docsComprimirImagen(files[i]);
      if (blob.size > DOCS_MAX_MB * 1024 * 1024) throw new Error(`supera los ${DOCS_MAX_MB} MB`);
      if (!blob.type) blob = new Blob([blob], { type: _docsMime(files[i]) });
      await docsSubirArchivo(inc.matricula, 'fotos', blob, nombre, { carpeta, incidencia_id: inc.id });
      ok++;
    } catch (e) { fallos.push(`${files[i].name}: ${e.message}`); }
  }
  if (ok) {
    // La carpeta lleva de comentario la descripción del accidente (solo al crearla)
    try {
      const { data: ya } = await sb.from('carpetas_fotos').select('id').eq('matricula', inc.matricula).eq('nombre', carpeta).maybeSingle();
      if (!ya) await sb.from('carpetas_fotos').insert({ matricula: inc.matricula, nombre: carpeta, comentario: inc.descripcion || '', creado_por: _mantUsuario() });
    } catch (e) { /* la carpeta se ve igual, sin comentario */ }
    registrarAccion('VEHICULO', 'Subir fotos', `${inc.matricula} · ${carpeta} · ${ok}`);
  }
  return { ok, fallos };
}

/** Solo imágenes; avisa si se eligió otra cosa. */
function mantSoloImagenes(fileList) {
  const todos = [...(fileList || [])];
  const imgs = todos.filter(f => /^image\//.test(f.type || (typeof _docsMime === 'function' ? _docsMime(f) : '')));
  if (todos.length && !imgs.length) mostrarToast('Solo se admiten imágenes', 'error');
  return imgs;
}

/** Ficha → Averías → Accidentes: añadir fotos a un accidente ya registrado. */
async function mantAccAnadirFotos(input, idx) {
  const inc = _mantFicha && _mantFicha.accidentes && _mantFicha.accidentes[idx];
  const files = mantSoloImagenes(input.files);
  input.value = '';
  if (!inc || !files.length) return;
  if (!_mantAccPendiente(inc)) { mostrarToast('El accidente ya está reparado: no se pueden añadir fotos', 'error'); return; }
  if (!usuarioActual) { mostrarToast('Inicia sesión para añadir fotos', 'error'); return; }
  const fila = input.closest('.mf-acc');
  const nota = fila && fila.querySelector('.mf-acc-nota');
  if (fila) fila.querySelectorAll('.mf-btn').forEach(b => b.classList.add('ocupado'));
  const r = await mantSubirFotosAccidente(inc, files, (i, n) => { if (nota) nota.textContent = `Subiendo ${i} de ${n}…`; });
  if (r.ok) mostrarToast(`✓ ${r.ok} foto${r.ok === 1 ? '' : 's'} añadida${r.ok === 1 ? '' : 's'} al accidente`, 'success');
  if (r.fallos.length) appAlert(r.fallos.map(esc).join('<br>'), { titulo: 'Algunas fotos no se subieron', icono: '⚠️' });
  _mantRefrescar(inc.matricula);
}

/**
 * Ficha → Averías → Accidentes: cerrar un accidente (resuelve la incidencia). Solo administradores.
 * modo 'reparado': se ha arreglado · modo 'revisado': se ha revisado y no se va a reparar.
 */
function mantCerrarAccidente(idx, modo) {
  const inc = _mantFicha && _mantFicha.accidentes && _mantFicha.accidentes[idx];
  if (!inc) return;
  const revisado = modo === 'revisado';
  const av = inc.averia && inc.averia.estado !== 'reparada';
  const cuerpo =
    `<div class="mant-resumen">${esc(inc.descripcion || '')}</div>` +
    `<div class="mant-item-meta" style="margin-top:-4px">Accidente del ${_mantFecha(inc.fecha)} · ${esc(inc.responsable || '—')}</div>` +
    _mantCampo('Comentario (opcional)', `<textarea name="comentario" rows="3" placeholder="${revisado ? 'Ej.: roce leve, no afecta…' : 'Taller, qué se ha reparado…'}"></textarea>`) +
    (revisado ? `<div class="mant-nota">El accidente queda cerrado como <strong>revisado, sin reparar</strong>. Si más adelante se repara, se puede marcar como reparado.</div>`
      : av ? `<div class="mant-nota">La avería enlazada se marcará también como reparada, con este comentario.</div>` : '');
  _mantModal(`Accidente ${revisado ? 'revisado' : 'reparado'} · ${_fichaMatReal(inc.matricula)}`, revisado ? '👁' : '✓', cuerpo,
    revisado ? 'Marcar como revisado' : 'Marcar como reparado', async form => {
    const comentario = form.comentario.value.trim();
    const resp = await fetch(API_URL, {
      method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ accion: 'resolverIncidencia', timestamp: inc.timestamp, matricula: inc.matricula, resueltoPor: _mantUsuario(), comentario, resolucion: revisado ? 'revisado' : 'reparado' })
    });
    const json = await resp.json();
    if (!json.ok) return 'No se pudo guardar: ' + (json.error || '');
    const desbloqueado = (typeof _aplicarDesbloqueoTrasResolver === 'function') && _aplicarDesbloqueoTrasResolver(json, inc.matricula);
    registrarAccion('INCIDENCIA', revisado ? 'Accidente revisado' : 'Resolver incidencia', `${inc.matricula} · ${(inc.descripcion || '').substring(0, 60)}${desbloqueado ? ' · desbloqueado' : ''}`);
    mostrarToast(`✓ Accidente marcado como ${revisado ? 'revisado' : 'reparado'}${desbloqueado ? ' · vehículo disponible de nuevo' : ''}`, 'success');
    if (typeof actualizarBotonIncidenciasPendientes === 'function') actualizarBotonIncidenciasPendientes();
    _mantRefrescar(inc.matricula);
    return null;
  });
}

/** Un accidente cerrado como «Revisado» que al final se ha reparado. Solo administradores. */
function mantAccidenteRevisadoAReparado(idx) {
  const inc = _mantFicha && _mantFicha.accidentes && _mantFicha.accidentes[idx];
  if (!inc || inc.resolucion !== 'revisado') return;
  const cuerpo =
    `<div class="mant-resumen">${esc(inc.descripcion || '')}</div>` +
    `<div class="mant-item-meta" style="margin-top:-4px">Revisado el ${_mantFecha(String(inc.fecha_resolucion || '').substring(0, 10))} por ${esc(inc.resuelto_por || '—')}${inc.comentario_resolucion ? ' · ' + esc(inc.comentario_resolucion) : ''}</div>` +
    _mantCampo('Comentario (opcional)', `<textarea name="comentario" rows="3" placeholder="Taller, qué se ha reparado…"></textarea>`);
  _mantModal(`Accidente reparado · ${_fichaMatReal(inc.matricula)}`, '✓', cuerpo, 'Marcar como reparado', async form => {
    const comentario = form.comentario.value.trim();
    const { error } = await sb.from('incidencias').update({
      resolucion: 'reparado', resuelto_por: _mantUsuario(), fecha_resolucion: new Date().toISOString(),
      comentario_resolucion: comentario || inc.comentario_resolucion || ''
    }).eq('id', inc.id);
    if (error) return 'No se pudo guardar: ' + error.message;
    registrarAccion('INCIDENCIA', 'Accidente revisado pasado a reparado', `${inc.matricula} · ${(inc.descripcion || '').substring(0, 60)}`);
    mostrarToast('✓ Accidente marcado como reparado', 'success');
    _mantRefrescar(inc.matricula);
    return null;
  });
}

function _mfFilaAveria(a, admin) {
  const est = MANT_ESTADOS[a.estado] || MANT_ESTADOS.abierta;
  const mat = esc(a.matricula);
  const reparada = a.estado === 'reparada';
  const hace = _mfHace(a.fecha);
  let sub;
  if (reparada) {
    sub = `Reparada el ${_mantFecha(a.fecha_cierre)} por ${esc(a.cerrado_por || '—')}${a.comentario_cierre ? ' · ' + esc(a.comentario_cierre) : ''}`;
  } else if (a.estado === 'en_taller') {
    sub = a.taller ? `En taller ${esc(a.taller)}` : 'En taller';
  } else {
    sub = 'Sin taller asignado';
  }
  if (a.taller && reparada) sub += ` · Taller: ${esc(a.taller)}`;
  if (a.coste != null) sub += ` · ${_mantEuros(a.coste)}`;

  let acciones = '';
  if (admin && !reparada) {
    acciones = `${a.estado === 'abierta' ? `<button type="button" class="mf-btn" onclick="mantAveriaEnTaller('${mat}','${esc(a.id)}')">Pasar a taller</button>` : ''}
      <button type="button" class="mf-btn oscuro" onclick="mantAbrirFormReparada('${mat}','${esc(a.id)}')">✓ Reparada</button>`;
  }
  return `<tr class="${a.inmoviliza && !reparada ? 'inmov' : ''}${reparada ? ' cerrada' : ''}">
    <td class="mf-estado">
      <span class="mant-pill av-${est.cls}">${est.txt}</span>
      ${a.inmoviliza && !reparada ? '<span class="mant-pill av-inmoviliza">No puede circular</span>' : ''}
    </td>
    <td><strong class="mf-tit">${esc(a.descripcion)}</strong><span class="mf-sub">${sub}</span></td>
    <td class="mf-quien">${esc(a.reportado_por || '—')}</td>
    <td class="mf-fecha">${_mantFecha(a.fecha)}${!reparada && hace.txt ? `<span class="mf-hace ${hace.cls}">${hace.txt}</span>` : ''}</td>
    <td class="mf-mono der">${a.km != null ? esc(Math.round(Number(a.km)).toLocaleString('es-ES')) : '—'}</td>
    <td class="der"><div class="mf-acciones">${acciones}</div></td>
  </tr>`;
}

// ── Pestaña MANTENIMIENTO ────────────────────────────────────────────────────
function _mantRenderMantenimiento() {
  const cont = document.getElementById('ficha-mant-content');
  if (!cont || !_mantFicha) return;
  const { matricula, mants, revs, kmActual } = _mantFicha;
  const admin = _mantPuede();
  const mat = esc(matricula);
  const orden = { vencida: 0, proxima: 1, ok: 2 };
  const revsEst = revs.map(r => Object.assign({}, r, _mantEstadoRevision(r, kmActual)))
    .sort((a, b) => orden[a.estado] - orden[b.estado] || String(a.fecha_limite || '9').localeCompare(String(b.fecha_limite || '9')));
  const vencidas = revsEst.filter(r => r.estado === 'vencida').length;
  const proximas = revsEst.filter(r => r.estado === 'proxima').length;
  const anio = String(new Date().getFullYear());
  const gastoAnio = mants.filter(m => String(m.fecha || '').startsWith(anio)).reduce((s, m) => s + (m.coste != null ? Number(m.coste) : 0), 0);
  const total = mants.reduce((s, m) => s + (m.coste != null ? Number(m.coste) : 0), 0);
  const urgente = revsEst[0];
  const ultimo = mants[0];
  let h = '';

  // Franja de resumen
  h += `<div class="mf-kpis">
    <div class="mf-kpi"><span class="mf-kpi-lbl">Kilometraje actual</span><span class="mf-kpi-num mono">${kmActual != null ? _mantKm(kmActual) : 'Sin datos'}</span></div>
    <div class="mf-kpi"><span class="mf-kpi-lbl">Revisión más urgente</span><span class="mf-kpi-txt ${urgente ? urgente.estado : ''}">${urgente ? `${esc(urgente.tipo)} · ${urgente.estado === 'vencida' ? 'vencida' : urgente.estado === 'proxima' ? 'próxima' : 'programada'}` : 'Ninguna programada'}</span></div>
    <div class="mf-kpi"><span class="mf-kpi-lbl">Último mantenimiento</span><span class="mf-kpi-txt">${ultimo ? `${esc(ultimo.tipo)} · ${_mantFecha(ultimo.fecha)}` : 'Ninguno registrado'}</span></div>
    <div class="mf-kpi"><span class="mf-kpi-lbl">Gasto en ${anio}</span><span class="mf-kpi-num mono">${_mantEuros(gastoAnio)}</span></div>
  </div>`;

  h += `<div class="mf-columnas">`;

  // Próximas revisiones
  const extraRev = vencidas ? `<span class="mf-num rojo">${vencidas} vencida${vencidas === 1 ? '' : 's'}</span>`
                 : proximas ? `<span class="mf-num ambar">${proximas} próxima${proximas === 1 ? '' : 's'}</span>` : '';
  h += `<section class="mf-sec">
    ${_mfCabecera(_MF_ICO_REV, 'PRÓXIMAS REVISIONES', extraRev,
      admin ? `<button type="button" class="mf-btn-head" onclick="mantAbrirFormRevision('${mat}')">+ Programar</button>` : '')}`;
  if (!revsEst.length) {
    h += `<div class="mf-vacio">No hay revisiones programadas.${admin ? ` <button type="button" class="adm-link mf-link" onclick="mantAbrirFormRevision('${mat}')">Programar una</button>` : ''}</div>`;
  } else {
    h += `<div class="mf-lista">`;
    revsEst.forEach(r => {
      const limites = [r.fecha_limite ? _mantFecha(r.fecha_limite) : '', r.km_limite != null ? _mantKm(r.km_limite) : ''].filter(Boolean).join(' o ');
      h += `<div class="mf-rev ${r.estado}">
        <div class="mf-rev-top">
          <span class="mant-pill rev-${r.estado}">${r.estado === 'vencida' ? 'Vencida' : r.estado === 'proxima' ? 'Próxima' : 'Programada'}</span>
          <strong class="mf-tit">${esc(r.tipo)}</strong>
          <span class="mf-rev-falta ${r.estado}">${esc(r.texto)}</span>
        </div>
        <div class="mf-rev-bot">
          <span class="mf-sub">Límite: <span class="mf-mono">${esc(limites || '—')}</span>${r.notas ? ' · ' + esc(r.notas) : ''}</span>
          ${admin ? `<span class="mf-acciones">
            <button type="button" class="mf-btn oscuro" onclick="mantAbrirFormMantenimiento('${mat}','${esc(r.id)}')">✓ Hecha</button>
            <button type="button" class="mf-btn" onclick="mantQuitarRevision('${mat}','${esc(r.id)}')">Quitar</button>
          </span>` : ''}
        </div>
      </div>`;
    });
    h += `</div>`;
  }
  h += `</section>`;

  // Mantenimientos realizados. Las revisiones de tacógrafo no se repiten aquí:
  // están en el apartado Tacógrafo de la ficha (siguen contando en el gasto de arriba).
  const vehM = typeof _getVehiculo === 'function' ? _getVehiculo(matricula) : null;
  const sepTaco = !!(vehM && vehM.tacografo);
  const lista = sepTaco ? mants.filter(m => m.tipo !== 'Tacógrafo') : mants;
  const taco = sepTaco ? mants.filter(m => m.tipo === 'Tacógrafo') : [];
  const totalLista = lista.reduce((s, m) => s + (m.coste != null ? Number(m.coste) : 0), 0);
  const notaTaco = taco.length ? `<div class="mf-pie mf-pie-taco"><span>${taco.length} revisi${taco.length === 1 ? 'ón' : 'ones'} de tacógrafo · ${_mantEuros(taco.reduce((s, m) => s + (m.coste != null ? Number(m.coste) : 0), 0))}</span><button type="button" class="adm-link mf-link" onclick="fichaTabSwitch('taco')">Ver en Tacógrafo →</button></div>` : '';
  h += `<section class="mf-sec mf-sec-ancha">
    ${_mfCabecera(_MF_ICO_MANT, 'MANTENIMIENTOS REALIZADOS', lista.length ? `<span class="mf-num gris">${lista.length}</span>` : '',
      admin ? `<button type="button" class="mf-btn-head" onclick="mantAbrirFormMantenimiento('${mat}')">+ Registrar</button>` : '')}`;
  if (!lista.length) {
    h += `<div class="mf-vacio">Todavía no hay mantenimientos registrados.</div>${notaTaco}`;
  } else {
    h += `<div class="mf-tabla-wrap"><table class="mf-tabla mf-tabla-mt">
      <thead><tr><th>Fecha</th><th>Trabajo</th><th>Taller</th><th class="der">Km</th><th class="der">Coste</th><th class="der">Documentos</th></tr></thead>
      <tbody>${lista.map(m => {
        // Documentos del mantenimiento: la factura y los adjuntos (certificados, etc.)
        const enlace = (path, nombre, txt) => `<button type="button" class="adm-link mf-link" title="${esc(nombre || '')}" onclick="abrirVisorDoc('sb:${esc(path)}','${esc(nombre || 'Documento')}','${/\.pdf$/i.test(nombre || '') ? 'pdf' : 'imagen'}')">${txt}</button>`;
        const adj = Array.isArray(m.adjuntos) ? m.adjuntos.filter(a => a && a.path) : [];
        const docsMt = (m.factura_path ? [enlace(m.factura_path, m.factura_nombre, adj.length ? 'Factura' : 'Ver')] : [])
          .concat(adj.map((a, i) => enlace(a.path, a.nombre, adj.length > 1 ? `Doc. ${i + 1}` : 'Certificado')));
        const fac = docsMt.length ? docsMt.join('') : '<span class="mf-sub">—</span>';
        const borrar = admin ? `<button type="button" class="mf-borrar" title="Eliminar este mantenimiento" aria-label="Eliminar este mantenimiento" onclick="mantBorrarMantenimiento('${mat}','${esc(m.id)}')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>` : '';
        return `<tr>
          <td class="mf-fecha">${_mantFecha(m.fecha)}</td>
          <td><strong class="mf-tit">${esc(m.tipo)}</strong>${m.descripcion ? `<span class="mf-sub">${esc(m.descripcion)}</span>` : ''}<span class="mf-sub">Registrado por ${esc(m.registrado_por || '—')}</span></td>
          <td class="mf-quien">${esc(m.taller || '—')}</td>
          <td class="mf-mono der">${m.km != null ? esc(Math.round(Number(m.km)).toLocaleString('es-ES')) : '—'}</td>
          <td class="mf-mono der fuerte">${m.coste != null ? _mantEuros(m.coste) : '—'}</td>
          <td class="der"><span class="mf-acciones">${fac}${borrar}</span></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>
    <div class="mf-pie"><span>${lista.length} mantenimiento${lista.length === 1 ? '' : 's'} · desde ${_mantFecha(lista[lista.length - 1].fecha)}</span><span>Gasto total: <strong class="mf-mono">${_mantEuros(totalLista)}</strong></span></div>${notaTaco}`;
  }
  h += `</section></div>`;

  cont.innerHTML = h;
}

// ── Ventanas de formulario ───────────────────────────────────────────────────
let _mantModalAbierto = null;

function _mantModal(titulo, icono, cuerpo, okTxt, alGuardar) {
  const ov = document.createElement('div');
  ov.className = 'mant-modal-ov';
  ov.innerHTML = `<div class="mant-modal" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
      <div class="mant-modal-head"><span class="mant-modal-ico">${icono}</span><span>${esc(titulo)}</span></div>
      <form class="mant-modal-body" novalidate>${cuerpo}
        <div class="mant-modal-error" hidden></div>
        <div class="mant-modal-pie">
          <button type="button" class="mant-btn-cancel">Cancelar</button>
          <button type="submit" class="mant-btn-ok">${okTxt}</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(ov);
  _mantModalAbierto = ov;
  const form = ov.querySelector('form');
  const btnOk = ov.querySelector('.mant-btn-ok');
  const errEl = ov.querySelector('.mant-modal-error');
  const cerrar = () => { if (ov.parentNode) ov.remove(); if (_mantModalAbierto === ov) _mantModalAbierto = null; };
  ov.querySelector('.mant-btn-cancel').onclick = cerrar;
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    errEl.hidden = true;
    const txt = btnOk.textContent;
    btnOk.disabled = true; btnOk.textContent = 'Guardando…';
    try {
      const err = await alGuardar(form);
      if (err) { errEl.textContent = err; errEl.hidden = false; }
      else cerrar();
    } catch (e) {
      errEl.textContent = 'No se pudo guardar: ' + (e.message || 'error de conexión'); errEl.hidden = false;
    } finally {
      btnOk.disabled = false; btnOk.textContent = txt;
    }
  });
  setTimeout(() => { const f = form.querySelector('input:not([type=hidden]),textarea,select'); if (f) f.focus(); }, 60);
  return ov;
}
// Escape cierra solo el formulario abierto, no la ficha que hay debajo
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && _mantModalAbierto) {
    e.stopImmediatePropagation(); e.preventDefault();
    _mantModalAbierto.remove(); _mantModalAbierto = null;
  }
}, true);

function _mantCampo(label, html, ayuda) {
  return `<label class="mant-campo"><span class="mant-lbl">${label}</span>${html}${ayuda ? `<span class="mant-ayuda">${ayuda}</span>` : ''}</label>`;
}

function _mantRefrescar(matricula) {
  if (_fichaMat === matricula) { mantCargarFicha(matricula); if (typeof fichaRefrescar === 'function') fichaRefrescar(matricula); }
  mantCargarResumen();
}

// ── Avería: dar parte (cualquier responsable) ────────────────────────────────
function mantAbrirFormAveria(matricula) {
  if (!usuarioActual) { mostrarToast('Inicia sesión para dar parte de una avería', 'error'); return; }
  const v = _getVehiculo(matricula);
  const yaBloqueado = !!v?.bloqueado;
  const cuerpo =
    _mantCampo('Qué le pasa *', `<textarea name="descripcion" rows="3" required placeholder="Ej.: pierde aceite por el cárter, no arranca, testigo de motor encendido…"></textarea>`) +
    `<div class="mant-fila">` +
      _mantCampo('Fecha', `<input type="date" name="fecha" value="${_mantHoyISO()}" max="${_mantHoyISO()}">`) +
      _mantCampo('Kilómetros', `<input type="text" name="km" inputmode="numeric" placeholder="Opcional">`) +
    `</div>` +
    `<label class="mant-check"><input type="checkbox" name="inmoviliza">
      <span><strong>El vehículo no puede circular</strong><br>
      ${yaBloqueado ? 'El vehículo ya está NO DISPONIBLE.' : 'Pasará a NO DISPONIBLE en el cuadrante hasta que se repare.'}</span></label>`;
  _mantModal(`Dar parte de avería · ${_fichaMatReal(matricula)}`, '⚠️', cuerpo, 'Dar parte', async form => {
    const descripcion = form.descripcion.value.trim().toUpperCase();
    if (!descripcion) { form.descripcion.focus(); return 'Describe qué le pasa al vehículo.'; }
    const inmoviliza = form.inmoviliza.checked;
    const fecha = form.fecha.value || _mantHoyISO();
    const bloquearAhora = inmoviliza && !!v && !v.bloqueado;
    const enviarCorreo = await preguntarEnviarCorreo(`Aviso de avería de ${_fichaMatReal(matricula)}.`);

    // 1) Incidencia de tipo Avería: así sale en "Incidencias pendientes", se
    //    envía el correo de aviso de siempre y, si no puede circular, se
    //    bloquea el vehículo (todo en la misma llamada que el formulario de
    //    incidencias).
    const resp = await fetch(API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' }, redirect: 'follow',
      body: JSON.stringify({
        accion: 'registrarIncidencia',
        bloquearVehiculo: bloquearAhora,
        enviarCorreo,
        incidencia: {
          timestamp: new Date().toISOString(), fecha, turno: turnoActual, matricula,
          descripcion, responsable: _mantUsuario(), estado: 'PENDIENTE', tipo: 'averia'
        }
      })
    });
    const json = await resp.json();
    if (!json.ok) return 'No se pudo guardar: ' + (json.error || 'error desconocido');

    // 2) La avería, enlazada a esa incidencia
    const { error } = await sb.from('averias').insert({
      matricula, descripcion, inmoviliza, estado: 'abierta', fecha,
      km: _mantNum(form.km.value),
      reportado_por: _mantUsuario(),
      bloqueo_aplicado: bloquearAhora,
      incidencia_id: json.id || null
    });
    if (error) {
      mostrarToast('La incidencia se registró, pero no se pudo guardar la avería en Mantenimiento: ' + error.message, 'error');
      return null;
    }

    // Reflejarlo ya en pantalla, sin esperar a recargar
    if (bloquearAhora) {
      v.bloqueado = true; v.motivo_bloqueo = descripcion; v.bloqueado_por = _mantUsuario();
      v.fecha_bloqueo = new Date().toISOString();
      if (typeof renderAdminVehiculos === 'function') { try { renderAdminVehiculos(); renderAdminStats(); } catch (e) {} }
    }
    if (typeof datos !== 'undefined' && fecha === fechaActual) {
      const key = `${matricula}|${turnoActual}|${fechaActual}`;
      if (!datos[key]) datos[key] = {};
      if (!datos[key].incidencias) datos[key].incidencias = descripcion;
    }
    if (typeof renderTabla === 'function') renderTabla();
    if (typeof actualizarBotonIncidenciasPendientes === 'function') actualizarBotonIncidenciasPendientes();
    const avisoCorreo = json.emailError || null;
    registrarAccion('MANTENIMIENTO', 'Parte de avería', `${matricula} · ${inmoviliza ? 'NO PUEDE CIRCULAR · ' : ''}${descripcion.substring(0, 80)}`);
    mostrarToast(inmoviliza ? `⛔ Avería registrada · ${_fichaMatReal(matricula)} no disponible` : '✓ Avería registrada', inmoviliza ? 'error' : 'success');
    if (avisoCorreo) appAlert(`La avería se ha registrado, pero no se pudo enviar el correo de aviso.<br><br><span style="color:#8899aa;font-size:12px">${esc(avisoCorreo)}</span>`, { titulo: 'Fallo al enviar correo electrónico', icono: '✉️⚠️' });
    _mantRefrescar(matricula);
    if (typeof abrirFichaVehiculo === 'function' && _fichaMat === matricula) _mantActualizarCabeceraFicha(matricula);
    return null;
  });
  if (typeof forzarMayusculas === 'function' && _mantModalAbierto) forzarMayusculas(_mantModalAbierto.querySelector('textarea[name="descripcion"]'));
}

// ── Avería: pasar a taller (admin) ───────────────────────────────────────────
async function mantAveriaEnTaller(matricula, id) {
  if (!_mantPuede()) return;
  await cargarTalleres();
  const cuerpo = _mantCampo('Taller', tallerSelectHtml());
  _mantModal('Pasar avería a taller', '🔧', cuerpo, 'Pasar a taller', async form => {
    const { error } = await sb.from('averias').update({
      estado: 'en_taller', taller: form.taller.value.trim() || null, updated_at: new Date().toISOString()
    }).eq('id', id);
    if (error) return 'No se pudo guardar: ' + error.message;
    registrarAccion('MANTENIMIENTO', 'Avería en taller', `${matricula}${form.taller.value.trim() ? ' · ' + form.taller.value.trim() : ''}`);
    mostrarToast('✓ Avería en taller', 'success');
    _mantRefrescar(matricula);
    const modalInc = document.getElementById('modal-incidencias-pendientes');
    if (modalInc && modalInc.classList.contains('open')) cargarIncidenciasPendientesModal();
    return null;
  });
}

// ── Avería: marcar como reparada (admin) ─────────────────────────────────────
async function mantAbrirFormReparada(matricula, id) {
  if (!_mantPuede()) return;
  const [{ data: a, error }] = await Promise.all([sb.from('averias').select('*').eq('id', id).single(), cargarTalleres()]);
  if (error || !a) { mostrarToast('No se pudo abrir la avería', 'error'); return; }
  const v = _getVehiculo(matricula);
  const desbloquear = a.bloqueo_aplicado && v?.bloqueado;
  const cuerpo =
    `<div class="mant-resumen">${esc(a.descripcion)}</div>` +
    `<div class="mant-fila">` +
      _mantCampo('Fecha de reparación', `<input type="date" name="fecha_cierre" value="${_mantHoyISO()}" max="${_mantHoyISO()}">`) +
      _mantCampo('Coste (€)', `<input type="text" name="coste" inputmode="decimal" placeholder="Opcional" value="${a.coste != null ? a.coste : ''}">`) +
    `</div>` +
    _mantCampo('Taller', tallerSelectHtml(a.taller)) +
    _mantCampo('Qué se ha hecho', `<textarea name="comentario" rows="2" placeholder="Opcional"></textarea>`) +
    (desbloquear ? `<div class="mant-nota">El vehículo volverá a estar <strong>disponible</strong> en el cuadrante.</div>` : '') +
    (a.incidencia_id ? `<div class="mant-nota">La incidencia del cuadrante de la que viene esta avería se marcará como <strong>resuelta</strong>.</div>` : '');
  _mantModal('Marcar avería como reparada', '✅', cuerpo, 'Marcar reparada', async form => {
    const { error: e1 } = await sb.from('averias').update({
      estado: 'reparada',
      fecha_cierre: form.fecha_cierre.value || _mantHoyISO(),
      coste: _mantNum(form.coste.value),
      taller: form.taller.value.trim() || null,
      comentario_cierre: form.comentario.value.trim() || null,
      cerrado_por: _mantUsuario(),
      updated_at: new Date().toISOString()
    }).eq('id', id);
    if (e1) return 'No se pudo guardar: ' + e1.message;

    // ¿Se puede volver a dejar disponible? Solo si esta avería lo bloqueó y no
    // queda otra avería abierta que también lo inmovilice.
    let desbloqueado = false;
    if (desbloquear) {
      const { data: otras } = await sb.from('averias').select('id')
        .eq('matricula', matricula).neq('estado', 'reparada').eq('inmoviliza', true);
      if (!otras || !otras.length) {
        const { error: e2 } = await sb.from('vehiculos').update({
          bloqueado: false, motivo_bloqueo: '', bloqueado_por: '', fecha_bloqueo: null
        }).eq('matricula', matricula);
        if (!e2) {
          v.bloqueado = false; v.motivo_bloqueo = ''; v.bloqueado_por = ''; v.fecha_bloqueo = '';
          desbloqueado = true;
          if (typeof renderAdminVehiculos === 'function') { try { renderAdminVehiculos(); renderAdminStats(); } catch (e) {} }
        }
      } else {
        mostrarToast('Sigue NO DISPONIBLE: tiene otra avería que le impide circular', 'info');
      }
    }
    // Resolver la incidencia de la que viene la avería (si sigue pendiente)
    let incidenciaResuelta = false;
    if (a.incidencia_id) {
      const comentario = form.comentario.value.trim();
      const { data: incs, error: e3 } = await sb.from('incidencias').update({
        estado: 'COMPLETADO',
        resuelto_por: _mantUsuario(),
        fecha_resolucion: new Date().toISOString(),
        comentario_resolucion: 'Avería reparada' + (comentario ? ': ' + comentario : '')
      }).eq('id', a.incidencia_id).neq('estado', 'COMPLETADO').select('id');
      incidenciaResuelta = !e3 && incs && incs.length > 0;
      if (incidenciaResuelta) {
        if (typeof actualizarBotonIncidenciasPendientes === 'function') actualizarBotonIncidenciasPendientes();
        const modalInc = document.getElementById('modal-incidencias-pendientes');
        if (modalInc && modalInc.classList.contains('open') && typeof cargarIncidenciasPendientesModal === 'function') cargarIncidenciasPendientesModal();
      }
    }
    registrarAccion('MANTENIMIENTO', 'Avería reparada', `${matricula}${desbloqueado ? ' · vuelve a estar disponible' : ''}${incidenciaResuelta ? ' · incidencia resuelta' : ''} · ${a.descripcion.substring(0, 60)}`);
    mostrarToast((desbloqueado ? `✓ Reparada · ${_fichaMatReal(matricula)} disponible de nuevo` : '✓ Avería reparada') + (incidenciaResuelta ? ' · incidencia resuelta' : ''), 'success');
    _mantRefrescar(matricula);
    _mantActualizarCabeceraFicha(matricula);
    return null;
  });
}

// ── Mantenimiento realizado (admin) ──────────────────────────────────────────
async function mantAbrirFormMantenimiento(matricula, revisionId, tipoInicial) {
  if (!_mantPuede(tipoInicial)) { avisoSinPermiso(); return; }
  let rev = null;
  if (revisionId) {
    const { data } = await sb.from('revisiones_programadas').select('*').eq('id', revisionId).maybeSingle();
    rev = data || null;
  }
  const [kmActual] = await Promise.all([_mantKmActual(matricula), cargarTalleres()]);
  const tipoSel = rev ? rev.tipo : tipoInicial;
  // Tacógrafo: la próxima revisión se propone a 2 años
  const prox2 = (() => { const d = new Date(); d.setFullYear(d.getFullYear() + 2); return d.toISOString().slice(0, 10); })();
  const opciones = MANT_TIPOS.map(t => `<option${tipoSel === t ? ' selected' : ''}>${t}</option>`).join('')
    + (rev && !MANT_TIPOS.includes(rev.tipo) ? `<option selected>${esc(rev.tipo)}</option>` : '');
  const cuerpo =
    `<div class="mant-fila">` +
      _mantCampo('Tipo *', `<select name="tipo">${opciones}</select>`) +
      _mantCampo('Fecha', `<input type="date" name="fecha" value="${_mantHoyISO()}" max="${_mantHoyISO()}">`) +
    `</div>` +
    _mantCampo('Detalle', `<textarea name="descripcion" rows="2" placeholder="Qué se ha hecho (opcional)"></textarea>`) +
    `<div class="mant-fila">` +
      _mantCampo('Kilómetros', `<input type="text" name="km" inputmode="numeric" value="${kmActual != null ? Math.round(kmActual) : ''}" placeholder="Opcional">`) +
      _mantCampo('Coste (€)', `<input type="text" name="coste" inputmode="decimal" placeholder="Opcional">`) +
    `</div>` +
    _mantCampo('Taller', tallerSelectHtml()) +
    _mantCampo('Factura', `<input type="file" name="factura" accept=".pdf,image/*">`) +
    _mantCampo('Certificado u otro documento', `<input type="file" name="certificado" accept=".pdf,image/*">`, 'PDF o foto. Factura y certificado quedan guardados con este mantenimiento.') +
    `<fieldset class="mant-prox"><legend>Programar la próxima (opcional)</legend><div class="mant-fila">` +
      _mantCampo('Fecha', `<input type="date" name="prox_fecha" min="${_mantHoyISO()}"${tipoSel === 'Tacógrafo' ? ` value="${prox2}"` : ''}>`) +
      _mantCampo('Kilómetros', `<input type="text" name="prox_km" inputmode="numeric" placeholder="Ej.: ${kmActual != null ? Math.round(kmActual + 30000) : '250000'}">`) +
    `</div></fieldset>`;
  _mantModal(`Registrar mantenimiento · ${_fichaMatReal(matricula)}`, '🛠️', cuerpo, 'Guardar', async form => {
    const tipo = form.tipo.value;
    const fecha = form.fecha.value || _mantHoyISO();
    const archivo = form.factura.files && form.factura.files[0];
    const certif = form.certificado.files && form.certificado.files[0];
    const maxMB = typeof DOCS_MAX_MB !== 'undefined' ? DOCS_MAX_MB : 15;
    if (archivo && archivo.size > maxMB * 1024 * 1024) return `La factura ocupa demasiado (máx. ${maxMB} MB).`;
    if (certif && certif.size > maxMB * 1024 * 1024) return `El certificado ocupa demasiado (máx. ${maxMB} MB).`;
    const proxKm = _mantNum(form.prox_km.value);
    const proxFecha = form.prox_fecha.value || null;

    let factura_path = null, factura_nombre = null;
    if (archivo) {
      const ext = (archivo.name.split('.').pop() || 'pdf').toLowerCase();
      factura_nombre = `Factura ${tipo} ${_mantFecha(fecha).replace(/\//g, '-')}.${ext}`;
      factura_path = await docsSubirArchivo(matricula, 'mantenimiento', archivo, factura_nombre); // va con el mantenimiento, no sale en Documentos
    }
    // Certificado (u otro documento): va en "adjuntos" del mantenimiento
    const adjuntos = [];
    if (certif) {
      const ext = (certif.name.split('.').pop() || 'pdf').toLowerCase();
      const nombre = `Certificado ${tipo} ${_mantFecha(fecha).replace(/\//g, '-')}.${ext}`;
      adjuntos.push({ path: await docsSubirArchivo(matricula, 'mantenimiento', certif, nombre), nombre });
    }
    const { error } = await sb.from('mantenimientos').insert({
      matricula, tipo, fecha,
      descripcion: form.descripcion.value.trim() || null,
      km: _mantNum(form.km.value),
      coste: _mantNum(form.coste.value),
      taller: form.taller.value.trim() || null,
      factura_path, factura_nombre, adjuntos,
      registrado_por: _mantUsuario()
    });
    if (error) return 'No se pudo guardar: ' + error.message;

    if (rev) {
      await sb.from('revisiones_programadas').update({
        activa: false, completada_por: _mantUsuario(), fecha_completada: fecha
      }).eq('id', rev.id);
    }
    if (proxFecha || proxKm != null) {
      await sb.from('revisiones_programadas').insert({
        matricula, tipo, fecha_limite: proxFecha, km_limite: proxKm, creado_por: _mantUsuario()
      });
    }
    registrarAccion('MANTENIMIENTO', 'Mantenimiento registrado', `${matricula} · ${tipo}${rev ? ' · revisión completada' : ''}`);
    mostrarToast('✓ Mantenimiento registrado', 'success');
    _mantRefrescar(matricula);
    return null;
  });
}

async function mantBorrarMantenimiento(matricula, id) {
  if (!_mantPuede()) return;
  const ok = await appConfirm('Se eliminará este mantenimiento del historial. Sus documentos (factura, certificados…) pasan a Documentos (Otros).', { titulo: '¿Eliminar mantenimiento?', icono: '🗑️', labelOk: 'Eliminar', peligro: true });
  if (!ok) return;
  // La factura y los adjuntos no se pierden: vuelven a Documentos como "Otros"
  const { data: mt } = await sb.from('mantenimientos').select('factura_path, adjuntos').eq('id', id).maybeSingle();
  const paths = mt ? [mt.factura_path].concat((Array.isArray(mt.adjuntos) ? mt.adjuntos : []).map(a => a && a.path)).filter(Boolean) : [];
  if (paths.length) await sb.from('documentos_vehiculo').update({ categoria: 'otros' }).in('path', paths);
  const { error } = await sb.from('mantenimientos').delete().eq('id', id);
  if (error) { mostrarToast('No se pudo eliminar: ' + error.message, 'error'); return; }
  registrarAccion('MANTENIMIENTO', 'Mantenimiento eliminado', matricula);
  mostrarToast('Mantenimiento eliminado', 'info');
  _mantRefrescar(matricula);
}

// ── Revisión programada (admin) ──────────────────────────────────────────────
async function mantAbrirFormRevision(matricula, tipoInicial) {
  if (!_mantPuede(tipoInicial)) { avisoSinPermiso(); return; }
  const kmActual = await _mantKmActual(matricula);
  const cuerpo =
    _mantCampo('Tipo *', `<select name="tipo">${MANT_TIPOS.map(t => `<option${t === tipoInicial ? ' selected' : ''}>${t}</option>`).join('')}</select>`) +
    `<div class="mant-fila">` +
      _mantCampo('Antes de la fecha', `<input type="date" name="fecha_limite" min="${_mantHoyISO()}">`) +
      _mantCampo('O antes de los km', `<input type="text" name="km_limite" inputmode="numeric" placeholder="${kmActual != null ? 'Ahora: ' + Math.round(kmActual).toLocaleString('es-ES') : 'Ej.: 250000'}">`) +
    `</div>` +
    `<div class="mant-ayuda" style="margin:-4px 0 10px">Pon una fecha, unos kilómetros o las dos cosas. Se avisa ${MANT_AVISO_DIAS} días o ${MANT_AVISO_KM.toLocaleString('es-ES')} km antes.</div>` +
    _mantCampo('Notas', `<input type="text" name="notas" placeholder="Opcional">`);
  _mantModal(`Programar revisión · ${_fichaMatReal(matricula)}`, '📅', cuerpo, 'Programar', async form => {
    const fecha_limite = form.fecha_limite.value || null;
    const km_limite = _mantNum(form.km_limite.value);
    if (!fecha_limite && km_limite == null) return 'Indica una fecha o unos kilómetros.';
    const { error } = await sb.from('revisiones_programadas').insert({
      matricula, tipo: form.tipo.value, fecha_limite, km_limite,
      notas: form.notas.value.trim() || null, creado_por: _mantUsuario()
    });
    if (error) return 'No se pudo guardar: ' + error.message;
    registrarAccion('MANTENIMIENTO', 'Revisión programada', `${matricula} · ${form.tipo.value}`);
    mostrarToast('✓ Revisión programada', 'success');
    _mantRefrescar(matricula);
    return null;
  });
}

async function mantQuitarRevision(matricula, id) {
  if (!_mantPuede()) return;
  const ok = await appConfirm('La revisión dejará de avisar. Si ya se ha hecho, usa mejor "Hecha: registrar mantenimiento".', { titulo: '¿Quitar revisión programada?', icono: '📅', labelOk: 'Quitar' });
  if (!ok) return;
  const { error } = await sb.from('revisiones_programadas').update({ activa: false }).eq('id', id);
  if (error) { mostrarToast('No se pudo quitar: ' + error.message, 'error'); return; }
  registrarAccion('MANTENIMIENTO', 'Revisión quitada', matricula);
  _mantRefrescar(matricula);
}

// Repinta las etiquetas de la cabecera de la ficha (Bloqueado, Avería…) sin
// cambiar de pestaña.
function _mantActualizarCabeceraFicha(matricula) {
  if (typeof fichaRefrescar === 'function') fichaRefrescar(matricula);
}

// Refresco periódico del aviso del cuadrante (por si otro equipo registra algo)
setInterval(() => { if (usuarioActual && !document.hidden) mantCargarResumen(); }, 5 * 60 * 1000);

// ── Avería registrada desde el formulario de incidencia ("Es una avería") ────
async function mantRegistrarAveriaDesdeIncidencia(matricula, descripcion, bloqueado, incidenciaId) {
  try {
    const { error } = await sb.from('averias').insert({
      matricula, descripcion, estado: 'abierta', inmoviliza: !!bloqueado, bloqueo_aplicado: !!bloqueado,
      fecha: _mantHoyISO(), reportado_por: _mantUsuario(), incidencia_id: incidenciaId || null
    });
    if (error) throw error;
    registrarAccion('MANTENIMIENTO', 'Parte de avería', `${matricula} · desde incidencia${bloqueado ? ' · NO PUEDE CIRCULAR' : ''} · ${descripcion.substring(0, 60)}`);
    mantCargarResumen();
  } catch (e) {
    mostrarToast('La incidencia se guardó, pero no se pudo registrar la avería en Mantenimiento', 'error');
  }
}

// ── Incidencias ↔ averías (lista de Incidencias pendientes) ──────────────────
const MANT_TIPOS_INCID = {
  averia:    { emoji: '🔧', txt: 'Avería' },
  accidente: { emoji: '💥', txt: 'Accidente' },
  revision:  { emoji: '📅', txt: 'Revisión' },
  otro:      { emoji: '📝', txt: 'Otro' }
};

/** «21/12 · 2 días»: desde cuándo está en el taller (la fecha la pone Supabase sola). '' si no está o no consta. */
function mantEnTallerDesde(a) {
  const f = a && a.estado === 'en_taller' ? String(a.fecha_taller || '').substring(0, 10) : '';
  if (!f) return '';
  const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(f + 'T00:00:00')) / 864e5);
  return `${f.slice(8)}/${f.slice(5, 7)} · ${d <= 0 ? 'hoy' : d === 1 ? '1 día' : d + ' días'}`;
}

/** Averías enlazadas a esas incidencias: { incidencia_id: { id, estado, taller, fecha_taller } } */
async function mantAveriasPorIncidencia(ids) {
  const res = {};
  ids = (ids || []).filter(Boolean);
  if (!ids.length) return res;
  const { data, error } = await sb.from('averias').select('id, incidencia_id, estado, taller, fecha_taller').in('incidencia_id', ids);
  if (!error) (data || []).forEach(a => { res[a.incidencia_id] = a; });
  return res;
}

/** Cambia el tipo de una incidencia ya registrada (p. ej. las antiguas, sin tipo). */
async function mantCambiarTipoIncidencia(incidenciaId, tipo, selectEl) {
  const { error } = await sb.from('incidencias').update({ tipo: tipo || null }).eq('id', incidenciaId);
  if (error) { mostrarToast('No se pudo cambiar el tipo: ' + error.message, 'error'); return; }
  if (selectEl) selectEl.dataset.tipo = tipo || '';
  mostrarToast('✓ Tipo actualizado', 'success');
}

/** Crea una avería a partir de una incidencia pendiente y las deja enlazadas. */
function mantPasarIncidenciaAAveria(inc) {
  if (!usuarioActual || !inc) return;
  const v = _getVehiculo(inc.matricula);
  const bloqueadoPorEsta = !!(v && v.bloqueado);
  const cuerpo =
    `<div class="mant-resumen">${esc(inc.descripcion || '')}</div>` +
    `<div class="mant-item-meta" style="margin-top:-4px">Incidencia del ${_mantFecha(inc.fecha)} · ${esc(inc.responsable || '—')}</div>` +
    `<label class="mant-check"><input type="checkbox" name="inmoviliza"${bloqueadoPorEsta ? ' checked' : ''}>
      <span><strong>El vehículo no puede circular</strong><br>
      ${bloqueadoPorEsta ? 'Ya está NO DISPONIBLE; volverá a estar disponible cuando se repare.' : 'Pasará a NO DISPONIBLE en el cuadrante hasta que se repare.'}</span></label>` +
    `<div class="mant-nota">Cuando la avería se marque como reparada, esta incidencia se resolverá sola.</div>`;
  _mantModal(`Pasar a avería · ${_fichaMatReal(inc.matricula)}`, '🔧', cuerpo, 'Pasar a avería', async form => {
    // Evitar duplicados: una incidencia solo puede tener una avería
    const { data: yaExiste } = await sb.from('averias').select('id').eq('incidencia_id', inc.id).limit(1);
    if (yaExiste && yaExiste.length) {
      _mantRefrescar(inc.matricula);
      if (typeof cargarIncidenciasPendientesModal === 'function') cargarIncidenciasPendientesModal();
      return 'Esta incidencia ya está pasada a avería.';
    }
    const inmoviliza = form.inmoviliza.checked;
    let bloqueoAplicado = inmoviliza && !!(v && v.bloqueado);
    if (inmoviliza && v && !v.bloqueado) {
      const enviarCorreo = await preguntarEnviarCorreo(`Aviso de vehículo bloqueado: ${_fichaMatReal(inc.matricula)}.`);
      const resp = await fetch(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, redirect: 'follow',
        body: JSON.stringify({ accion: 'bloquearVehiculo', matricula: inc.matricula, motivo: 'Avería: ' + (inc.descripcion || ''), bloqueado_por: _mantUsuario(), enviarCorreo })
      });
      const json = await resp.json();
      if (!json.ok) return 'No se pudo bloquear el vehículo: ' + (json.error || '');
      v.bloqueado = true; v.motivo_bloqueo = 'Avería: ' + (inc.descripcion || ''); v.bloqueado_por = _mantUsuario();
      v.fecha_bloqueo = json.fecha_bloqueo || new Date().toISOString();
      bloqueoAplicado = true;
      if (typeof renderTabla === 'function') renderTabla();
    }
    const { error } = await sb.from('averias').insert({
      matricula: inc.matricula, descripcion: inc.descripcion || '(sin descripción)', estado: 'abierta',
      fecha: inc.fecha || _mantHoyISO(), inmoviliza, bloqueo_aplicado: bloqueoAplicado,
      reportado_por: inc.responsable || _mantUsuario(), incidencia_id: inc.id
    });
    if (error) return 'No se pudo guardar: ' + error.message;
    // Solo se pone el tipo "Avería" si no tenía ninguno (un accidente sigue siendo accidente)
    await sb.from('incidencias').update({ tipo: 'averia' }).eq('id', inc.id).is('tipo', null);
    registrarAccion('MANTENIMIENTO', 'Incidencia pasada a avería', `${inc.matricula} · ${(inc.descripcion || '').substring(0, 60)}`);
    mostrarToast('✓ Incidencia pasada a avería', 'success');
    _mantRefrescar(inc.matricula);  // repinta la ficha (si está abierta) y el aviso del cuadrante
    const modalInc = document.getElementById('modal-incidencias-pendientes');
    if (modalInc && modalInc.classList.contains('open') && typeof cargarIncidenciasPendientesModal === 'function') cargarIncidenciasPendientesModal();
    return null;
  });
}

// ════════════════════════════════════════════════════════════════════════════
// VENTANA "¿QUÉ QUIERES AÑADIR?" (botón "Añadir Incidencia" del cuadrante)
// Permite registrar desde el cuadrante: incidencia del turno, avería o accidente.
// ════════════════════════════════════════════════════════════════════════════
let _mantMenuAbierto = null;

function _mantCerrarMenu(devolverFoco) {
  if (!_mantMenuAbierto) return;
  const b = _mantMenuAbierto._boton;
  _mantMenuAbierto.remove();
  _mantMenuAbierto = null;
  if (devolverFoco && b && document.body.contains(b)) b.focus();
}

/** Incidencias sin resolver del vehículo, con el estado de su avería (y las averías sueltas), la más reciente primero. */
async function _mantActivasDe(matricula) {
  const [inc, av] = await Promise.all([
    sb.from('incidencias').select('id, fecha, descripcion, tipo, estado').eq('matricula', matricula),
    sb.from('averias').select('id, incidencia_id, fecha, descripcion, estado, taller').eq('matricula', matricula)
  ]);
  if (inc.error || av.error) throw (inc.error || av.error);
  const incids = inc.data || [], averias = av.data || [];
  const filas = incids.filter(i => String(i.estado || '').toUpperCase() !== 'COMPLETADO')
    .map(i => ({ ...i, av: averias.find(a => a.incidencia_id === i.id) }));
  const sueltas = averias.filter(a => a.estado !== 'reparada' && !incids.some(i => i.id === a.incidencia_id))
    .map(a => ({ fecha: a.fecha, descripcion: a.descripcion, tipo: 'averia', av: a, suelta: true }));
  return [...filas, ...sueltas].sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}

function _mantHtmlActivas(filas) {
  const n = filas.length, MAX = 3;
  return `
    <div class="mant-act-cab"><span>⚠️ Ya tiene ${n} incidencia${n === 1 ? '' : 's'} activa${n === 1 ? '' : 's'}</span>
      <button type="button" data-accion="${filas.some(f => !f.suelta) ? 'activas' : 'averias'}">Ver</button></div>
    ${filas.slice(0, MAX).map(f => {
      const dias = f.fecha ? -_mantDias(f.fecha) : null;
      const hace = _mfHace(f.fecha).txt;
      const tipo = MANT_TIPOS_INCID[f.tipo] || (f.av ? MANT_TIPOS_INCID.averia : { emoji: '⚠️', txt: 'Incidencia' });
      const estado = !f.av || f.av.estado === 'abierta' ? 'Sin gestionar'
        : f.av.estado === 'en_taller' ? 'En taller' + (f.av.taller ? ': ' + f.av.taller : '') : 'Reparada, sin cerrar';
      return `<div class="mant-act-fila">
        <div><b>${esc(f.descripcion || 'Sin descripción')}</b><span${dias > 3 ? ' class="tarde"' : ''}>${hace.charAt(0).toUpperCase() + hace.slice(1)}</span></div>
        <small>${tipo.emoji} ${tipo.txt} · <strong>${esc(estado)}</strong></small>
      </div>`;
    }).join('')}
    ${n > MAX ? `<div class="mant-act-mas">Y ${n - MAX} más</div>` : ''}`;
}

function mantMenuAnadir(boton, matricula) {
  _mantCerrarMenu();
  if (!usuarioActual) { mostrarToast('Inicia sesión para añadir', 'error'); return; }

  const v = _getVehiculo(matricula);
  const d = (typeof getDato === 'function') ? getDato(matricula) : {};
  const esHoy = typeof esFechaHoy === 'function' ? esFechaHoy() : true;
  const yaTieneIncid = !!(d.incidencias && String(d.incidencias).trim());

  let motivoIncid = '';
  if (!esHoy) motivoIncid = 'Solo hoy';
  else if (v?.bloqueado) motivoIncid = 'No disponible';
  else if (yaTieneIncid) motivoIncid = 'Ya registrada';

  const tile = (accion, emoji, titulo, sub, deshabilitado) =>
    `<button type="button" class="mant-tile" data-accion="${accion}"${deshabilitado ? ' disabled' : ''}>
      <span class="mant-tile-emoji" aria-hidden="true">${emoji}</span>
      <span class="mant-tile-tit">${titulo}</span>
      <span class="mant-tile-sub">${sub}</span>
    </button>`;

  // Las que ya se sabe que tiene (por el icono del cuadrante): se les guarda el sitio para que
  // los botones no se muevan cuando llegue el detalle
  const res = mantResumen[matricula];
  const nPrevistas = res ? res.averias + res.incid : 0;

  const ov = document.createElement('div');
  ov.className = 'mant-anadir-ov';
  ov.innerHTML = `
    <div class="mant-anadir" role="dialog" aria-modal="true" aria-labelledby="mant-anadir-tit">
      <div class="mant-anadir-head">
        <div>
          <div class="mant-anadir-tit" id="mant-anadir-tit">¿Qué quieres añadir?</div>
          <div class="mant-anadir-mat">${esc(_fichaMatReal(matricula))}<span>${esc(v ? v.tipo + (v.nota ? ' · ' + v.nota : '') : '')}</span></div>
        </div>
        <button type="button" class="mant-anadir-x" data-accion="cerrar" aria-label="Cerrar">✕</button>
      </div>
      <div class="mant-anadir-body">
        <div class="mant-act" role="status"${nPrevistas ? '' : ' hidden'}>
          <div class="mant-act-cab"><span>⚠️ Comprobando incidencias activas…</span></div>
          ${'<div class="mant-act-fila"><div><b>&nbsp;</b></div><small>&nbsp;</small></div>'.repeat(Math.min(3, nPrevistas))}
        </div>
        <div class="mant-tiles tres">
          ${tile('incidencia', '⚠️', 'Incidencia', motivoIncid || 'Del turno de hoy', !!motivoIncid)}
          ${tile('averia', '🔧', 'Avería', 'Dar parte')}
          ${tile('accidente', '💥', 'Accidente', motivoIncid || 'Dar parte', !!motivoIncid)}
        </div>
      </div>
      <div class="mant-anadir-pie">
        <button type="button" class="mant-anadir-link" data-accion="ficha">🗂️ Ver mantenimiento del vehículo</button>
        <button type="button" class="mant-anadir-cancel" data-accion="cerrar">Cancelar</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  ov._boton = boton;
  _mantMenuAbierto = ov;

  ov.addEventListener('click', e => {
    // Un clic fuera NO cierra la ventana: solo «Cancelar».
    const b = e.target.closest('[data-accion]');
    if (!b || b.disabled) return;
    const accion = b.dataset.accion;
    _mantCerrarMenu(accion === 'cerrar');
    switch (accion) {
      case 'incidencia': abrirModalIncidencia(matricula); break;
      case 'averia':     mantAbrirFormAveria(matricula); break;
      case 'accidente':  abrirModalIncidencia(matricula, { tipo: 'accidente' }); break;
      case 'ficha':      abrirFichaVehiculo(matricula); fichaTabSwitch(mantPestanaFicha(matricula)); break;
      case 'activas':    mantVerIncidenciasDe(matricula); break;
      case 'averias':    abrirFichaVehiculo(matricula); fichaTabSwitch('averias'); break;
    }
  });

  const act = ov.querySelector('.mant-act');
  _mantActivasDe(matricula).then(filas => {
    act.hidden = !filas.length;
    if (filas.length) act.innerHTML = _mantHtmlActivas(filas);
  }).catch(() => {
    act.hidden = false;
    act.innerHTML = '<div class="mant-act-cab"><span>⚠️ No se ha podido comprobar si tiene incidencias activas</span></div>';
  });

  const primero = ov.querySelector('.mant-tile:not([disabled])');
  if (primero) primero.focus();
}

// Escape cierra la ventana; con las flechas se pasa de una opción a otra
window.addEventListener('keydown', e => {
  if (!_mantMenuAbierto) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); _mantCerrarMenu(true); return; }
  if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    const ops = [..._mantMenuAbierto.querySelectorAll('.mant-tile:not([disabled])')];
    const i = ops.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const paso = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    ops[(i + paso + ops.length) % ops.length].focus();
  }
}, true);
