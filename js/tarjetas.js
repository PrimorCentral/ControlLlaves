// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/tarjetas.js — TARJETAS GASOIL
//
// · Admin → Tarjetas gasoil: alta, modificación y baja (tabla `tarjetas_gasoil`): el
//   nº con el que se conoce (1, 2, 3…), dónde está, su número de 18 cifras (XXXXXX-XXXXXXXXXXXX) y la caducidad.
// · La lista dice también dónde está cada una ahora: en la nave o qué vehículo la tiene.
// · En la lista solo se ven las 4 últimas cifras; el número entero, al abrir la ficha.
//   Solo lo puede leer quien tenga el permiso «Tarjetas gasoil» (lo comprueba Supabase).
// · Al entregar una tarjeta (ventana de repostaje) se eligen de esta lista las que están
//   activas, primero las de la nave del usuario.
// ════════════════════════════════════════════════════════════════════════════
const TARJ_NAVES = ['GAITE', 'PTA', 'CARTAMA', 'LIBIAO', 'ILLESCAS'];
let TARJETAS = [];
let _tarjOk = false;
let _tarjFicha = null;          // { id|null, foco } de la ficha abierta
const _tarjOrden = (a, b) => String(a.codigo).localeCompare(String(b.codigo), 'es', { numeric: true });

// «2027-03-31» ↔ «03/27»
const _tarjMMAA = f => { const m = /^(\d{4})-(\d{2})/.exec(f || ''); return m ? `${m[2]}/${m[1].slice(2)}` : ''; };
function _tarjFinDeMes(mmaa) {
  const m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(mmaa);
  return m ? `20${m[2]}-${m[1]}-${String(new Date(2000 + +m[2], +m[1], 0).getDate()).padStart(2, '0')}` : null;
}
const _tarjGuiones = n => String(n || '').replace(/\D/g, '').slice(0, 18).replace(/^(.{6})(?=.)/, '$1-');
/** Solo se enseñan las 4 últimas cifras. */
const _tarjOculto = n => '••••••-••••••••' + String(n).slice(-4);
function _tarjDias(f) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(f + 'T00:00:00') - hoy) / 86400000);
}
function _tarjCaducidad(f) {
  if (!f) return 'Sin poner';
  const d = _tarjDias(f);
  return _tarjMMAA(f) + (d < 0 ? ' · Caducada' : d <= 60 ? ` · Queda${d === 1 ? '' : 'n'} ${d} día${d === 1 ? '' : 's'}` : '');
}
const _tarjAvisoCad = f => !f || _tarjDias(f) <= 60 ? (f && _tarjDias(f) < 0 ? 'lst-mal' : 'lst-falta') : '';
/** El repostaje sin cerrar que la tiene ahora, si lo hay. */
const _tarjUso = t => Object.values(_repostajesPendientesMat).find(r => String(r.num_tarjeta || '').trim() === t.codigo);

/** Sin conexión, supabase lanza el error en vez de devolverlo: se trata igual. */
async function _tarjPedir(f) { try { return await f(); } catch (e) { return { error: e }; } }

// ── Lista ────────────────────────────────────────────────────────────────────
async function _tarjCargar() {
  const { data, error } = await _tarjPedir(() => sb.from('tarjetas_gasoil').select('*'));
  if (!error) { TARJETAS = (data || []).sort(_tarjOrden); _tarjOk = true; }
  return error;
}

async function abrirAdminTarjetas() {
  if (!_tarjOk) listaAviso('tarjetas', 'Cargando tarjetas…');
  const [error] = await Promise.all([_tarjCargar(), sincronizarRepostajesPendientes()]);   // y quién tiene cada una ahora
  if (error) {
    listaAviso('tarjetas', /tarjetas_gasoil/.test(error.message || '') ? 'Falta preparar la base de datos: ejecuta TARJETAS_GASOIL.sql en Supabase.' : 'No se pudieron cargar las tarjetas. Comprueba la conexión y vuelve a pulsar «Buscar».');
    return;
  }
  renderAdminTarjetas();
}

/** Desde otra lista, al pulsar el nº de la tarjeta. */
async function verTarjetaPorCodigo(codigo) {
  if (!_tarjOk) await _tarjCargar();
  const t = TARJETAS.find(x => x.codigo === codigo);
  if (t) abrirFichaTarjeta(t.id); else mostrarToast(`La tarjeta ${codigo} no está dada de alta en Tarjetas gasoil`, 'info');
}

let _tarjVisibles = [];
function renderAdminTarjetas() {
  if (!_tarjOk) return;
  const v = id => document.getElementById(id).value, estado = v('tarj-filtro-estado'), donde = v('tarj-filtro-donde'), cad = v('tarj-filtro-cad');
  _tarjVisibles = TARJETAS.filter(t => puedeVerNave(t.ubicacion) &&   // la nave elegida en la cabecera
    (!estado || (estado === 'activas') === t.activa) &&
    (!donde || (donde === 'uso') === !!_tarjUso(t)) &&
    (!cad || (cad === 'sin' ? !t.caducidad || !t.numero : t.caducidad && (cad === 'mal' ? _tarjDias(t.caducidad) < 0 : _tarjDias(t.caducidad) >= 0 && _tarjDias(t.caducidad) <= 60))))
    .sort((a, b) => (b.activa - a.activa) || _tarjOrden(a, b));
  listaPintar('tarjetas');
}

listaDefinir('tarjetas', {
  cols: [
    { t: 'Tarjeta', v: t => 'Tarjeta ' + t.codigo, link: t => () => abrirFichaTarjeta(t.id) },
    { t: 'Ubicación', v: t => t.ubicacion },
    { t: 'Número', v: t => t.numero ? _tarjOculto(t.numero) : 'Sin poner', h: t => t.numero ? `<span class="lst-cifras">${esc(_tarjOculto(t.numero))}</span>` : '<span class="lst-falta">Sin poner</span>' },
    { t: 'Caducidad', v: t => _tarjCaducidad(t.caducidad), h: t => `<span class="${_tarjAvisoCad(t.caducidad)}">${_tarjCaducidad(t.caducidad)}</span>` },
    { t: 'Dónde está ahora', v: t => { const u = _tarjUso(t); return u ? u.matricula : 'En la nave'; }, h: t => { const u = _tarjUso(t); return u ? lstPunto('aviso', u.matricula) : lstPunto('ok', 'En la nave'); }, link: t => { const u = _tarjUso(t); return u ? irAVehiculo(u.matricula) : null; } },
    { t: 'Chofer', v: t => (_tarjUso(t) || {}).usuario_chofer, link: t => irAConductor((_tarjUso(t) || {}).usuario_chofer), cls: 'lst-nom', tit: 1 },
    { t: 'Desde', v: t => { const u = _tarjUso(t); return u ? [String(u.fecha || '').slice(0, 10) !== _registroHoyISO() && lstFecha(u.fecha), lstHora(u.hora_entrega)].filter(Boolean).join(' ') : ''; } },
    { t: 'Estado', v: t => t.activa ? 'Activa' : 'De baja', h: t => t.activa ? 'Activa' : lstPunto('gris', 'De baja') }
  ],
  datos: () => _tarjVisibles,
  buscar: () => abrirAdminTarjetas(),
  vacio: 'No hay tarjetas con estos filtros en la nave que estás viendo.',
  defecto: { 'tarj-filtro-estado': 'activas' },
  menu: t => {
    const u = _tarjUso(t);
    return [
      { txt: 'Abrir la ficha', hacer: () => abrirFichaTarjeta(t.id) },
      u && tienePermiso('gasoil_devolver') && { txt: 'Devolver la tarjeta', hacer: () => abrirDevolucionDirecta(u) },
      { txt: t.activa ? 'Dar de baja' : 'Volver a dar de alta', peligro: t.activa, hacer: () => _tarjCambiarEstado(t) }
    ];
  }
});

// ── Ficha ────────────────────────────────────────────────────────────────────
function abrirFichaTarjeta(id) {
  const t = id ? TARJETAS.find(x => x.id === id) : null;
  if (id && !t) return;
  cerrarFichaTarjeta();
  _tarjFicha = { id: t ? t.id : null, foco: document.activeElement };
  const ubic = t ? t.ubicacion : (naveElegida() || String(usuarioActual.rol || '').toUpperCase());
  const naves = [...new Set([...TARJ_NAVES, ...(t ? [t.ubicacion] : [])])];
  const ov = document.createElement('div');
  ov.id = 'modal-ficha-tarjeta';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha" role="dialog" aria-modal="true" aria-labelledby="tarj-ficha-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-ini" aria-hidden="true">${t ? esc(t.codigo) : '+'}</div>
        <div class="cond-ficha-tit">
          <div class="cond-ficha-sup">Tarjeta gasoil · ${t ? (t.activa ? 'Activa' : 'De baja') : 'Nueva'}</div>
          <h2 id="tarj-ficha-tit">${t ? 'Tarjeta ' + esc(t.codigo) : 'Añadir tarjeta'}</h2>
        </div>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <form novalidate autocomplete="off">
        <div class="cond-ficha-body">
          <div class="cond-ficha-grid">
            <label class="cond-campo"><span>Tarjeta nº *</span><input type="text" name="codigo" value="${esc(t ? t.codigo : '')}" maxlength="10" placeholder="7" autocomplete="off"></label>
            <label class="cond-campo"><span>Caducidad (mes/año)</span><input type="text" name="cad" class="mono" value="${_tarjMMAA(t && t.caducidad)}" maxlength="5" inputmode="numeric" placeholder="MM/AA" autocomplete="off"></label>
            <label class="cond-campo cond-campo-ancho"><span>Número de tarjeta</span><input type="text" name="num" class="mono" value="${_tarjGuiones(t && t.numero)}" maxlength="19" inputmode="numeric" placeholder="XXXXXX-XXXXXXXXXXXX" autocomplete="off" data-lpignore="true" data-1p-ignore="true"></label>
          </div>
          <div><span class="cond-ficha-lbl">Ubicación *</span><div class="usu-ops tarj-ops">${naves.map(n =>
            `<label><input type="radio" name="ubic" value="${esc(n)}"${n === ubic ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></div>
          <div class="tall-error" role="alert" hidden></div>
        </div>
        <div class="cond-ficha-pie">
          ${t ? `<button type="button" class="adm-btn ${t.activa ? 'cond-btn-eliminar' : ''}" data-estado>${t.activa ? 'Dar de baja' : 'Volver a dar de alta'}</button>` : ''}
          <span style="flex:1"></span>
          <button type="button" class="adm-btn" data-cerrar data-cancelar>Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary">${t ? 'Guardar cambios' : 'Añadir tarjeta'}</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const form = ov.querySelector('form'), el = form.elements;
  forzarMayusculas(el.codigo);
  // Los guiones y la barra se ponen solos, sin mover el cursor si se corrige por el medio
  const conFormato = (inp, f) => inp.addEventListener('input', () => {
    const antes = inp.value.slice(0, inp.selectionStart).replace(/\D/g, '').length, v = f(inp.value);
    if (v === inp.value) return;
    inp.value = v;
    let p = 0;
    for (let n = 0; p < v.length && n < antes; p++) if (/\d/.test(v[p])) n++;
    inp.setSelectionRange(p, p);
  });
  conFormato(el.num, _tarjGuiones);
  conFormato(el.cad, v => v.replace(/\D/g, '').slice(0, 4).replace(/^(..)(?=.)/, '$1/'));
  form.addEventListener('input', () => { form.querySelector('.tall-error').hidden = true; });
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrarFichaTarjeta; });
  const bEstado = ov.querySelector('[data-estado]');
  if (bEstado) bEstado.onclick = () => _tarjCambiarEstado(t);
  form.onsubmit = ev => { ev.preventDefault(); _tarjGuardar(form); };
  document.addEventListener('keydown', _tarjTeclas, true);
  if (t) fichaSoloVer(ov.querySelector('.cond-ficha'), tienePermiso('panel_tarjetas'), () => abrirFichaTarjeta(t.id));   // js/listas.js
  setTimeout(() => { if (ov.isConnected) (t ? ov.querySelector('.cond-ficha-x') : el.codigo).focus(); }, 50);
}

function cerrarFichaTarjeta() {
  const ov = document.getElementById('modal-ficha-tarjeta');
  if (!ov) return;
  ov.remove();
  document.removeEventListener('keydown', _tarjTeclas, true);
  const foco = _tarjFicha && _tarjFicha.foco;
  _tarjFicha = null;
  if (foco && document.contains(foco)) foco.focus();
}
function _tarjTeclas(e) {
  if (e.key !== 'Escape' || document.getElementById('_ac-ok')) return;
  e.preventDefault(); e.stopPropagation(); cerrarFichaTarjeta();
}

async function _tarjGuardar(form) {
  const errEl = form.querySelector('.tall-error'), el = form.elements;
  const fallo = (txt, campo) => { errEl.textContent = txt; errEl.hidden = false; if (campo) campo.focus(); };
  const id = _tarjFicha.id, antes = id ? TARJETAS.find(t => t.id === id) : null;
  const d = { codigo: el.codigo.value.trim().toUpperCase(), ubicacion: el.ubic.value, numero: el.num.value.replace(/\D/g, '') || null, caducidad: null };
  if (!/^[0-9A-Z]{1,10}$/.test(d.codigo)) return fallo(d.codigo ? 'El nº de la tarjeta solo puede llevar cifras y letras.' : 'Pon el nº con el que se conoce la tarjeta (1, 2, 3…).', el.codigo);
  if (esEfectivo(d.codigo)) return fallo('«EFECTIVO» está reservado para los repostajes sin tarjeta.', el.codigo);
  if (TARJETAS.some(t => t.id !== id && t.codigo === d.codigo)) return fallo(`Ya hay una tarjeta ${d.codigo}.`, el.codigo);
  if (el.cad.value && !(d.caducidad = _tarjFinDeMes(el.cad.value))) return fallo('La caducidad va como en la tarjeta: mes y año, por ejemplo 03/28.', el.cad);
  if (d.numero && d.numero.length !== 18) return fallo(`El número de tarjeta tiene que tener 18 cifras (XXXXXX-XXXXXXXXXXXX). Has puesto ${d.numero.length}.`, el.num);
  const igual = d.numero && TARJETAS.find(t => t.id !== id && t.numero === d.numero);
  if (igual) return fallo(`Ese número ya lo tiene la tarjeta ${igual.codigo}.`, el.num);
  if (!d.ubicacion) return fallo('Elige dónde está la tarjeta.');
  const btn = fichaBotonGuardar(form), txt = btn.textContent;
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const { data, error } = id
      ? await sb.from('tarjetas_gasoil').update({ ...d, updated_at: new Date().toISOString() }).eq('id', id).select('id')
      : await sb.from('tarjetas_gasoil').insert({ ...d, activa: true, creado_por: usuarioActual.nombre }).select('id');
    if (error) return fallo(error.code === '23505' ? 'Ya hay una tarjeta con ese nº o ese número.' : 'No se pudo guardar: ' + error.message);
    if (!data || !data.length) return fallo('No se pudo guardar: la tarjeta ya no existe o no tienes permiso.');
    // En el registro nunca va el número entero
    const c = [];
    if (antes && antes.codigo !== d.codigo) c.push(`antes ${antes.codigo}`);
    if (!antes || antes.ubicacion !== d.ubicacion) c.push(d.ubicacion);
    if ((antes ? antes.numero : null) !== d.numero) c.push(d.numero ? `número acabado en ${d.numero.slice(-4)}` : 'sin número');
    if ((antes ? antes.caducidad : null) !== d.caducidad) c.push(d.caducidad ? `caduca ${_tarjMMAA(d.caducidad)}` : 'sin caducidad');
    registrarAccion('ADMIN', id ? 'Editar tarjeta gasoil' : 'Añadir tarjeta gasoil', [`Tarjeta ${d.codigo}`, ...c].join(' · '));
    mostrarToast(`✓ Tarjeta ${d.codigo} guardada en ${d.ubicacion}`, 'success');
    cerrarFichaTarjeta();
    abrirAdminTarjetas();
    cargarTarjetasRepostaje();
  } catch (e) {
    fallo('No se pudo guardar: ' + (e.message || 'error de conexión'));
  } finally { btn.disabled = false; btn.textContent = txt; }
}

async function _tarjCambiarEstado(t) {
  if (t.activa && !await appConfirm(`La <strong>tarjeta ${esc(t.codigo)}</strong> dejará de salir al entregar una tarjeta. Los repostajes que ya tiene no cambian y se puede volver a dar de alta.`,
    { titulo: '¿Dar de baja esta tarjeta?', icono: '💳', labelOk: 'Dar de baja' })) return;
  const { data, error } = await _tarjPedir(() => sb.from('tarjetas_gasoil').update({ activa: !t.activa, updated_at: new Date().toISOString() }).eq('id', t.id).select('id'));
  if (error || !data || !data.length) { mostrarToast('No se pudo guardar: ' + ((error && error.message) || 'la tarjeta ya no existe'), 'error'); return; }
  registrarAccion('ADMIN', t.activa ? 'Baja de tarjeta gasoil' : 'Alta de tarjeta gasoil', `Tarjeta ${t.codigo}`);
  mostrarToast(t.activa ? `✓ Tarjeta ${t.codigo}: de baja` : `✓ Tarjeta ${t.codigo}: activa de nuevo`, 'success');
  cerrarFichaTarjeta();
  abrirAdminTarjetas();
  cargarTarjetasRepostaje();
}

// ── Desplegable al entregar una tarjeta ──────────────────────────────────────
/** Si no se pueden leer, se quedan las que hubiera (de entrada, las seis de index.html). */
async function cargarTarjetasRepostaje() {
  const { data, error } = await _tarjPedir(() => sb.rpc('tarjetas_para_repostar'));
  const sel = document.getElementById('repo-tarjeta');
  if (error || !Array.isArray(data) || !data.length || !usuarioActual) return;
  const suya = String(usuarioActual.rol || '').toUpperCase(), elegida = sel.value;
  const naves = [...new Set(data.map(t => t.ubicacion))].sort((a, b) => (b === suya) - (a === suya) || TARJ_NAVES.indexOf(a) - TARJ_NAVES.indexOf(b));
  const html = sel.options[0].outerHTML + naves.map(n => `<optgroup label="${esc(n)}">` + data.filter(t => t.ubicacion === n).sort(_tarjOrden).map(t =>
    `<option value="${esc(t.codigo)}" style="color:#1a1a2e">${esc(t.codigo)}${t.caducidad && _tarjDias(t.caducidad) < 0 ? ' (caducada)' : ''}</option>`).join('') + '</optgroup>').join('') +
    '<optgroup label="SIN TARJETA"><option value="EFECTIVO" style="color:#1a1a2e">EFECTIVO</option></optgroup>';
  if (sel._html === html) return;
  sel._html = html;
  sel.innerHTML = html;
  sel.value = elegida;
  if (sel.selectedIndex < 0) { sel.value = ''; sel.style.color = '#b0bac8'; }
  textosRepostaje();
}
(function () {
  const abrir = window.abrirModalRepostaje;
  window.abrirModalRepostaje = function () { const r = abrir.apply(this, arguments); cargarTarjetasRepostaje(); return r; };
})();
