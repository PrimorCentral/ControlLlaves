// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/infracciones.js — INFRACCIONES DE CADA CONDUCTOR
//
// Se abren en Personal › Conductores, en el menú de la fila o desde la ficha. También se puede
// vincular una al sacar un certificado de conductor (js/certificado.js).
// Tabla `conductor_infracciones`. Permisos: «infracciones_ver» (consultar) e
// «infracciones_editar» (registrar, corregir y eliminar); el servidor los comprueba siempre.
// Al eliminar un conductor, la base de datos borra también las suyas.
// ════════════════════════════════════════════════════════════════════════════
const _INFR_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const puedeVerInfracciones = () => tienePermiso('infracciones_ver', 'infracciones_editar');
const _infrEuros = v => v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + ' €';
let _infr = null;   // { c, filas, ov, foco } — la ventana abierta

async function _infrPedir(num) {
  const { data, error } = await sb.from('conductor_infracciones').select('*').eq('num_usuario', String(num))
    .order('fecha', { ascending: false }).order('hora', { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  return data || [];
}

// ── Ventana con las infracciones de un conductor ─────────────────────────────
/** volver: qué hacer al cerrarla (desde la ficha, volver a ella). */
async function abrirInfracciones(c, volver) {
  if (!puedeVerInfracciones()) { avisoSinPermiso(); return; }
  if (!c || _infr) return;
  const edita = tienePermiso('infracciones_editar'), conMenu = edita || tienePermiso('certificado_conductor'), ov = document.createElement('div');
  ov.id = 'modal-infracciones';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha det-ficha infr-ficha" role="dialog" aria-modal="true" aria-labelledby="infr-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-tit"><div class="cond-ficha-sup">Infracciones · Nº ${esc(String(c.numUsuario))}</div><h2 id="infr-tit">${esc(_condNombreBonito(c.nombre))}</h2></div>
        <span class="det-n" data-n role="status"></span>
        ${edita ? '<button type="button" class="infr-anadir" data-anadir>+ Registrar infracción</button>' : ''}
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar">${_INFR_X}</button>
      </div>
      <div class="lst-tabla det-tabla"><table><thead><tr>${conMenu ? '<th class="lst-m"><span class="adm-sr">Menú</span></th>' : ''}
        <th>Fecha</th><th>Hora</th><th>Matrícula</th><th>Nº expediente</th><th>Motivo</th><th>Lugar</th><th class="lst-num">Importe</th><th>Registrada por</th></tr></thead><tbody></tbody></table></div>
    </div>`;
  _infr = { c, filas: [], ov, foco: document.activeElement, volver };
  document.body.appendChild(ov);
  document.addEventListener('keydown', _infrTeclas, true);
  ov.querySelector('[data-cerrar]').onclick = cerrarInfracciones;
  if (edita) ov.querySelector('[data-anadir]').onclick = () => _infrFormulario(null);
  ov.querySelector('tbody').onclick = e => {
    const b = e.target.closest('.lst-menu');
    if (!b) return;
    const tr = b.closest('tr'), f = _infr.filas[+tr.dataset.i];
    abrirMenu(b, tr, [
      tienePermiso('certificado_conductor') && { txt: 'Certificado de conductor', ico: 'pdf', hacer: () => _infrCertificado(f) },
      edita && { txt: 'Corregir', ico: 'editar', hacer: () => _infrFormulario(f) },
      edita && { txt: 'Eliminar la infracción', peligro: 1, hacer: () => _infrEliminar(f) }].filter(Boolean));
  };
  setTimeout(() => ov.querySelector('[data-cerrar]').focus(), 30);
  await _infrRecargar();
}
function cerrarInfracciones(todo) {   // todo: también el formulario (al cerrar sesión)
  const form = document.getElementById('modal-infraccion');
  if (todo === true && form) form.querySelector('[data-cancelar]').click();
  if (!_infr) return;
  const { ov, foco, volver } = _infr;
  _infr = null;
  cerrarMenuLista();
  ov.remove();
  document.removeEventListener('keydown', _infrTeclas, true);
  if (volver && todo !== true) { volver(); return; }
  if (foco && document.contains(foco)) foco.focus();
}
function _infrTeclas(e) {
  if (e.key !== 'Escape' || _lstAbierto || document.getElementById('modal-infraccion') || document.getElementById('modal-certificado') || document.getElementById('_ac-ok')) return;
  e.preventDefault(); e.stopPropagation(); cerrarInfracciones();
}

async function _infrRecargar() {
  const esta = _infr;
  if (!esta) return;
  const conMenu = tienePermiso('infracciones_editar', 'certificado_conductor'), cuerpo = esta.ov.querySelector('tbody'), n = esta.ov.querySelector('[data-n]');
  const linea = (txt, carga) => { cuerpo.innerHTML = `<tr><td class="lst-vacio${carga ? ' cargando-linea' : ''}" colspan="9">${esc(txt)}</td></tr>`; n.textContent = ''; };
  linea('Buscando…', true);
  try { esta.filas = await _infrPedir(esta.c.numUsuario); }
  catch (e) { if (_infr === esta) linea(consultaRecienCancelada() ? 'Búsqueda cancelada. Cierra y vuelve a abrir la ventana.' : 'No se pudieron cargar: ' + e.message); return; }
  if (_infr !== esta) return;
  if (!esta.filas.length) { linea('No tiene ninguna infracción registrada.'); return; }
  n.textContent = esta.filas.length === 1 ? '1 infracción' : esta.filas.length + ' infracciones';
  cuerpo.innerHTML = esta.filas.map((f, i) => `<tr data-i="${i}">${conMenu ? '<td class="lst-m"><button type="button" class="lst-menu" aria-label="Menú de la fila" aria-haspopup="menu"><i></i><i></i><i></i></button></td>' : ''}
    <td>${lstFecha(f.fecha)}</td><td>${lstHora(f.hora) || '—'}</td><td>${esc(f.matricula || '—')}</td><td>${esc(f.expediente || '—')}</td>
    <td class="lst-texto">${esc(f.motivo || '—')}</td><td class="lst-texto">${esc(f.lugar || '—')}</td><td class="lst-num">${_infrEuros(f.importe) || '—'}</td><td>${f.registrada_por ? 'Nº ' + esc(f.registrada_por) : '—'}</td></tr>`).join('');
}

function _infrCertificado(f) {
  if (!f.matricula) { mostrarToast('Falta la matrícula. Ponla con «Corregir» para poder sacar el certificado.', 'info'); return; }
  abrirCertificado({ fecha: f.fecha, matricula: f.matricula, operario: _infr.c.nombre }, f);
}

// ── Registrar o corregir ─────────────────────────────────────────────────────
function _infrFormulario(f) {
  if (!_infr || !tienePermiso('infracciones_editar') || document.getElementById('modal-infraccion')) return;
  const c = _infr.c, d = f || {};
  const mats = [...new Set([...GRUPOS.flatMap(g => g.vehiculos.map(v => v.matricula)), d.matricula].filter(Boolean))].sort();
  const ov = document.createElement('div');
  ov.id = 'modal-infraccion';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha alta-ficha alta-estrecha" role="dialog" aria-modal="true" aria-labelledby="infr-f-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-tit"><div class="cond-ficha-sup">${esc(_condNombreBonito(c.nombre))}</div><h2 id="infr-f-tit">${f ? 'Corregir infracción' : 'Registrar infracción'}</h2></div>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar">${_INFR_X}</button>
      </div>
      <form novalidate autocomplete="off">
        <div class="cond-ficha-body"><div class="cond-ficha-grid">
          <label class="cond-campo"><span>Fecha de la infracción *</span><input type="date" name="fecha" max="${_registroHoyISO()}" value="${esc(String(d.fecha || '').slice(0, 10))}"></label>
          <label class="cond-campo"><span>Hora</span><input type="time" name="hora" value="${lstHora(d.hora)}"></label>
          <label class="cond-campo"><span>Matrícula</span><select name="matricula"><option value="">Sin indicar</option>${mats.map(m => `<option${m === d.matricula ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
          <label class="cond-campo"><span>Nº de expediente</span><input type="text" name="expediente" maxlength="40" value="${esc(d.expediente || '')}"></label>
          <label class="cond-campo cond-campo-ancho"><span>Motivo</span><input type="text" name="motivo" maxlength="200" placeholder="EXCESO DE VELOCIDAD, ESTACIONAMIENTO…" value="${esc(d.motivo || '')}"></label>
          <label class="cond-campo"><span>Lugar</span><input type="text" name="lugar" maxlength="80" value="${esc(d.lugar || '')}"></label>
          <label class="cond-campo"><span>Importe (€)</span><input type="text" name="importe" inputmode="decimal" maxlength="9" placeholder="100,00" value="${d.importe === null || d.importe === undefined ? '' : Number(d.importe).toFixed(2).replace('.', ',')}"></label>
        </div><div class="tras-error" role="alert" hidden></div></div>
        <div class="cond-ficha-pie"><button type="button" class="adm-btn" data-cancelar>Cancelar</button><button type="submit" class="adm-btn adm-btn-primary">Guardar</button></div>
      </form>
    </div>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form'), err = ov.querySelector('.tras-error'), el = form.elements;
  const cerrar = () => { ov.remove(); document.removeEventListener('keydown', teclas, true); };
  const teclas = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cerrar(); } };
  document.addEventListener('keydown', teclas, true);
  ov.querySelectorAll('[data-cerrar], [data-cancelar]').forEach(b => { b.onclick = cerrar; });
  ['expediente', 'motivo', 'lugar'].forEach(k => forzarMayusculas(el[k]));
  form.oninput = () => { err.hidden = true; };
  setTimeout(() => el.fecha.focus(), 50);
  form.onsubmit = async e => {
    e.preventDefault();
    const fallo = txt => { err.textContent = txt; err.hidden = false; };
    const imp = el.importe.value.trim().replace(/\s|€/g, '');
    if (!/^20\d\d-/.test(el.fecha.value)) return fallo('Pon la fecha de la infracción.');
    if (el.fecha.value > _registroHoyISO()) return fallo('La fecha no puede ser posterior a hoy.');
    if (imp && !/^\d{1,5}([.,]\d{1,2})?$/.test(imp)) return fallo('El importe no es válido. Ejemplo: 100,00');
    const btn = fichaBotonGuardar(form);
    btn.disabled = true;
    try {
      await _infrGuardar(c, { fecha: el.fecha.value, hora: el.hora.value || null, matricula: el.matricula.value, expediente: el.expediente.value.trim().toUpperCase(),
        motivo: el.motivo.value.trim().toUpperCase(), lugar: el.lugar.value.trim().toUpperCase(), importe: imp ? Number(imp.replace(',', '.')) : null }, f && f.id);
    } catch (x) { btn.disabled = false; return fallo(x.message); }
    cerrar();
    mostrarToast(f ? '✓ Infracción corregida' : '✓ Infracción registrada', 'success');
    _infrRecargar();
  };
}

/** Guarda una (id: la que se corrige). Lanza un error con el motivo si no se puede o si ya estaba. */
async function _infrGuardar(c, datos, id) {
  const num = String(c.numUsuario), norm = s => String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const repetida = (await _infrPedir(num)).find(x => x.id !== id && (datos.expediente
    ? norm(x.expediente) === norm(datos.expediente)
    : !x.expediente && x.fecha === datos.fecha && lstHora(x.hora) === lstHora(datos.hora) && x.matricula === datos.matricula));
  if (repetida) throw new Error(datos.expediente ? 'Este conductor ya tiene registrado ese expediente.' : 'Este conductor ya tiene registrada una infracción igual.');
  const t = sb.from('conductor_infracciones');
  const { data, error } = await (id ? t.update(datos).eq('id', id) : t.insert({ ...datos, num_usuario: num, conductor: c.nombre || '' })).select('id');
  if (error) throw new Error('No se pudo guardar: ' + error.message);
  if (!data || !data.length) throw new Error('No se pudo guardar: puede que ya la hayan eliminado.');
  registrarAccion('ADMIN', id ? 'Corregir infracción' : 'Registrar infracción', `${c.nombre} · Nº${num} · Fecha: ${lstFecha(datos.fecha)}`);
}

async function _infrEliminar(f) {
  if (!f || !_infr || !tienePermiso('infracciones_editar')) return;
  const c = _infr.c;
  if (!await appConfirm(`${esc(c.nombre)}<br>${lstFecha(f.fecha)}${f.matricula ? ' · ' + esc(f.matricula) : ''}${f.expediente ? ' · Exp. ' + esc(f.expediente) : ''}`,
    { titulo: '¿Eliminar esta infracción?', icono: '🗑️', labelOk: 'Sí, eliminar', peligro: true })) return;
  const { error } = await sb.from('conductor_infracciones').delete().eq('id', f.id);
  if (error) { mostrarToast('No se pudo eliminar: ' + error.message, 'error'); return; }
  registrarAccion('ADMIN', 'Eliminar infracción', `${c.nombre} · Nº${c.numUsuario} · Fecha: ${lstFecha(f.fecha)}`);
  mostrarToast('✓ Infracción eliminada', 'success');
  _infrRecargar();
}

// ── Al sacar un certificado: ¿se vincula al conductor? ───────────────────────
async function preguntarVincularInfraccion(c, datos) {
  if (!usuarioActual || !tienePermiso('infracciones_editar') || !c || !c.numUsuario) return;
  const linea = (t, v) => v ? `<br>${t}: <strong>${esc(v)}</strong>` : '';
  const si = await appConfirm(`Se guardará en el perfil de <strong>${esc(c.nombre)}</strong>:<br>Fecha: <strong>${lstFecha(datos.fecha)}${datos.hora ? ' · ' + datos.hora : ''}</strong>${
    linea('Vehículo', datos.matricula)}${linea('Expediente', datos.expediente)}${linea('Lugar', datos.lugar)}`,
    { titulo: '¿Deseas vincular la infracción a su perfil de conductor?', icono: '📋', labelOk: 'Sí, vincular', labelCancel: 'No', colorOk: '#1a1a2e' });
  if (!si) return;
  try {
    await _infrGuardar(c, { ...datos, hora: datos.hora || null });
    mostrarToast(`✓ Infracción vinculada a ${c.nombre}`, 'success');
  } catch (e) { mostrarToast(e.message, 'error'); }
}

// ── En la ficha del conductor ────────────────────────────────────────────────
async function infrEnFicha(c) {
  const sec = document.getElementById('ficha-cond-inf-sec'), caja = document.getElementById('ficha-cond-infracciones'), cuenta = document.getElementById('ficha-cond-inf-n');
  const aviso = t => { caja.innerHTML = `<span class="cond-hab-vacio">${t}</span>`; };
  const num = String(c.numUsuario);
  sec.style.display = puedeVerInfracciones() ? '' : 'none';
  if (!puedeVerInfracciones()) return;
  cuenta.textContent = '';
  aviso('Buscando…');
  let l;
  try { l = await _infrPedir(num); } catch (e) { l = null; }
  if (!_condFicha || _condFicha.num !== num) return;
  if (!l) { aviso('No se pudieron consultar.'); return; }
  if (!l.length) { aviso('No tiene ninguna registrada.'); return; }
  cuenta.textContent = l.length;
  // Las tres últimas; todas, en «Ver infracciones»
  caja.innerHTML = l.slice(0, 3).map(f => `<div class="fc-inf"><b>${esc(f.motivo || 'Sin motivo indicado')}</b><em>${_infrEuros(f.importe)}</em>
    <span>${[lstFecha(f.fecha) + (f.hora ? ' ' + lstHora(f.hora) : ''), esc(f.matricula)].filter(Boolean).join(' · ')}</span></div>`).join('')
    + (l.length > 3 ? `<span class="cond-hab-vacio">y ${l.length - 3} más</span>` : '');
}
function verInfraccionesDesdeFicha() {
  const c = _condFichaConductor();
  cerrarFichaConductor();
  if (c) abrirInfracciones(c, () => abrirFichaConductor(CONDUCTORES.indexOf(c)));
}
