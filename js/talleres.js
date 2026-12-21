// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/talleres.js — TALLERES Y ORDEN DE TRASLADO AL TALLER
//
// · Panel Admin → Talleres: alta, modificación y baja (tabla `talleres`). Un
//   taller de baja no sale para elegir, pero se conserva en el historial.
// · Orden de traslado: en un vehículo bloqueado, o en uno que sigue circulando con una avería
//   abierta (desde Incidencias activas; no se bloquea), cualquier responsable puede
//   imprimir la hoja para llevarlo al taller (botón «Traslado» de su fila o en
//   «Ver motivo del bloqueo»). Al sacarla, su avería pasa a «En taller» con el
//   nombre del taller. El vehículo sigue bloqueado.
// · Orden de recogida: si el vehículo bloqueado ya está en un taller, el mismo
//   botón pasa a «Recogida» y saca la hoja para ir a buscarlo. No cambia la
//   avería ni el bloqueo: eso se hace al marcarla reparada o desbloquear.
// · Incidencias activas: «Traslado» en las que están sin gestionar y «Recogida» en las que
//   están en taller. Si la orden ya se sacó, el botón es «Reimprimir…», que imprime directamente la última, sin abrir la ventana ni cambiar nada.
// · En averías y mantenimientos el taller se elige de esta misma lista.
// ════════════════════════════════════════════════════════════════════════════

let TALLERES = [];
let _talleresOk = false;        // true cuando se ha podido leer la tabla
let _tallVehiculos = [];        // averías que están ahora en un taller
let _tallFicha = null;          // { id|null, foco } de la ficha abierta

async function cargarTalleres() {
  try {
    const { data, error } = await sb.from('talleres').select('*').order('nombre');
    if (error) throw error;
    TALLERES = data || [];
    _talleresOk = true;
  } catch (e) { console.warn('No se pudieron cargar los talleres:', e.message || e); }
  return _talleresOk;
}

/** Clave para comparar nombres: «ESCOBAR», «Talleres Escobar» y «ESCOBAR - 17:00H» son el mismo. */
function tallerClave(nombre) {
  return String(nombre || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(' - ')[0].replace(/\bS\.?\s?L\.?(?=\s|$)/g, '').replace(/\bTALLER(ES)?\b/g, '')
    .replace(/[^A-Z0-9]+/g, ' ').trim();
}

/** De las averías sin reparar de un vehículo, la que lo tiene ahora en un taller (o null). */
function averiaEnTaller(averias) {
  const inm = (averias || []).filter(a => a.inmoviliza);
  return (inm.length ? inm : (averias || [])).find(a => a.estado === 'en_taller') || null;
}

/** Desplegable de talleres para los formularios (name="taller"). Llamar antes a cargarTalleres(). */
function tallerSelectHtml(actual) {
  actual = String(actual || '').trim();
  if (!_talleresOk) return `<input type="text" name="taller" value="${esc(actual)}" placeholder="Opcional">`;
  const activos = TALLERES.filter(t => t.activo);
  const igual = actual ? activos.find(t => tallerClave(t.nombre) === tallerClave(actual)) : null;
  return `<select name="taller"><option value="">Sin indicar</option>` +
    (actual && !igual ? `<option selected>${esc(actual)}</option>` : '') +
    activos.map(t => `<option${t === igual ? ' selected' : ''}>${esc(t.nombre)}</option>`).join('') + `</select>`;
}

// ════════════════════════════════════════════════════════════════════════════
// PANEL ADMIN · LISTA
// ════════════════════════════════════════════════════════════════════════════
async function abrirAdminTalleres() {
  if (!_talleresOk) listaAviso('talleres', 'Cargando talleres…');
  const [ok, av] = await Promise.all([
    cargarTalleres(),
    sb.from('averias').select('matricula, taller, descripcion').eq('estado', 'en_taller').then(r => r, () => ({}))
  ]);
  if (av && av.data) _tallVehiculos = av.data;
  if (!ok) { listaAviso('talleres', 'No se pudieron cargar los talleres. Comprueba la conexión y vuelve a pulsar «Buscar».'); return; }
  renderAdminTalleres();
}

function _tallEnTaller(t) {
  const k = tallerClave(t.nombre);
  return k ? _tallVehiculos.filter(a => tallerClave(a.taller) === k) : [];
}

let _tallVisibles = [];
function renderAdminTalleres() {
  const val = id => document.getElementById(id).value;
  const espec = t => String(t.especialidad || '').split(/[,/]/).map(x => x.trim().toUpperCase()).filter(Boolean);   // «MECÁNICA, FRÍO» son dos
  lstOpciones('tall-filtro-especialidad', 'Todas', [...new Set(TALLERES.flatMap(espec))].sort((a, b) => a.localeCompare(b, 'es')));
  const txt = val('tall-filtro-txt'), esp = val('tall-filtro-especialidad'), estado = val('tall-filtro-estado'), dentro = val('tall-filtro-dentro');
  _tallVisibles = TALLERES.filter(t =>
    (!estado || (estado === 'activos') === t.activo) &&
    (!esp || espec(t).includes(esp)) &&
    (!dentro || (dentro === 'si') === _tallEnTaller(t).length > 0) &&
    lstContiene(txt, [t.nombre, t.poblacion, t.direccion, t.telefono, t.contacto, t.cif])
  ).sort((a, b) => (b.activo - a.activo) || a.nombre.localeCompare(b.nombre, 'es'));
  listaPintar('talleres');
}

listaDefinir('talleres', {
  cols: [
    { t: 'Taller', v: t => t.nombre, link: t => () => abrirFichaTaller(t.id) },
    { t: 'Especialidad', v: t => t.especialidad, cls: 'lst-nom', tit: 1 }, { t: 'Teléfono', v: t => t.telefono }, { t: 'Contacto', v: t => t.contacto, cls: 'lst-nom', tit: 1 },
    { t: 'Dirección', cls: 'lst-largo', tit: 1, v: t => [t.direccion, t.poblacion].filter(Boolean).join(' · ') || 'Sin dirección', h: t => esc([t.direccion, t.poblacion].filter(Boolean).join(' · ')) || '<span class="lst-falta">Sin dirección</span>' },
    { t: 'Vehículos que tiene ahora', cls: 'lst-texto', v: t => _tallEnTaller(t).map(a => a.matricula).join(' '), h: t => [...new Set(_tallEnTaller(t).map(a => a.matricula))].map(m =>
      irAVehiculo(m) ? `<button type="button" class="lst-link" data-mat="${esc(m)}">${esc(m)}</button>` : esc(m)).join(', ') },
    { t: 'Estado', v: t => t.activo ? 'Activo' : 'De baja', h: t => t.activo ? lstPunto('ok', 'Activo') : lstPunto('gris', 'De baja') }
  ],
  datos: () => _tallVisibles,
  abrir: () => { if (_talleresOk) renderAdminTalleres(); else cargarTalleres().then(ok => { if (ok) renderAdminTalleres(); }); },   // las especialidades del filtro
  buscar: () => abrirAdminTalleres(),
  vacio: 'No hay talleres con estos filtros.',
  defecto: { 'tall-filtro-estado': 'activos' },
  accion: b => { const ir = irAVehiculo(b.dataset.mat); if (ir) ir(); },
  menu: t => [
    { txt: 'Abrir la ficha', hacer: () => abrirFichaTaller(t.id) },
    { txt: t.activo ? 'Dar de baja' : 'Volver a dar de alta', peligro: t.activo, hacer: () => _tallCambiarEstado(t) }
  ]
});

// ════════════════════════════════════════════════════════════════════════════
// PANEL ADMIN · FICHA (alta, modificación y baja)
// ════════════════════════════════════════════════════════════════════════════
const TALL_CAMPOS = [
  // [campo, etiqueta, ancho, atributos]
  ['nombre',       'Nombre del taller *', true,  ''],
  ['especialidad', 'Especialidad',        false, 'placeholder="MECÁNICA, NEUMÁTICOS…"'],
  ['cif',          'CIF',                 false, 'class="mono"'],
  ['direccion',    'Dirección',           true,  ''],
  ['poblacion',    'Población',           false, ''],
  ['cp',           'Código postal',       false, 'class="mono" inputmode="numeric" maxlength="5"'],
  ['telefono',     'Teléfono',            false, 'class="mono" inputmode="tel"'],
  ['contacto',     'Persona de contacto', false, ''],
  ['email',        'Correo',              false, 'inputmode="email"'],
  ['horario',      'Horario',             false, 'placeholder="L-V 8:00 A 18:00"']
];

function abrirFichaTaller(id) {
  const t = id ? TALLERES.find(x => x.id === id) : null;
  if (id && !t) return;
  cerrarFichaTaller();
  _tallFicha = { id: t ? t.id : null, foco: document.activeElement };
  const dentro = t ? _tallEnTaller(t) : [];
  const ov = document.createElement('div');
  ov.id = 'modal-ficha-taller';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha" role="dialog" aria-modal="true" aria-labelledby="tall-ficha-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-ini" aria-hidden="true">${t ? esc(_condIniciales(t.nombre)) : '+'}</div>
        <div class="cond-ficha-tit">
          <div class="cond-ficha-sup">Taller · ${t ? (t.activo ? 'Activo' : 'De baja') : 'Nuevo'}</div>
          <h2 id="tall-ficha-tit">${t ? esc(t.nombre) : 'Añadir taller'}</h2>
        </div>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <form novalidate>
        <div class="cond-ficha-body">
          <div class="cond-ficha-grid">${TALL_CAMPOS.map(([c, lbl, ancho, attrs]) =>
            `<label class="cond-campo${ancho ? ' cond-campo-ancho' : ''}"><span>${lbl}</span>
              <input type="text" name="${c}" value="${esc(t ? t[c] : '')}" autocomplete="off" ${attrs}></label>`).join('')}
          </div>
          ${dentro.length ? `<div><div class="cond-ficha-lbl">Ahora en el taller</div>
            <div class="tall-dentro">${dentro.map(a => `<div><span class="cond-hab">${esc(a.matricula)}</span><span>${esc(a.descripcion)}</span></div>`).join('')}</div></div>` : ''}
          <div class="tall-error" role="alert" hidden></div>
        </div>
        <div class="cond-ficha-pie">
          ${t ? `<button type="button" class="adm-btn ${t.activo ? 'cond-btn-eliminar' : ''}" data-estado>${t.activo ? 'Dar de baja' : 'Volver a dar de alta'}</button>` : ''}
          <span style="flex:1"></span>
          <button type="button" class="adm-btn" data-cerrar data-cancelar>Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary">${t ? 'Guardar cambios' : 'Añadir taller'}</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const form = ov.querySelector('form');
  TALL_CAMPOS.forEach(([c]) => { if (c !== 'email') forzarMayusculas(form.elements[c]); });
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrarFichaTaller; });
  const bEstado = ov.querySelector('[data-estado]');
  if (bEstado) bEstado.onclick = () => _tallCambiarEstado(t);
  form.onsubmit = ev => { ev.preventDefault(); _tallGuardar(form); };
  document.addEventListener('keydown', _tallTeclas, true);
  if (t) fichaSoloVer(ov.querySelector('.cond-ficha'), tienePermiso('panel_talleres'), () => abrirFichaTaller(t.id));   // js/listas.js
  setTimeout(() => (t ? ov.querySelector('.cond-ficha-x') : form.elements.nombre).focus(), 50);
}

function cerrarFichaTaller() {
  const ov = document.getElementById('modal-ficha-taller');
  if (!ov) return;
  ov.remove();
  document.removeEventListener('keydown', _tallTeclas, true);
  const foco = _tallFicha && _tallFicha.foco;
  _tallFicha = null;
  if (foco && document.contains(foco)) foco.focus();
}

function _tallTeclas(e) {
  if (e.key !== 'Escape' || document.getElementById('_ac-ok')) return;
  e.preventDefault(); e.stopPropagation(); cerrarFichaTaller();
}

async function _tallGuardar(form) {
  const errEl = form.querySelector('.tall-error');
  const fallo = txt => { errEl.textContent = txt; errEl.hidden = false; };
  errEl.hidden = true;
  const id = _tallFicha.id;
  const antes = id ? TALLERES.find(t => t.id === id) : null;
  const d = {};
  TALL_CAMPOS.forEach(([c]) => {
    const v = form.elements[c].value.trim().replace(/\s+/g, ' ');
    d[c] = (c === 'email' ? v.toLowerCase() : v.toUpperCase()) || null;
  });
  if (!d.nombre) { form.elements.nombre.focus(); return fallo('El nombre del taller es obligatorio.'); }
  const clave = tallerClave(d.nombre);
  const repetido = TALLERES.find(t => t.id !== id && (clave ? tallerClave(t.nombre) === clave : t.nombre === d.nombre));
  if (repetido) return fallo(`Ya existe «${repetido.nombre}»${repetido.activo ? '' : ' (está de baja: ábrelo y vuelve a darlo de alta)'}.`);
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return fallo('El correo no parece correcto.');

  const btn = fichaBotonGuardar(form);
  const txt = btn.textContent;
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const { data, error } = id
      ? await sb.from('talleres').update({ ...d, updated_at: new Date().toISOString() }).eq('id', id).select('id')
      : await sb.from('talleres').insert({ ...d, creado_por: usuarioActual.nombre }).select('id');
    if (error) return fallo(error.code === '23505' ? 'Ya existe un taller con ese nombre.' : 'No se pudo guardar: ' + error.message);
    if (!data || !data.length) return fallo('No se pudo guardar: el taller ya no existe.');
    // Si cambia el nombre, los vehículos que están allí ahora lo siguen llevando bien puesto
    let avisoNombre = false;
    if (antes && antes.nombre !== d.nombre) {
      const nombres = [...new Set(_tallEnTaller(antes).map(a => a.taller))];
      if (nombres.length) {
        const r = await sb.from('averias').update({ taller: d.nombre }).eq('estado', 'en_taller').in('taller', nombres);
        avisoNombre = !!r.error;
      }
    }
    registrarAccion('ADMIN', id ? 'Editar taller' : 'Añadir taller', antes && antes.nombre !== d.nombre ? `${antes.nombre} → ${d.nombre}` : d.nombre);
    if (avisoNombre) mostrarToast('Taller guardado, pero no se pudo cambiar el nombre en las averías abiertas', 'error');
    else mostrarToast(id ? `✓ ${d.nombre}: cambios guardados` : `✓ ${d.nombre} añadido`, 'success');
    cerrarFichaTaller();
    abrirAdminTalleres();
  } catch (e) {
    fallo('No se pudo guardar: ' + (e.message || 'error de conexión'));
  } finally { btn.disabled = false; btn.textContent = txt; }
}

async function _tallCambiarEstado(t) {
  const baja = t.activo;
  if (baja) {
    const n = _tallEnTaller(t).length;
    const ok = await appConfirm(
      `<strong>${esc(t.nombre)}</strong> dejará de salir al elegir taller. Se conserva en el historial y se puede volver a dar de alta.` +
      (n ? `<br><br>Ahora mismo tiene <strong>${n} ${n === 1 ? 'vehículo' : 'vehículos'}</strong> vuestro${n === 1 ? '' : 's'}.` : ''),
      { titulo: '¿Dar de baja este taller?', icono: '🔧', labelOk: 'Dar de baja' });
    if (!ok) return;
  }
  const { data, error } = await sb.from('talleres').update({ activo: !baja, updated_at: new Date().toISOString() }).eq('id', t.id).select('id')
    .then(r => r, e => ({ error: e }));
  if (error || !data || !data.length) { mostrarToast('No se pudo guardar: ' + ((error && error.message) || 'el taller ya no existe'), 'error'); return; }
  registrarAccion('ADMIN', baja ? 'Baja de taller' : 'Alta de taller', t.nombre);
  mostrarToast(baja ? `✓ ${t.nombre}: de baja` : `✓ ${t.nombre}: activo de nuevo`, 'success');
  cerrarFichaTaller();
  abrirAdminTalleres();
}

// ════════════════════════════════════════════════════════════════════════════
// ORDEN DE TRASLADO AL TALLER / RECOGIDA DEL TALLER (vehículo bloqueado · cualquier responsable)
// ════════════════════════════════════════════════════════════════════════════
let _trasAbriendo = false;

/** Lo que sale en la orden como motivo: el del bloqueo o, si no está bloqueado, su avería. */
const _trasMotivo = (v, averia) => (v.bloqueado && v.motivo_bloqueo) || (averia && averia.descripcion) || v.motivo_bloqueo || '';

/**
 * Traslado o recogida según esté o no en un taller. forzarTraslado: llevarlo a otro o repetir la hoja.
 * averiaId: la avería que se lleva. Hace falta si el vehículo no está bloqueado (puede circular con ella).
 */
async function abrirOrdenTraslado(matricula, forzarTraslado, averiaId) {
  if (!usuarioActual || _trasAbriendo || document.getElementById('modal-traslado')) return;
  const v = _getVehiculo(matricula);
  if (!v || (!v.bloqueado && !averiaId)) { mostrarToast('Este vehículo ya no está bloqueado', 'info'); return; }
  _trasAbriendo = true;
  const bloqueado = !!v.bloqueado;
  let yaEn, recogida, previa, averia;
  try {
    const [ok, av] = await Promise.all([cargarTalleres(), _trasAverias(matricula)]);
    if (!ok) { mostrarToast('No se pudieron cargar los talleres. Comprueba la conexión.', 'error'); return; }
    averia = av.find(a => a.id === averiaId) || null;
    if (!bloqueado && !averia) { mostrarToast('Esa avería ya está reparada. Vuelve a buscar.', 'info'); return; }
    yaEn = averia && averia.estado === 'en_taller' ? averia : averiaEnTaller(av);
    recogida = !!yaEn && !forzarTraslado;
    previa = yaEn ? await _trasUltimaOrden(matricula, recogida ? 'Orden de recogida' : 'Orden de traslado', yaEn) : null;
  } catch (e) {
    mostrarToast('No se pudo abrir la orden: ' + (e.message || 'error de conexión'), 'error'); return;
  } finally { _trasAbriendo = false; }

  if (!tienePermiso(recogida ? 'orden_recogida' : 'orden_traslado')) { avisoSinPermiso(); return; }
  const activos = TALLERES.filter(t => t.activo);
  const marcado = yaEn && yaEn.taller ? activos.find(t => tallerClave(t.nombre) === tallerClave(yaEn.taller)) : null;
  // Recogida: el taller ya se sabe (aunque no esté en la lista o esté de baja); si la avería no lo dice, se elige
  const tallerFijo = recogida && yaEn.taller
    ? (marcado || TALLERES.find(t => tallerClave(t.nombre) === tallerClave(yaEn.taller)) || { nombre: yaEn.taller }) : null;
  const empKeys = Object.keys(EMPRESAS);
  const empSel = _trasEmpresa(v, previa);
  const nave = _registroGrupoActual(matricula);
  const naveSel = (previa && previa.nave) || nave;
  const enGrua = !!previa && previa.modo !== 'CONDUCIENDO';
  const opcion = (name, val, txt, on) => `<label class="tras-op"><input type="radio" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}><span>${txt}</span></label>`;

  const ov = document.createElement('div');
  ov.id = 'modal-traslado';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <form class="tras-box" role="dialog" aria-modal="true" aria-labelledby="tras-tit" novalidate>
      <div class="tras-cab">
        <div class="tras-ico" aria-hidden="true">🔧</div>
        <div class="tras-cab-txt"><strong id="tras-tit">${recogida ? 'ORDEN DE RECOGIDA DEL TALLER' : 'ORDEN DE TRASLADO AL TALLER'}</strong>
          <span>${esc([matricula, v.tipo, nave].filter(Boolean).join(' · '))}</span></div>
        <button type="button" class="tras-x" data-cerrar aria-label="Cerrar">✕</button>
      </div>
      <div class="tras-cuerpo">
        ${previa ? `<div class="tras-info">Rellena con la última orden, del <strong>${esc(previa.cuando)}</strong>${previa.por ? ` (${esc(previa.por)})` : ''}. Revísala y pulsa imprimir.</div>` : ''}
        <div><span class="tras-lbl">${bloqueado ? 'Motivo del bloqueo' : 'Avería'}</span><div class="tras-motivo">${esc(_trasMotivo(v, averia) || 'Sin especificar')}</div></div>
        <div><span class="tras-lbl">${recogida ? 'Se recoge en' : '¿A qué taller va?'}</span>
          ${tallerFijo ? `<div class="tras-fijo"><div><b>${esc(tallerFijo.nombre)}</b>
            <span>${esc([tallerFijo.direccion, tallerFijo.poblacion, tallerFijo.telefono].filter(Boolean).join(' · ') || 'Sin dirección puesta: saldrá en blanco en la hoja')}</span></div>
            ${tienePermiso('orden_traslado') ? '<button type="button" class="tras-link" data-traslado>Llevarlo a otro taller o repetir la orden de traslado</button>' : ''}</div>`
          : activos.length ? `<div class="tras-talleres">${activos.map(t => `<label class="tras-taller"><input type="radio" name="taller" value="${esc(t.id)}"${t === marcado ? ' checked' : ''}>
            <span><b>${esc(t.nombre)}</b>${esc(t.especialidad || t.poblacion || '')}</span></label>`).join('')}</div>
          <div class="tras-aviso" data-sin-dir hidden>Este taller no tiene la dirección puesta y saldrá en blanco en la hoja. Un administrador puede completarla en Panel Admin → Talleres.</div>`
          : '<div class="tras-aviso">No hay talleres activos. Un administrador tiene que darlos de alta en Panel Admin → Talleres.</div>'}
        </div>
        ${recogida ? `<div><span class="tras-lbl">¿A qué nave vuelve?</span><div class="tras-ops tras-naves">${GRUPOS.map(g => opcion('nave', g.nombre, esc(g.nombre), g.nombre === naveSel)).join('')}</div></div>` : ''}
        <div class="tras-dos">
          <div><span class="tras-lbl">Empresa</span><div class="tras-ops">${empKeys.map(k => opcion('empresa', k, EMPRESAS[k].label, k === empSel)).join('')}</div></div>
          <div><span class="tras-lbl">${recogida ? '¿Cómo vuelve?' : '¿Cómo va?'}</span><div class="tras-ops">${opcion('modo', 'CONDUCIENDO', '🚛 Conduciendo', !enGrua)}${opcion('modo', 'EN GRÚA', '<svg class="tras-grua" viewBox="0 0 32 24" aria-hidden="true"><path d="M19 17V7h5l5 5v5z" fill="#e84545"/><path d="M22 9h1.6l3 3H22z" fill="#fff"/><path d="M2 14h17v3H2z" fill="#f5a623"/><path d="M16 14 5 4v5" fill="none" stroke="#f5a623" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 9c0 2.6-3 2.4-3 .4" fill="none" stroke="#8790a3" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="19" r="3" fill="#4a5366"/><circle cx="24" cy="19" r="3" fill="#4a5366"/><circle cx="8" cy="19" r="1.1" fill="#fff"/><circle cx="24" cy="19" r="1.1" fill="#fff"/></svg>En grúa', enGrua)}</div></div>
        </div>
        <label data-campo-chofer><span class="tras-lbl">${recogida ? 'Chofer que lo recoge' : 'Chofer que lo lleva'}</span>
          <span class="operario-search-wrap tras-buscador">
            <input type="text" name="chofer" class="operario-search-input" data-mat="${esc(matricula)}" placeholder="Buscar nombre, DNI…" autocomplete="off">
            <span class="operario-search-icon">🔍</span></span></label>
        <label data-campo-grua hidden><span class="tras-lbl">Empresa de grúa (opcional)</span>
          <input type="text" name="grua" autocomplete="off"></label>
        <label><span class="tras-lbl">${recogida ? 'Nota para el chofer o el taller (opcional)' : 'Observaciones (opcional)'}</span>
          <textarea name="obs" rows="2" maxlength="400"></textarea></label>
        <div class="tras-info">${!bloqueado
          ? (recogida
            ? 'El vehículo no está bloqueado. Cuando vuelva, marca su avería como reparada.'
            : 'Al imprimir, la avería quedará <strong>en taller</strong> con el taller elegido. El vehículo <strong>no se bloquea</strong>: seguirá saliendo disponible en el cuadrante.')
          : recogida
          ? 'El vehículo sigue <strong>bloqueado</strong>. Cuando vuelva, marca su avería como reparada o desbloquéalo para poder asignarlo.'
          : 'Al imprimir, la avería quedará <strong>en taller</strong> con el taller elegido. El vehículo sigue bloqueado hasta que se repare.'}</div>
        <div class="tras-error" role="alert" hidden></div>
      </div>
      <div class="tras-pie"><button type="button" class="tras-btn" data-cerrar>Cancelar</button>
        <button type="submit" class="tras-btn ok"${activos.length || tallerFijo ? '' : ' disabled'}>🖨️ Imprimir orden</button></div>
    </form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const cerrar = () => { _cerrarDd(); ov.remove(); document.removeEventListener('keydown', teclas, true); };
  // Escape cierra primero la lista de choferes, si está abierta
  const teclas = e => {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    if (document.getElementById('operario-dropdown').classList.contains('open')) _cerrarDd(true); else cerrar();
  };
  document.addEventListener('keydown', teclas, true);
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrar; });
  const bTraslado = ov.querySelector('[data-traslado]');
  if (bTraslado) bTraslado.onclick = () => { cerrar(); abrirOrdenTraslado(matricula, true, averiaId); };
  forzarMayusculas(form.elements.grua);
  // Mismo buscador que al asignar chofer en el cuadrante (habituales primero, nombre, DNI o Nº)
  const inpChofer = form.elements.chofer;
  inpChofer._alElegir = c => {
    inpChofer.value = inpChofer.dataset.elegido = c.nombre;
    inpChofer._conductor = c;
    form.querySelector('.tras-error').hidden = true;
    inpChofer.blur();
  };
  inpChofer.addEventListener('focus', () => { inpChofer.select(); _ddMat = matricula; _buscadorInputActivo = inpChofer; _renderDd(inpChofer, ''); });
  inpChofer.addEventListener('input', () => filtrarBuscadorOperario(inpChofer));
  inpChofer.addEventListener('blur', cerrarBuscadorOperario);
  inpChofer.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();                               // Intro no imprime: elige si solo queda uno
    if (_ddResultados.length === 1) { const c = _ddResultados[0]; _cerrarDd(); inpChofer._alElegir(c); }
  });
  forzarMayusculas(form.elements.obs);
  if (previa) {
    if (enGrua) form.elements.grua.value = previa.quien;
    else {
      const c = CONDUCTORES.find(x => x.nombre.trim().toUpperCase() === previa.quien);
      if (c) { inpChofer.value = inpChofer.dataset.elegido = c.nombre; inpChofer._conductor = c; }
    }
    form.elements.obs.value = previa.obs;
  }

  const tallerSel = () => tallerFijo || activos.find(t => t.id === (form.querySelector('[name=taller]:checked') || {}).value);
  const refrescar = () => {
    const t = tallerSel();
    const sinDir = ov.querySelector('[data-sin-dir]');
    if (sinDir) sinDir.hidden = !t || !!t.direccion;
    const grua = form.querySelector('[name=modo]:checked').value !== 'CONDUCIENDO';
    ov.querySelector('[data-campo-chofer]').hidden = grua;
    ov.querySelector('[data-campo-grua]').hidden = !grua;
  };
  form.addEventListener('change', refrescar);
  form.addEventListener('input', () => { form.querySelector('.tras-error').hidden = true; });
  refrescar();

  form.onsubmit = async ev => {
    ev.preventDefault();
    const errEl = form.querySelector('.tras-error');
    const fallo = txt => { errEl.textContent = txt; errEl.hidden = false; errEl.scrollIntoView({ block: 'nearest' }); };
    errEl.hidden = true;
    const t = tallerSel();
    const emp = (form.querySelector('[name=empresa]:checked') || {}).value;
    const modo = form.querySelector('[name=modo]:checked').value;
    const quien = (modo === 'CONDUCIENDO' ? inpChofer.dataset.elegido || '' : form.elements.grua.value).trim().replace(/\s+/g, ' ').toUpperCase();
    if (!t) return fallo(recogida ? 'Elige en qué taller está.' : 'Elige a qué taller va.');
    const naveVuelve = recogida ? (form.querySelector('[name=nave]:checked') || {}).value : '';
    if (recogida && !naveVuelve) return fallo('Elige a qué nave vuelve.');
    if (!emp) return fallo('Elige la empresa.');
    if (modo === 'CONDUCIENDO' && !quien) return fallo('Elige en la lista el chofer que lo ' + (recogida ? 'recoge' : 'lleva') + '.');
    const btn = form.querySelector('.tras-btn.ok');
    btn.disabled = true; btn.textContent = 'Preparando…';
    const obs = form.elements.obs.value.trim().toUpperCase();
    let error = null;
    try { if (!recogida) await _trasMarcarEnTaller(matricula, v, t.nombre, averiaId, bloqueado); }
    catch (e) { error = e.message || 'error de conexión'; }
    if (error) {
      btn.disabled = false; btn.textContent = '🖨️ Imprimir orden';
      return fallo('No se pudo marcar la avería en taller, así que no se ha sacado la orden: ' + error);
    }
    // De aquí salen los datos al reimprimir (_trasUltimaOrden). Una reimpresión igual no se apunta otra vez
    const detalle = `${matricula} · ${t.nombre}${recogida ? ' → ' + naveVuelve : ''} · ${modo}${quien ? ' · ' + quien : ''} · Empresa: ${EMPRESAS[emp].label}${obs ? ' · Obs: ' + obs.replace(/\s+/g, ' ') : ''}`;
    if (!previa || previa.detalle !== detalle) {
      // Ya apuntada, en Incidencias activas el botón pasa a «Reimprimir…»
      Promise.resolve(registrarAccion('MANTENIMIENTO', recogida ? 'Orden de recogida' : 'Orden de traslado', detalle)).then(() => {
        const m = document.getElementById('modal-incidencias-pendientes');
        if (m && m.classList.contains('open')) cargarIncidenciasPendientesModal();
      });
    }
    cerrar();
    _trasImprimir({ matricula, v: { ...v, motivo_bloqueo: _trasMotivo(v, averia) }, taller: t, empKey: emp, nave: recogida ? naveVuelve : nave, modo, quien, cond: modo === 'CONDUCIENDO' ? inpChofer._conductor : null, obs, recogida });
    mostrarToast(recogida ? `✓ ${matricula}: orden de recogida` : `✓ ${matricula}: en taller (${t.nombre})`, 'success');
  };
}

async function _trasAverias(matricula) {
  const { data, error } = await sb.from('averias').select('id, descripcion, estado, taller, inmoviliza, incidencia_id, created_at')
    .eq('matricula', matricula).neq('estado', 'reparada');
  if (error) throw error;
  return data || [];
}

/** Última orden (traslado o recogida) de esta avería en su taller actual, para reimprimirla; null si no hay. */
async function _trasUltimaOrden(matricula, accion, averia) {
  try {
    // 10 min de margen: la hora de la orden la pone el PC y la de la avería, el servidor
    const desde = new Date(new Date(averia.created_at).getTime() - 600000).toISOString();
    const { data } = await sb.from('log_acciones').select('timestamp, nombre, detalle')
      .eq('accion', accion).like('detalle', `${matricula} · %`).gte('timestamp', desde)
      .order('timestamp', { ascending: false }).limit(1);
    const reg = data && data[0];
    // MATRÍCULA · TALLER[ → NAVE] · MODO[ · QUIÉN][ · Empresa: X][ · Obs: Y]
    const m = reg && reg.detalle.slice(matricula.length + 3)
      .match(/^(.*?)(?: → (.*?))? · (CONDUCIENDO|EN GRÚA)(?: · (?!Empresa: |Obs: )(.*?))?(?: · Empresa: (.*?))?(?: · Obs: (.*))?$/);
    if (!m || (averia.taller && tallerClave(m[1]) !== tallerClave(averia.taller))) return null;
    const f = new Date(reg.timestamp);
    return {
      taller: m[1], nave: m[2] || '', modo: m[3], quien: (m[4] || '').trim().toUpperCase(), empresa: m[5] || '', obs: m[6] || '',
      detalle: reg.detalle, por: reg.nombre || '',
      cuando: `${f.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })} a las ${f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`
    };
  } catch (e) { return null; }   // sin la anterior, la ventana se abre sin rellenar
}

/** Empresa de la hoja: la de la última orden o, si no, la sociedad del vehículo (si es una de las de las órdenes). */
function _trasEmpresa(v, previa) {
  const norm = s => String(s || '').toUpperCase().replace(/&AMP;/g, '&').replace(/[^A-Z0-9]/g, '');
  const soc = norm(v.sociedad);
  const claves = Object.keys(EMPRESAS);
  return (previa && claves.find(k => EMPRESAS[k].label === previa.empresa)) ||
    (soc ? claves.find(k => norm(EMPRESAS[k].label).startsWith(soc) || norm(EMPRESAS[k].razon).startsWith(soc)) : null) || null;
}

/** Órdenes ya sacadas de los vehículos que están en taller: { matrícula: { traslado, recogida, averia } }. */
async function trasOrdenesSacadas(matriculas) {
  const res = {};
  await Promise.all([...new Set(matriculas)].map(async m => {
    try {
      const averia = averiaEnTaller(await _trasAverias(m));
      if (!averia) return;
      const [traslado, recogida] = await Promise.all([
        _trasUltimaOrden(m, 'Orden de traslado', averia), _trasUltimaOrden(m, 'Orden de recogida', averia)]);
      res[m] = { traslado, recogida, averia };
    } catch (e) { /* sin conexión: esa tarjeta sale sin los botones */ }
  }));
  return res;
}

/** Imprime otra vez la última orden, con los mismos datos. No cambia la avería ni se apunta en el historial. */
async function reimprimirOrdenTaller(matricula, recogida, btn) {
  const v = _getVehiculo(matricula);
  if (!usuarioActual || !v) return;
  if (btn) btn.disabled = true;
  try {
    const [ok, ordenes] = await Promise.all([cargarTalleres(), trasOrdenesSacadas([matricula])]);
    const o = ordenes[matricula];
    const previa = o && (recogida ? o.recogida : o.traslado);
    if (!ok || !previa) { mostrarToast('No se pudo reimprimir: no se encuentra la orden. Recarga e inténtalo de nuevo.', 'error'); return; }
    const taller = TALLERES.find(t => tallerClave(t.nombre) === tallerClave(previa.taller)) || { nombre: previa.taller };
    const empKey = _trasEmpresa(v, previa);
    const cond = previa.modo === 'CONDUCIENDO' ? CONDUCTORES.find(c => c.nombre.trim().toUpperCase() === previa.quien) : null;
    if (!empKey || (previa.modo === 'CONDUCIENDO' && !cond)) {
      // Falta un dato (p. ej. el chofer ya no está en Conductores): se abre la ventana para completarlo
      mostrarToast(!empKey ? 'Elige la empresa para reimprimir la orden' : 'Ese chofer ya no está en Conductores: elige otro', 'info');
      abrirOrdenTraslado(matricula, !recogida, o.averia.id);
      return;
    }
    _trasImprimir({ matricula, v: { ...v, motivo_bloqueo: _trasMotivo(v, o.averia) }, taller, empKey,
      nave: (recogida && previa.nave) || _registroGrupoActual(matricula), modo: previa.modo, quien: previa.quien, cond, obs: previa.obs, recogida });
  } finally { if (btn) btn.disabled = false; }
}

/**
 * Deja en taller la avería que tiene bloqueado el vehículo (y la elegida en la lista, averiaId).
 * Si el bloqueo no tenía avería, la crea. Sin bloqueo solo se toca la elegida.
 */
async function _trasMarcarEnTaller(matricula, v, taller, averiaId, bloqueado) {
  const norm = s => String(s || '').replace(/^Avería:\s*/i, '').replace(/\s+/g, ' ').trim().toUpperCase();
  const motivo = norm(v.motivo_bloqueo);
  const averias = await _trasAverias(matricula);   // recién leídas: otro puede haberlas tocado
  const elegida = averias.filter(a => a.id === averiaId);
  if (!bloqueado && !elegida.length) throw new Error('la avería ya está reparada');
  let suyas = bloqueado ? averias.filter(a => a.inmoviliza || a.id === averiaId) : elegida;
  if (!suyas.length) suyas = averias.filter(a => motivo && norm(a.descripcion) === motivo);
  const ahora = new Date().toISOString();

  if (suyas.length) {
    const cambiar = suyas.filter(a => a.estado !== 'en_taller' || tallerClave(a.taller) !== tallerClave(taller));
    if (!cambiar.length) return;                   // ya estaba en ese taller
    const { error } = await sb.from('averias').update({ estado: 'en_taller', taller, updated_at: ahora })
      .in('id', cambiar.map(a => a.id)).neq('estado', 'reparada');
    if (error) throw error;
  } else {
    // Bloqueado a mano, sin avería: se crea, enlazada a su incidencia si la hay
    const { data: incs } = await sb.from('incidencias').select('id, descripcion')
      .eq('matricula', matricula).neq('estado', 'COMPLETADO');
    const usadas = new Set(averias.map(a => a.incidencia_id));
    const inc = (incs || []).find(i => !usadas.has(i.id) && motivo && norm(i.descripcion) === motivo);
    const { error } = await sb.from('averias').insert({
      matricula, descripcion: motivo || 'VEHÍCULO BLOQUEADO', estado: 'en_taller', taller, fecha: _mantHoyISO(),
      inmoviliza: true, bloqueo_aplicado: true, reportado_por: v.bloqueado_por || _mantUsuario(),
      incidencia_id: inc ? inc.id : null
    });
    if (error) throw error;
    if (inc) await sb.from('incidencias').update({ tipo: 'averia' }).eq('id', inc.id).is('tipo', null);
  }
  registrarAccion('MANTENIMIENTO', 'Avería en taller', `${matricula} · ${taller}`);
  _mantRefrescar(matricula);
  const modalInc = document.getElementById('modal-incidencias-pendientes');
  if (modalInc && modalInc.classList.contains('open')) cargarIncidenciasPendientesModal();
}

function _trasImprimir({ matricula, v, taller, empKey, nave, modo, quien, cond, obs, recogida }) {
  const e = _otEsc;
  const emp = EMPRESAS[empKey];
  const orig = UBIC[nave] || {};
  // En estas hojas el chofer sale solo con su Nº de usuario, sin nombre ni DNI (la Orden de Trabajo sí lleva el nombre)
  const numChofer = cond && cond.numUsuario ? cond.numUsuario : quien;
  const sello = SELLOS[empKey];
  const n = new Date();
  const fecha = `${n.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${n.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  const campo = (lbl, val) => `<div><div class="lbl">${lbl}</div><div class="val">${e(val)}</div></div>`;
  const dato = (lbl, val) => `${lbl}: ${e(val || '—')}<br>`;

  const cajaNave = `<div class="caja${recogida ? ' roja' : ''}"><span class="tag">${recogida ? 'Destino' : 'Sale de'}${nave ? ' ' + e(nave) : ''}</span><div class="nom">EMPRESA: ${e(emp.razon)}</div>
          ${dato('DIRECCIÓN', orig.dir)}${dato('POBLACIÓN', orig.pob)}${dato('COD. POSTAL', orig.cp)}${dato('TELÉFONO', orig.tel)}${dato('N.I.F.', emp.nif)}</div>`;
  const cajaTaller = `<div class="caja${recogida ? '' : ' roja'}"><span class="tag">${recogida ? 'Se recoge en' : 'Taller'}</span><div class="nom">${e(taller.nombre)}</div>
          ${dato('DIRECCIÓN', taller.direccion)}${dato('POBLACIÓN', taller.poblacion)}${dato('COD. POSTAL', taller.cp)}${dato('TELÉFONO', taller.telefono)}${taller.contacto ? dato('CONTACTO', taller.contacto) : ''}${taller.horario ? dato('HORARIO', taller.horario) : ''}${dato('C.I.F.', taller.cif)}</div>`;

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Orden de ${recogida ? 'recogida' : 'traslado'} · ${e(matricula)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 portrait; margin: 4mm; }
      * { box-sizing:border-box; margin:0; padding:0; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
      body { font-family:'Barlow',sans-serif; background:#fff; color:#1a1a2e; padding:6mm; overflow-wrap:anywhere; }
      .hoja { display:flex; flex-direction:column; min-height:calc(297mm - 22mm); }
      .cab { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #1a1a2e; padding-bottom:12px; margin-bottom:20px; }
      h1 { font-size:22px; font-weight:900; letter-spacing:2px; }
      .lbl { font-size:9px; font-weight:800; color:#777; letter-spacing:1px; text-transform:uppercase; margin-bottom:4px; }
      .fecha { text-align:right; font-size:14px; font-weight:700; white-space:nowrap; }
      .dos { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-bottom:20px; }
      .caja { border:2px solid #1a1a2e; border-radius:9px; padding:13px; font-size:11px; color:#444; line-height:1.85; }
      .caja.roja { border-color:#e84545; }
      .tag { font-size:9px; font-weight:800; letter-spacing:2px; padding:3px 8px; border-radius:4px; display:inline-block; margin-bottom:9px; text-transform:uppercase; background:#1a1a2e; color:#fff; line-height:1.3; }
      .roja .tag { background:#e84545; }
      .nom { font-size:12px; font-weight:800; color:#1a1a2e; margin-bottom:5px; line-height:1.4; }
      .datos { background:#f5f5fa; border-radius:9px; padding:14px; margin-bottom:20px; }
      .datos h2 { font-size:10px; font-weight:800; letter-spacing:2px; margin-bottom:12px; border-bottom:2px solid #1a1a2e; padding-bottom:6px; text-transform:uppercase; }
      .grid { display:grid; grid-template-columns:1fr 1fr; gap:13px; }
      .val { font-size:13px; font-weight:700; border-bottom:1.5px solid #ccc; padding-bottom:5px; min-height:24px; }
      .motivo { font-size:15px; font-weight:800; color:#1a1a2e; line-height:1.4; }
      .obs { margin-top:20px; border:1.5px dashed #bbb; border-radius:7px; padding:12px; min-height:80px; font-size:13px; font-weight:700; white-space:pre-line; }
      .obs.mano { flex:1 1 0; min-height:40mm; border:2px solid #1a1a2e; }
      .obs.mano .lbl { font-size:11px; color:#1a1a2e; }
      .rec .caja { line-height:1.55; padding:10px 12px; } .rec .tag { margin-bottom:6px; } .rec .nom { margin-bottom:2px; }
      .rec .cab, .rec .dos, .rec .datos { margin-bottom:13px; } .rec .datos { padding:11px 14px; } .rec .grid { gap:8px 13px; } .rec .obs { margin-top:13px; }
      .nota { margin-top:5px; font-size:12px; font-weight:700; color:#1a1a2e; line-height:1.4; }
      .firmas { display:grid; grid-template-columns:1fr 1fr 1.3fr; gap:20px; margin-top:auto; padding-top:24px; }
      .firma { border-top:2px solid #ccc; padding-top:8px; min-height:90px; display:flex; align-items:flex-end; justify-content:center; text-align:center; font-size:10px; font-weight:700; color:#777; letter-spacing:1px; text-transform:uppercase; }
      .firma.sello { flex-direction:column; align-items:center; justify-content:flex-end; gap:6px; }
      .firma img { height:109px; max-width:100%; object-fit:contain; }   /* mismo tamaño que en la Orden de Trabajo */
    </style></head><body><div class="hoja${recogida ? ' rec' : ''}">
      <div class="cab"><h1>${recogida ? 'ORDEN DE RECOGIDA DEL TALLER' : 'ORDEN DE TRASLADO A TALLER'}</h1><div class="fecha"><div class="lbl">Fecha impresión</div>${fecha}</div></div>
      <div class="dos">
        ${recogida ? cajaTaller + cajaNave : cajaNave + cajaTaller}
      </div>
      <div class="datos"><h2>Datos del vehículo y ${recogida ? 'recogida' : 'traslado'}</h2><div class="grid">
        ${campo('Matrícula vehículo', matricula)}${campo('Tipo', v.tipo || '—')}
        ${modo === 'CONDUCIENDO' ? campo(recogida ? 'Chofer que lo recoge' : 'Chofer que lo lleva', numChofer) : campo('Empresa de grúa', quien) + campo('Matrícula de la grúa', '')}
        ${campo(recogida ? 'Vuelve' : 'Traslado', modo)}${modo === 'CONDUCIENDO' ? `<div style="grid-column:1/-1">${campo('Kilómetros', '')}</div>` : campo('Kilómetros', '')}
      </div></div>
      <div class="caja roja"><span class="tag">Avería / motivo</span><div class="motivo">${e(v.motivo_bloqueo || 'Sin especificar')}</div>
        ${recogida && obs ? `<div class="nota">NOTA: ${e(obs)}</div>` : ''}</div>
      ${recogida
        // La rellena a mano alguien del taller: ocupa todo el hueco de la hoja, en blanco
        ? `<div class="obs mano"><div class="lbl">Observaciones del taller</div></div>`
        : `<div class="obs"><div class="lbl">Observaciones</div>${e(obs)}</div>`}
      <div class="firmas"><div class="firma">${modo === 'CONDUCIENDO' ? 'Firma conductor' : 'Firma gruista'}</div><div class="firma">${recogida ? 'Entregado por el taller' : 'Recibido por el taller'}</div>
        <div class="firma sello">${sello ? `<img src="${sello}" alt="">` : `<div>${e(emp.razon)}</div>`}<div>Sello empresa</div></div></div>
    </div></body></html>`;

  // Iframe oculto, como la Orden de Trabajo (evita el bloqueo de ventanas)
  const viejo = document.getElementById('print-traslado-frame');
  if (viejo) viejo.remove();
  const frame = document.createElement('iframe');
  frame.id = 'print-traslado-frame';
  frame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none;visibility:hidden;';
  frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}
