// ════════════════════════════════════════════════════════════════════════════
// ASIGNACIONES HABITUALES
// - Cada conductor pertenece a un equipo: turno 1, turno 2 o sin turno
//   (columna conductores.turno).
// - Cada matrícula tiene sus choferes habituales (tabla conductores_habituales).
//   Un habitual puede ser «suplente»: solo va a ese vehículo cuando no puede
//   llevar el suyo (p. ej. «cuando no se pueda el grande»).
// - Los equipos rotan cada lunes: una semana el turno 1 está de mañana y el
//   turno 2 de tarde, y la siguiente al revés. La referencia se guarda en
//   app_config, clave 'rotacion_turnos' → {"lunes":"AAAA-MM-DD","manana":1|2}.
// - En el cuadrante se resaltan los habituales del equipo que está en el turno
//   abierto (Mañana / Tarde) para la fecha del cuadrante.
// ════════════════════════════════════════════════════════════════════════════

let HABITUALES = [];               // [{ matricula, num_usuario, suplente }]
let ROTACION_TURNOS = null;        // { lunes: 'AAAA-MM-DD', manana: 1|2 } o null
let _habitualesTablaOk = true;     // false si la tabla aún no existe en Supabase
let _asigAñadiendo = null;         // { matricula, turno, foco } con la ventana de añadir abierta

// ── Utilidades de fecha (siempre en hora local) ──────────────────────────────
function _asigFechaLocal(str) {
  const [y, m, d] = String(str || '').split('-').map(Number);
  return (y && m && d) ? new Date(y, m - 1, d) : new Date();
}
function _asigFechaStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function _asigLunesDe(fecha) {
  const d = (fecha instanceof Date) ? new Date(fecha) : _asigFechaLocal(fecha);
  d.setHours(12, 0, 0, 0);                  // mediodía: evita saltos por cambio de hora
  const dia = (d.getDay() + 6) % 7;         // 0 = lunes … 6 = domingo
  d.setDate(d.getDate() - dia);
  return d;
}
function _asigHoyStr() { return _asigFechaStr(new Date()); }

// ── Rotación: qué equipo está de mañana la semana de una fecha ──────────────
function equipoDeMananaEnFecha(fecha) {
  if (!ROTACION_TURNOS || !ROTACION_TURNOS.lunes) return null;
  const ref = _asigLunesDe(ROTACION_TURNOS.lunes);
  const lun = _asigLunesDe(fecha);
  const semanas = Math.round((lun - ref) / (7 * 24 * 3600 * 1000));
  const par = ((semanas % 2) + 2) % 2 === 0;
  return par ? ROTACION_TURNOS.manana : (ROTACION_TURNOS.manana === 1 ? 2 : 1);
}

// Equipo (1 / 2) que trabaja en el cuadrante abierto: fecha + turno actuales
function equipoDelCuadrante(fecha, turno) {
  const manana = equipoDeMananaEnFecha(fecha || fechaActual || _asigHoyStr());
  if (!manana) return null;
  return (turno || turnoActual) === 'MANANA' ? manana : (manana === 1 ? 2 : 1);
}

// ── Consultas ────────────────────────────────────────────────────────────────
function _asigConductor(numUsuario) {
  return CONDUCTORES.find(c => String(c.numUsuario) === String(numUsuario)) || null;
}
function habitualesDeMatricula(matricula) {
  const m = String(matricula || '').trim().toUpperCase();
  return HABITUALES.filter(h => h.matricula === m)
    .sort((a, b) => (a.suplente ? 1 : 0) - (b.suplente ? 1 : 0))   // habituales antes que suplentes
    .map(h => _asigConductor(h.num_usuario))
    .filter(Boolean);
}
function esSuplente(matricula, numUsuario) {
  const m = String(matricula || '').trim().toUpperCase();
  const h = HABITUALES.find(x => x.matricula === m && x.num_usuario === String(numUsuario));
  return !!(h && h.suplente);
}
// Habituales de una matrícula para el turno abierto del cuadrante:
// Map numUsuario → 'habitual' | 'suplente'
function habitualesCuadrante(matricula) {
  const res = new Map();
  const equipo = equipoDelCuadrante();
  if (!equipo) return res;
  habitualesDeMatricula(matricula)
    .filter(c => c.turno === equipo)
    .forEach(c => res.set(String(c.numUsuario), esSuplente(matricula, c.numUsuario) ? 'suplente' : 'habitual'));
  return res;
}

// ── Carga desde Supabase ─────────────────────────────────────────────────────
async function cargarHabituales() {
  try {
    let [rh, rc] = await Promise.all([
      sb.from('conductores_habituales').select('matricula,num_usuario,suplente'),
      sb.from('app_config').select('valor').eq('clave', 'rotacion_turnos').maybeSingle()
    ]);
    // Por si la columna «suplente» aún no existe: cargar sin ella
    if (rh.error && /suplente/i.test(rh.error.message || '')) {
      rh = await sb.from('conductores_habituales').select('matricula,num_usuario');
    }
    if (rh.error) {
      _habitualesTablaOk = false;
      HABITUALES = [];
      console.warn('Habituales no disponibles:', rh.error.message);
    } else {
      _habitualesTablaOk = true;
      HABITUALES = (rh.data || []).map(h => ({
        matricula: String(h.matricula || '').trim().toUpperCase(),
        num_usuario: String(h.num_usuario),
        suplente: h.suplente === true
      }));
    }
    ROTACION_TURNOS = null;
    if (!rc.error && rc.data && rc.data.valor) {
      try {
        const v = JSON.parse(rc.data.valor);
        if (v && v.lunes && (v.manana === 1 || v.manana === 2)) ROTACION_TURNOS = v;
      } catch (e) {}
    }
  } catch (e) {
    console.warn('No se pudieron cargar los habituales:', e);
  }
  return true;
}

// ── Guardado ─────────────────────────────────────────────────────────────────
async function guardarTurnoConductor(numUsuario, turno) {
  const c = _asigConductor(numUsuario);
  if (!c) return false;
  const nuevo = (turno === 1 || turno === 2) ? turno : null;
  if (c.turno === nuevo) return true;
  const anterior = c.turno ?? null;
  c.turno = nuevo; // optimista
  const { error } = await sb.from('conductores').update({ turno: nuevo }).eq('num_usuario', c.numUsuario);
  if (error) {
    c.turno = anterior;
    mostrarToast(_asigErrorTabla(error) || '⚠️ No se pudo guardar el turno', 'error');
    return false;
  }
  if (typeof registrarAccion === 'function') {
    registrarAccion('ADMIN', 'Turno conductor', `${c.nombre} → ${nuevo ? 'Turno ' + nuevo : 'Sin turno'}`);
  }
  return true;
}

async function guardarRotacionTurnos(mananaEstaSemana) {
  const valor = JSON.stringify({ lunes: _asigFechaStr(_asigLunesDe(new Date())), manana: mananaEstaSemana });
  const { error } = await sb.from('app_config').upsert({ clave: 'rotacion_turnos', valor }, { onConflict: 'clave' });
  if (error) { mostrarToast('⚠️ No se pudo guardar la rotación: ' + error.message, 'error'); return false; }
  ROTACION_TURNOS = JSON.parse(valor);
  if (typeof registrarAccion === 'function') {
    registrarAccion('ADMIN', 'Rotación de turnos', `Esta semana Turno ${mananaEstaSemana} de mañana`);
  }
  return true;
}

function _asigErrorTabla(error) {
  const msg = (error && error.message) || '';
  if (/conductores_habituales|column .*turno|turno.*does not exist|schema cache/i.test(msg)) {
    return '⚠️ Falta preparar Supabase para las asignaciones (ejecuta el SQL de Asignaciones)';
  }
  return '';
}

async function añadirHabitual(matricula, numUsuario, turnoColumna, suplente) {
  const m = String(matricula).trim().toUpperCase();
  const c = _asigConductor(numUsuario);
  if (!c) return;
  if (HABITUALES.some(h => h.matricula === m && h.num_usuario === String(c.numUsuario))) {
    mostrarToast(`${c.nombre} ya es habitual de ${m}`, 'info');
    return;
  }
  const { error } = await sb.from('conductores_habituales').insert({
    matricula: m, num_usuario: String(c.numUsuario), creado_por: usuarioActual?.nombre || 'Admin',
    ...(suplente ? { suplente: true } : {})
  });
  if (error) { mostrarToast(_asigErrorTabla(error) || '⚠️ No se pudo añadir: ' + error.message, 'error'); return; }
  HABITUALES.push({ matricula: m, num_usuario: String(c.numUsuario), suplente: !!suplente });
  const queEs = suplente ? 'como suplente' : '';
  // Un conductor sin turno pasa al equipo de la columna donde se ha añadido
  if (!c.turno && (turnoColumna === 1 || turnoColumna === 2)) {
    if (await guardarTurnoConductor(c.numUsuario, turnoColumna)) {
      mostrarToast(`✓ ${c.nombre} añadido a ${m} ${queEs} y puesto en Turno ${turnoColumna}`.replace(/\s+/g, ' '), 'success');
    }
  } else {
    mostrarToast(`✓ ${c.nombre} añadido a ${m} ${queEs}`.trim(), 'success');
  }
  if (typeof registrarAccion === 'function') registrarAccion('ADMIN', suplente ? 'Añadir suplente' : 'Añadir habitual', `${m} · ${c.nombre}`);
}

async function cambiarSuplente(matricula, numUsuario) {
  const m = String(matricula).trim().toUpperCase();
  const h = HABITUALES.find(x => x.matricula === m && x.num_usuario === String(numUsuario));
  if (!h) return;
  const nuevo = !h.suplente;
  const { error } = await sb.from('conductores_habituales').update({ suplente: nuevo })
    .eq('matricula', m).eq('num_usuario', String(numUsuario));
  if (error) { mostrarToast('⚠️ No se pudo cambiar: ' + error.message, 'error'); return; }
  h.suplente = nuevo;
  const c = _asigConductor(numUsuario);
  const nombre = c ? c.nombre : numUsuario;
  mostrarToast(`✓ ${nombre}: ${nuevo ? 'suplente' : 'habitual'} de ${m}`, 'success');
  if (typeof registrarAccion === 'function') registrarAccion('ADMIN', nuevo ? 'Marcar suplente' : 'Marcar habitual', `${m} · ${nombre}`);
  renderAdminAsignaciones();
}

async function quitarHabitual(matricula, numUsuario) {
  const m = String(matricula).trim().toUpperCase();
  const { error } = await sb.from('conductores_habituales').delete()
    .eq('matricula', m).eq('num_usuario', String(numUsuario));
  if (error) { mostrarToast('⚠️ No se pudo quitar: ' + error.message, 'error'); return; }
  HABITUALES = HABITUALES.filter(h => !(h.matricula === m && h.num_usuario === String(numUsuario)));
  const c = _asigConductor(numUsuario);
  if (typeof registrarAccion === 'function') registrarAccion('ADMIN', 'Quitar habitual', `${m} · ${c ? c.nombre : numUsuario}`);
  mostrarToast(`✓ ${c ? c.nombre : numUsuario} ya no es habitual de ${m}`, 'success');
  renderAdminAsignaciones();
}

// ════════════════════════════════════════════════════════════════════════════
// PANEL ADMIN — sección Asignaciones
// ════════════════════════════════════════════════════════════════════════════
function _asigVehiculos() {
  const lista = [];
  gruposVisibles().forEach(g => g.vehiculos.forEach(v => {
    if (!v.archivado) lista.push({ matricula: String(v.matricula).toUpperCase(), tipo: v.tipo || '', grupo: g.nombre || '', restringido: !!v.restringido, bloqueado: !!v.bloqueado });
  }));
  return lista;
}

async function abrirAdminAsignaciones() {
  await cargarHabituales();
  renderAdminAsignaciones();
}

let _asigVisibles = [];
function renderAdminAsignaciones() {
  const vehiculos = _asigVehiculos(), val = id => document.getElementById(id).value;
  _asigPintarRotacion();
  if (!_habitualesTablaOk) { listaAviso('asignaciones', 'Falta preparar Supabase: ejecuta el SQL de Asignaciones en el SQL Editor y vuelve a abrir esta sección.'); return; }

  const sinTurno = CONDUCTORES.filter(c => !c.turno && enNaveVisible(c.nave)).length;
  document.getElementById('asig-stats').innerHTML =
    lstCuenta(vehiculos.filter(v => !habitualesDeMatricula(v.matricula).length).length, 'vehículo sin habituales', 'vehículos sin habituales', 'aviso', { 'asig-filtro-hab': 'sin' }) +
    (sinTurno ? lstPunto('gris', `${sinTurno} conductor${sinTurno === 1 ? '' : 'es'} sin turno`) : '');

  lstOpciones('asig-filtro-nave', 'Todas', [...new Set(vehiculos.map(v => v.grupo).filter(Boolean))]);
  const txt = val('asig-filtro-txt'), nave = val('asig-filtro-nave'), hab = val('asig-filtro-hab');
  _asigVisibles = vehiculos.map(v => ({ ...v, habs: habitualesDeMatricula(v.matricula) })).filter(v =>
    (!nave || v.grupo === nave) &&
    (!hab || (hab === 'con' ? v.habs.length > 0 : hab === 'sin' ? !v.habs.length : !v.habs.some(c => c.turno === +hab && !esSuplente(v.matricula, c.numUsuario)))) &&
    // Cada palabra tiene que salir en la matrícula o en un mismo chofer
    (lstContiene(txt, [v.matricula, v.tipo]) || v.habs.some(c => lstContiene(txt, [v.matricula, c.nombre, c.numUsuario]))));
  listaPintar('asignaciones');
}

/** Encima de la tabla: qué equipo está de mañana esta semana. */
function _asigPintarRotacion() {
  const lunes = _asigLunesDe(new Date()), domingo = new Date(lunes);
  domingo.setDate(domingo.getDate() + 6);
  const semana = [lunes, domingo].map(d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })).join(' – ');
  const manana = equipoDeMananaEnFecha(_asigHoyStr()), tarde = manana === 1 ? 2 : 1;
  document.getElementById('asig-rotacion').innerHTML = manana
    ? `<span>Esta semana (${semana}): <b>Turno ${manana} de mañana</b> y <b>Turno ${tarde} de tarde</b>. Cambia solo cada lunes.</span>
       <button type="button" class="lst-link" onclick="asigFijarRotacion(${tarde})">Intercambiar esta semana</button>`
    : `<span><b>¿Qué equipo está de mañana esta semana?</b> (${semana}) A partir de aquí la app lo alterna sola cada lunes.</span>
       <button type="button" class="lst-btn" onclick="asigFijarRotacion(1)">Turno 1 de mañana</button><button type="button" class="lst-btn" onclick="asigFijarRotacion(2)">Turno 2 de mañana</button>`;
}

/** Los choferes de un turno (0: sin turno), los habituales primero. */
function _asigCelda(v, turno) {
  const ver = tienePermiso('panel_conductores');
  const lista = v.habs.filter(c => (c.turno || 0) === turno).sort((a, b) => esSuplente(v.matricula, a.numUsuario) - esSuplente(v.matricula, b.numUsuario));
  return `<div class="lst-choferes">${lista.map(c => {
    const n = esc(c.nombre);
    return `<span>${ver ? `<button type="button" class="lst-link" data-num="${esc(String(c.numUsuario))}">${n}</button>` : n}${esSuplente(v.matricula, c.numUsuario) ? '<em>Suplente</em>' : ''}</span>`;
  }).join('')}${turno ? `<button type="button" class="lst-anadir" data-turno="${turno}" aria-label="Añadir chofer de turno ${turno} a ${esc(v.matricula)}">+ Añadir</button>` : ''}</div>`;
}
const _asigNombres = (v, turno) => v.habs.filter(c => (c.turno || 0) === turno).map(c => c.nombre + (esSuplente(v.matricula, c.numUsuario) ? ' suplente' : '')).join(' ');
const _asigCol = (t, turno) => ({ t, cls: 'lst-texto', v: v => _asigNombres(v, turno), h: v => _asigCelda(v, turno) });

listaDefinir('asignaciones', {
  cols: [
    { t: 'Matrícula', v: v => v.matricula, link: v => irAVehiculo(v.matricula) },
    { t: 'Tipo', v: v => v.tipo + (v.restringido ? ' · Restringido' : '') }, { t: 'Nave', v: v => v.grupo },
    _asigCol('Turno 1', 1), _asigCol('Turno 2', 2), _asigCol('Sin turno', 0)
  ],
  datos: () => _asigVisibles,
  abrir: () => renderAdminAsignaciones(),
  buscar: () => abrirAdminAsignaciones(),
  vacio: 'No hay vehículos con estos filtros.',
  accion: (b, v) => {
    if (b.dataset.turno) asigAbrirBuscador(v.matricula, +b.dataset.turno);
    else abrirFichaConductor(CONDUCTORES.findIndex(c => String(c.numUsuario) === b.dataset.num));
  },
  menu: v => [
    ...[1, 2].map(t => ({ txt: `Añadir chofer de turno ${t}`, hacer: () => asigAbrirBuscador(v.matricula, t) })),
    irAVehiculo(v.matricula) && { txt: 'Ver la ficha del vehículo', hacer: irAVehiculo(v.matricula) },
    ...v.habs.map(c => ({ txt: `${esSuplente(v.matricula, c.numUsuario) ? 'Pasar a habitual' : 'Pasar a suplente'}: ${c.nombre}`, hacer: () => cambiarSuplente(v.matricula, c.numUsuario) })),
    ...v.habs.map(c => ({ txt: `Quitar a ${c.nombre}`, peligro: 1, hacer: () => quitarHabitual(v.matricula, c.numUsuario) }))
  ]
});

/** Desde Conductores: los vehículos de los que es habitual. */
function asigVerConductor(c) {
  cambiarTab('asignaciones');
  listaFiltrar('asignaciones', { 'asig-filtro-txt': c.nombre });
}

async function asigFijarRotacion(mananaEstaSemana) {
  if (await guardarRotacionTurnos(mananaEstaSemana)) {
    mostrarToast(`✓ Esta semana: Turno ${mananaEstaSemana} de mañana`, 'success');
    renderAdminAsignaciones();
    if (typeof renderTabla === 'function' && fechaActual) renderTabla();
  }
}

// ── Ventana para añadir un habitual ──────────────────────────────────────────
let _asigResultados = [];
let _asigIdx = 0;

function asigAbrirBuscador(matricula, turno) {
  asigCerrarBuscador();
  _asigAñadiendo = { matricula, turno, foco: document.activeElement };
  const ov = document.createElement('div');
  ov.id = 'modal-asig-anadir';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha" role="dialog" aria-modal="true" aria-labelledby="asig-anadir-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-ini" aria-hidden="true">+</div>
        <div class="cond-ficha-tit"><div class="cond-ficha-sup">Añadir chofer · Turno ${turno}</div><h2 id="asig-anadir-tit">${esc(matricula)}</h2></div>
        <button type="button" class="cond-ficha-x" aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="asig-anadir">
        <label class="cond-campo"><span>Chofer</span><input type="text" id="asig-buscador" placeholder="Nombre, DNI o nº de usuario" autocomplete="off"></label>
        <label class="asig-suplente"><input type="checkbox" id="asig-suplente"> Como suplente: solo cuando no pueda llevar el suyo</label>
        <div id="asig-dd-header"></div>
        <div id="asig-dd-list"></div>
      </div>
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const inp = ov.querySelector('#asig-buscador');
  inp.oninput = asigFiltrarBuscador;
  ov.onkeydown = asigTeclaBuscador;
  ov.querySelector('.cond-ficha-x').onclick = asigCerrarBuscador;
  ov.querySelector('#asig-dd-list').onclick = e => { const b = e.target.closest('[data-idx]'); if (b) asigElegir(+b.dataset.idx); };
  asigFiltrarBuscador();
  inp.focus();
}
function asigCerrarBuscador() {
  const ov = document.getElementById('modal-asig-anadir'), foco = _asigAñadiendo && _asigAñadiendo.foco;
  _asigAñadiendo = null;
  if (!ov) return;
  ov.remove();
  if (foco && document.contains(foco)) foco.focus({ preventScroll: true });
}
function asigFiltrarBuscador() {
  const { matricula, turno } = _asigAñadiendo, query = document.getElementById('asig-buscador').value.trim();
  const ya = new Set(HABITUALES.filter(h => h.matricula === matricula).map(h => h.num_usuario));
  _asigResultados = CONDUCTORES
    .filter(c => (c.turno === turno || !c.turno) && !ya.has(String(c.numUsuario)) && lstContiene(query, [c.nombre, c.dni, c.numUsuario]))
    .sort((a, b) => (a.turno ? 0 : 1) - (b.turno ? 0 : 1) || a.nombre.localeCompare(b.nombre))
    .slice(0, 40);
  _asigIdx = 0;
  document.getElementById('asig-dd-header').textContent = _asigResultados.length
    ? `Conductores de turno ${turno} y sin turno (al añadir a uno sin turno, pasa al turno ${turno})` : `Ningún conductor de turno ${turno} o sin turno coincide${query ? ` con «${query}»` : ''}.`;
  document.getElementById('asig-dd-list').innerHTML = _asigResultados.map((c, i) => `
    <button type="button" tabindex="-1" data-idx="${i}"${i ? '' : ' class="on"'}><b>${esc(c.nombre)}</b><span>Nº ${esc(String(c.numUsuario || ''))}${c.nave ? ' · ' + esc(c.nave) : ''}${c.turno ? '' : ' · Sin turno'}</span></button>`).join('');
}
function asigTeclaBuscador(e) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); asigCerrarBuscador(); return; }
  if (e.target.id !== 'asig-buscador') return;
  if (e.key === 'Enter') { e.preventDefault(); if (_asigResultados[_asigIdx]) asigElegir(_asigIdx); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const items = document.querySelectorAll('#asig-dd-list button');
    e.preventDefault();
    if (!items.length) return;
    _asigIdx = (_asigIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((it, i) => it.classList.toggle('on', i === _asigIdx));
    items[_asigIdx].scrollIntoView({ block: 'nearest' });
  }
}
async function asigElegir(i) {
  const c = _asigResultados[i];
  if (!c || !_asigAñadiendo) return;
  const { matricula, turno } = _asigAñadiendo, suplente = document.getElementById('asig-suplente').checked;
  asigCerrarBuscador();
  await añadirHabitual(matricula, c.numUsuario, turno, suplente);
  renderAdminAsignaciones();
}

// ── PDF (como el folio) ──────────────────────────────────────────────────────
function exportarAsignacionesPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const ML = 14, PW = 210, CW = PW - 2 * ML;
  const cols = [{ t: 'MATRÍCULA', w: 32 }, { t: 'TIPO', w: 26 }, { t: 'TURNO 1', w: (CW - 58) / 2 }, { t: 'TURNO 2', w: (CW - 58) / 2 }];
  let y = 16;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(26, 26, 46);
  doc.text('Asignaciones habituales', ML, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(91, 100, 117);
  const manana = equipoDeMananaEnFecha(_asigHoyStr());
  doc.text(`Generado el ${new Date().toLocaleDateString('es-ES')}${manana ? ` - Esta semana: Turno ${manana} de mañana, Turno ${manana === 1 ? 2 : 1} de tarde` : ''}`, ML, y + 6);
  y += 13;
  const cabecera = () => {
    doc.setFillColor(26, 26, 46); doc.rect(ML, y, CW, 8, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255);
    let x = ML; cols.forEach(c => { doc.text(c.t, x + 2.5, y + 5.4); x += c.w; });
    y += 8;
  };
  cabecera();
  doc.setFontSize(9);
  _asigVehiculos().forEach((v, i) => {
    const habs = habitualesDeMatricula(v.matricula);
    const nom = c => c.nombre + (esSuplente(v.matricula, c.numUsuario) ? ' (suplente)' : '');
    const t1 = habs.filter(c => c.turno === 1).map(nom);
    const t2 = habs.filter(c => c.turno === 2).map(nom);
    const st = habs.filter(c => !c.turno).map(c => nom(c) + ' (sin turno)');
    const l1 = doc.splitTextToSize([...t1, ...st].join('\n') || '—', cols[2].w - 5);
    const l2 = doc.splitTextToSize(t2.join('\n') || '—', cols[3].w - 5);
    const h = Math.max(l1.length, l2.length, 1) * 4.4 + 4;
    if (y + h > 285) { doc.addPage(); y = 16; cabecera(); doc.setFontSize(9); }
    if (i % 2) { doc.setFillColor(246, 247, 249); doc.rect(ML, y, CW, h, 'F'); }
    doc.setDrawColor(227, 230, 235); doc.line(ML, y + h, ML + CW, y + h);
    let x = ML;
    doc.setFont('helvetica', 'bold'); doc.setTextColor(26, 26, 46); doc.text(v.matricula, x + 2.5, y + 5.2); x += cols[0].w;
    doc.setFont('helvetica', 'normal'); doc.setTextColor(51, 59, 74); doc.text(v.tipo || '', x + 2.5, y + 5.2); x += cols[1].w;
    doc.text(l1, x + 2.5, y + 5.2); x += cols[2].w;
    doc.text(l2, x + 2.5, y + 5.2);
    y += h;
  });
  doc.save(`Asignaciones_habituales_${_asigHoyStr()}.pdf`);
  if (typeof registrarAccion === 'function') registrarAccion('ADMIN', 'Exportar PDF', 'Asignaciones habituales');
}
