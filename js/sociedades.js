// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/sociedades.js — SOCIEDADES
//
// · Personal → Sociedades: alta, modificación y baja (tabla `sociedades`). Una de baja no
//   sale para elegir, pero la conservan los conductores y vehículos que ya la tengan.
// · De aquí salen las listas desplegables de sociedad de conductores y vehículos.
// · Conductores y vehículos guardan el nombre: si se cambia aquí, Supabase lo cambia
//   también en todos los que la tienen puesta.
// ════════════════════════════════════════════════════════════════════════════
let SOCIEDADES = [];
let _socOk = false;             // true cuando se ha podido leer la tabla
let _socFicha = null;           // { id|null, foco } de la ficha abierta

const _socNorm = s => String(s || '').trim().toUpperCase();

async function cargarSociedades() {
  try {
    const { data, error } = await sb.from('sociedades').select('*').order('nombre');
    if (error) throw error;
    SOCIEDADES = data || [];
    _socOk = true;
    return true;
  } catch (e) { console.warn('No se pudieron cargar las sociedades:', e.message || e); return false; }
}

// ── Desplegable (ficha del conductor y conductor nuevo) ──────────────────────
/** Las sociedades activas; si el conductor tiene otra (de baja o sin registrar), también sale. */
function _socPintarSelect(sel, actual) {
  const act = _socNorm(actual) === '-' ? '' : _socNorm(actual), lista = _vehSociedades();   // js/admin-vehiculos.js
  sel.innerHTML = '<option value="">Sin sociedad</option>' +
    (act && !lista.includes(act) ? `<option>${esc(act)}</option>` : '') + lista.map(n => `<option>${esc(n)}</option>`).join('');
  sel.value = act;
}
/** Lo pinta con lo que ya hay y, al llegar la lista al día, otra vez sin perder lo elegido. */
function socRellenarSelect(id, actual) {
  const sel = document.getElementById(id);
  _socPintarSelect(sel, actual);
  const vez = sel._vez = (sel._vez || 0) + 1;
  cargarSociedades().then(ok => { if (ok && sel._vez === vez) _socPintarSelect(sel, sel.value); });
}

// ── Lista ────────────────────────────────────────────────────────────────────
const _socConductores = s => CONDUCTORES.filter(c => _socNorm(c.sociedad) === _socNorm(s.nombre));
const _socVehiculos = s => GRUPOS.flatMap(g => g.vehiculos.filter(v => !v.archivado && _socNorm(v.sociedad) === _socNorm(s.nombre)).map(v => ({ ...v, nave: g.nombre })));

async function abrirAdminSociedades() {
  if (!_socOk) listaAviso('sociedades', 'Cargando sociedades…');
  if (!await cargarSociedades()) { listaAviso('sociedades', 'No se pudieron cargar las sociedades. Comprueba la conexión y vuelve a pulsar «Buscar».'); return; }
  renderAdminSociedades();
}

let _socVisibles = [];
function renderAdminSociedades() {
  const val = id => document.getElementById(id).value;
  const txt = val('soc-filtro-txt'), uso = val('soc-filtro-uso'), estado = val('soc-filtro-estado');
  _socVisibles = SOCIEDADES.filter(s =>
    (!estado || (estado === 'activas') === s.activa) &&
    (!uso || (uso === 'si') === (_socConductores(s).length + _socVehiculos(s).length > 0)) &&
    lstContiene(txt, [s.nombre, s.razon, s.cif, s.poblacion, s.telefono, s.contacto])
  ).sort((a, b) => (b.activa - a.activa) || a.nombre.localeCompare(b.nombre, 'es'));
  listaPintar('sociedades');
}

function _socVerConductores(s) {
  abrirDetalle('Conductores de la sociedad', s.nombre, [
    ['Nº usuario', c => esc(c.numUsuario)], ['Conductor', c => esc(c.nombre), 'lst-nom'], ['Nave', c => esc(c.nave)], ['Turno', c => esc(_condTurno(c))]
  ], _socConductores(s).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
}
function _socVerVehiculos(s) {
  abrirDetalle('Vehículos de la sociedad', s.nombre, [
    ['Matrícula', v => esc(v.matricula)], ['Tipo', v => esc(v.tipo)], ['Nave', v => esc(v.nave)]
  ], _socVehiculos(s));
}

listaDefinir('sociedades', {
  cols: [
    { t: 'Sociedad', v: s => s.nombre, link: s => () => abrirFichaSociedad(s.id) },
    { t: 'Razón social', v: s => s.razon, cls: 'lst-nom', tit: 1 }, { t: 'CIF', v: s => s.cif },
    { t: 'Teléfono', v: s => s.telefono }, { t: 'Contacto', v: s => s.contacto, cls: 'lst-nom', tit: 1 },
    { t: 'Conductores', v: s => String(_socConductores(s).length), link: s => _socConductores(s).length ? () => _socVerConductores(s) : null },
    { t: 'Vehículos', v: s => String(_socVehiculos(s).length), link: s => _socVehiculos(s).length ? () => _socVerVehiculos(s) : null },
    { t: 'Estado', v: s => s.activa ? 'Activa' : 'De baja', h: s => s.activa ? lstPunto('ok', 'Activa') : lstPunto('gris', 'De baja') }
  ],
  datos: () => _socVisibles,
  buscar: () => abrirAdminSociedades(),
  vacio: 'No hay sociedades con estos filtros.',
  defecto: { 'soc-filtro-estado': 'activas' },
  menu: s => [
    { txt: 'Abrir la ficha', hacer: () => abrirFichaSociedad(s.id) },
    { txt: s.activa ? 'Dar de baja' : 'Volver a dar de alta', peligro: s.activa, hacer: () => _socCambiarEstado(s) }
  ]
});

// ── Ficha (alta, modificación y baja) ────────────────────────────────────────
const SOC_CAMPOS = [
  // [campo, etiqueta, ancho, atributos]
  ['nombre',    'Nombre *',            true,  'placeholder="COMO SALE EN LOS DESPLEGABLES"'],
  ['razon',     'Razón social',        true,  ''],
  ['cif',       'CIF',                 false, 'class="mono"'],
  ['telefono',  'Teléfono',            false, 'class="mono" inputmode="tel"'],
  ['direccion', 'Dirección',           true,  ''],
  ['poblacion', 'Población',           false, ''],
  ['cp',        'Código postal',       false, 'class="mono" inputmode="numeric" maxlength="5"'],
  ['contacto',  'Persona de contacto', false, ''],
  ['email',     'Correo',              false, 'inputmode="email"']
];

function abrirFichaSociedad(id) {
  const s = id ? SOCIEDADES.find(x => x.id === id) : null;
  if (id && !s) return;
  cerrarFichaSociedad();
  _socFicha = { id: s ? s.id : null, foco: document.activeElement };
  const ov = document.createElement('div');
  ov.id = 'modal-ficha-sociedad';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha" role="dialog" aria-modal="true" aria-labelledby="soc-ficha-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-ini" aria-hidden="true">${s ? esc(_condIniciales(s.nombre)) : '+'}</div>
        <div class="cond-ficha-tit">
          <div class="cond-ficha-sup">Sociedad · ${s ? (s.activa ? 'Activa' : 'De baja') : 'Nueva'}</div>
          <h2 id="soc-ficha-tit">${s ? esc(s.nombre) : 'Añadir sociedad'}</h2>
        </div>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <form novalidate autocomplete="off">
        <div class="cond-ficha-body">
          <div class="cond-ficha-grid">${SOC_CAMPOS.map(([c, lbl, ancho, attrs]) =>
            `<label class="cond-campo${ancho ? ' cond-campo-ancho' : ''}"><span>${lbl}</span>
              <input type="text" name="${c}" value="${esc(s ? s[c] : '')}" autocomplete="off" ${attrs}></label>`).join('')}
          </div>
          <div class="tall-error" role="alert" hidden></div>
        </div>
        <div class="cond-ficha-pie">
          ${s ? `<button type="button" class="adm-btn ${s.activa ? 'cond-btn-eliminar' : ''}" data-estado>${s.activa ? 'Dar de baja' : 'Volver a dar de alta'}</button>` : ''}
          <span style="flex:1"></span>
          <button type="button" class="adm-btn" data-cerrar data-cancelar>Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary">${s ? 'Guardar cambios' : 'Añadir sociedad'}</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const form = ov.querySelector('form');
  SOC_CAMPOS.forEach(([c]) => { if (c !== 'email') forzarMayusculas(form.elements[c]); });
  form.addEventListener('input', () => { form.querySelector('.tall-error').hidden = true; });
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrarFichaSociedad; });
  const bEstado = ov.querySelector('[data-estado]');
  if (bEstado) bEstado.onclick = () => _socCambiarEstado(s);
  form.onsubmit = ev => { ev.preventDefault(); _socGuardar(form); };
  document.addEventListener('keydown', _socTeclas, true);
  if (s) fichaSoloVer(ov.querySelector('.cond-ficha'), tienePermiso('panel_sociedades'), () => abrirFichaSociedad(s.id));   // js/listas.js
  setTimeout(() => { if (ov.isConnected) (s ? ov.querySelector('.cond-ficha-x') : form.elements.nombre).focus(); }, 50);
}

function cerrarFichaSociedad() {
  const ov = document.getElementById('modal-ficha-sociedad');
  if (!ov) return;
  ov.remove();
  document.removeEventListener('keydown', _socTeclas, true);
  const foco = _socFicha && _socFicha.foco;
  _socFicha = null;
  if (foco && document.contains(foco)) foco.focus();
}
function _socTeclas(e) {
  if (e.key !== 'Escape' || document.getElementById('_ac-ok')) return;
  e.preventDefault(); e.stopPropagation(); cerrarFichaSociedad();
}

async function _socGuardar(form) {
  const errEl = form.querySelector('.tall-error');
  const fallo = (txt, campo) => { errEl.textContent = txt; errEl.hidden = false; if (campo) form.elements[campo].focus(); };
  const id = _socFicha.id, antes = id ? SOCIEDADES.find(s => s.id === id) : null;
  const d = {};
  SOC_CAMPOS.forEach(([c]) => {
    const v = form.elements[c].value.trim().replace(/\s+/g, ' ');
    d[c] = (c === 'email' ? v.toLowerCase() : v.toUpperCase()) || null;
  });
  if (!d.nombre || d.nombre === '-') return fallo('El nombre de la sociedad es obligatorio.', 'nombre');
  const repetida = SOCIEDADES.find(s => s.id !== id && _socNorm(s.nombre) === d.nombre);
  if (repetida) return fallo(`Ya existe «${repetida.nombre}»${repetida.activa ? '' : ' (está de baja: ábrela y vuelve a darla de alta)'}.`, 'nombre');
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return fallo('El correo no parece correcto.', 'email');

  const btn = fichaBotonGuardar(form), txt = btn.textContent;
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const { data, error } = id
      ? await sb.from('sociedades').update({ ...d, updated_at: new Date().toISOString() }).eq('id', id).select('id')
      : await sb.from('sociedades').insert({ ...d, creado_por: usuarioActual.nombre }).select('id');
    if (error) return fallo(error.code === '23505' ? 'Ya existe una sociedad con ese nombre.' : 'No se pudo guardar: ' + error.message);
    if (!data || !data.length) return fallo('No se pudo guardar: la sociedad ya no existe o no tienes permiso.');
    // En la base de datos ya se han cambiado solos; aquí, los que están cargados
    if (antes && antes.nombre !== d.nombre) {
      const viejo = _socNorm(antes.nombre);
      [...CONDUCTORES, ...GRUPOS.flatMap(g => g.vehiculos)].forEach(x => { if (_socNorm(x.sociedad) === viejo) x.sociedad = d.nombre; });
    }
    registrarAccion('ADMIN', id ? 'Editar sociedad' : 'Añadir sociedad', antes && antes.nombre !== d.nombre ? `${antes.nombre} → ${d.nombre}` : d.nombre);
    mostrarToast(id ? `✓ ${d.nombre}: cambios guardados` : `✓ ${d.nombre} añadida`, 'success');
    cerrarFichaSociedad();
    abrirAdminSociedades();
  } catch (e) {
    fallo('No se pudo guardar: ' + (e.message || 'error de conexión'));
  } finally { btn.disabled = false; btn.textContent = txt; }
}

async function _socCambiarEstado(s) {
  const baja = s.activa;
  if (baja) {
    const c = _socConductores(s).length, v = _socVehiculos(s).length;
    const tiene = [c && `${c} ${c === 1 ? 'conductor' : 'conductores'}`, v && `${v} ${v === 1 ? 'vehículo' : 'vehículos'}`].filter(Boolean).join(' y ');
    if (!await appConfirm(`<strong>${esc(s.nombre)}</strong> dejará de salir en los desplegables. Se puede volver a dar de alta.` +
      (tiene ? `<br><br>Ahora la ${c + v === 1 ? 'tiene' : 'tienen'} <strong>${tiene}</strong>, que la conservarán hasta que se les cambie.` : ''),
      { titulo: '¿Dar de baja esta sociedad?', icono: '🏢', labelOk: 'Dar de baja' })) return;
  }
  const { data, error } = await sb.from('sociedades').update({ activa: !baja, updated_at: new Date().toISOString() }).eq('id', s.id).select('id')
    .then(r => r, e => ({ error: e }));
  if (error || !data || !data.length) { mostrarToast('No se pudo guardar: ' + ((error && error.message) || 'la sociedad ya no existe'), 'error'); return; }
  registrarAccion('ADMIN', baja ? 'Baja de sociedad' : 'Alta de sociedad', s.nombre);
  mostrarToast(baja ? `✓ ${s.nombre}: de baja` : `✓ ${s.nombre}: activa de nuevo`, 'success');
  cerrarFichaSociedad();
  abrirAdminSociedades();
}
