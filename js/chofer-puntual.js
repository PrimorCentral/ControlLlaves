// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/chofer-puntual.js — CHOFER PUNTUAL (no está en Conductores)
//
// · En el cuadrante, al buscar chofer, «+ Chofer puntual» abre una ventana con nombre,
//   DNI (obligatorio) y sociedad. Después sigue como cualquier asignación.
// · Se guarda en `choferes_puntuales`, no en Conductores: no tiene turno, vehículos
//   habituales, ficha ni infracciones. Si vuelve otro día, sale al buscarlo por nombre o DNI.
// · El cuadrante y el historial guardan el nombre, igual que con los conductores; con él se
//   busca aquí el DNI para la Orden de Trabajo y el certificado. Por eso no puede haber dos iguales.
// · Permiso: «chofer_puntual».
// ════════════════════════════════════════════════════════════════════════════
let PUNTUALES = [];
const _puntBuscados = new Set();   // nombres que no se conocían y ya se han ido a buscar
const _puntNorm = s => _lstNorm(s).trim().replace(/\s+/g, ' ');

async function cargarPuntuales() {
  try {
    const { data, error } = await sb.from('choferes_puntuales').select('*').order('nombre');
    if (error) throw error;
    PUNTUALES = (data || []).map(p => ({ ...p, numUsuario: '', puntual: true }));
    return true;
  } catch (e) { console.warn('No se pudieron cargar los choferes puntuales:', e.message || e); return false; }
}

/** Datos de un chofer por su nombre: de Conductores o, si no está, de los puntuales. */
function choferDatos(nombre) {
  const n = _puntNorm(nombre);
  return n ? CONDUCTORES.find(c => _puntNorm(c.nombre) === n) || PUNTUALES.find(p => _puntNorm(p.nombre) === n) || null : null;
}

/** ¿Es puntual? Si no se conoce (lo acaba de poner otro responsable), lo busca una vez y repinta. */
function esPuntual(nombre) {
  if (!CONDUCTORES.length || !String(nombre || '').trim()) return false;
  const c = choferDatos(nombre), n = _puntNorm(nombre);
  if (c) return !!c.puntual;
  if (!_puntBuscados.has(n)) {
    _puntBuscados.add(n);
    cargarPuntuales().then(ok => {
      if (!ok) { _puntBuscados.delete(n); return; }
      const d = choferDatos(nombre);
      if (!d || !d.puntual || !usuarioActual) return;
      if (!(document.activeElement && document.activeElement.classList.contains('operario-search-input'))) renderTabla();
      if (historialCache.length) listaPintar('historial');
    });
  }
  return false;
}
const puntualEtiqueta = nombre => esPuntual(nombre) ? '<span class="tag-puntual">Puntual</span>' : '';

/** Para las listas: al pulsar el nombre, sus datos. */
function irAPuntual(nombre) {
  if (!esPuntual(nombre) || !tienePermiso('chofer_puntual', 'panel_conductores')) return null;
  return () => { const p = choferDatos(nombre);
    abrirDetalle('Chofer puntual · no está en Conductores', p.nombre, [['Documento', x => esc(x.dni)], ['Sociedad', x => esc(x.sociedad || 'Sin indicar')],
      ['Lo añadió', x => esc(x.creado_por || ''), 'lst-nom'], ['Fecha', x => lstFecha(x.created_at)]], [p]); };
}

/** Los que coinciden con lo escrito en el buscador del cuadrante (al menos 2 letras o cifras). */
function puntualesBuscar(q) {
  if (q.length < 2 || !tienePermiso('chofer_puntual')) return [];
  const t = _puntNorm(q);
  return PUNTUALES.filter(p => (_puntNorm(p.nombre).includes(t) || p.dni.includes(q)) && !choferDatos(p.nombre).numUsuario);
}

// ── DNI / NIE ────────────────────────────────────────────────────────────────
/** true si la letra es la que toca. */
function dniValido(d) {
  const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(d);
  if (!m || m[1].length + m[2].length !== 8) return false;
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[+((m[1] ? 'XYZ'.indexOf(m[1]) : '') + m[2]) % 23] === m[3];
}

// ── Ventana ──────────────────────────────────────────────────────────────────
function abrirChoferPuntual(mat, escrito) {
  if (document.getElementById('modal-puntual')) return;
  escrito = String(escrito || '').trim().toUpperCase();
  const esDni = /\d/.test(escrito);
  const ov = document.createElement('div');
  ov.id = 'modal-puntual';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <form class="tras-box" role="dialog" aria-modal="true" aria-labelledby="punt-tit" novalidate autocomplete="off">
      <div class="tras-cab"><div class="tras-ico" aria-hidden="true">👤</div>
        <div class="tras-cab-txt"><strong id="punt-tit">CHOFER PUNTUAL</strong><span>${esc(mat)} · no se añade a Conductores</span></div>
        <button type="button" class="tras-x" data-cerrar aria-label="Cerrar">✕</button></div>
      <div class="tras-cuerpo">
        <label><span class="tras-lbl">Nombre y apellidos *</span><input type="text" name="nombre" maxlength="80" value="${esDni ? '' : esc(escrito)}"></label>
        <div><label><span class="tras-lbl">DNI / NIE *</span><input type="text" name="dni" maxlength="20" placeholder="12345678A" value="${esDni ? esc(escrito) : ''}"></label>
          <label class="punt-otro"><input type="checkbox" name="otro"> Es un pasaporte u otro documento</label></div>
        <label><span class="tras-lbl">Sociedad</span><select name="soc" id="punt-soc"></select></label>
        <div class="tras-error" role="alert" hidden></div>
      </div>
      <div class="tras-pie"><button type="button" class="tras-btn" data-cerrar>Cancelar</button><button type="submit" class="tras-btn ok">Continuar</button></div>
    </form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form'), el = form.elements, err = ov.querySelector('.tras-error');
  const cerrar = () => { ov.remove(); document.removeEventListener('keydown', teclas, true); };
  const teclas = e => { if (e.key === 'Escape' && !document.getElementById('_ac-ok')) { e.preventDefault(); e.stopPropagation(); cerrar(); } };
  document.addEventListener('keydown', teclas, true);
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrar; });
  forzarMayusculas(el.nombre); forzarMayusculas(el.dni);
  socRellenarSelect('punt-soc', '');   // js/sociedades.js
  form.addEventListener('input', () => { err.hidden = true; });
  setTimeout(() => (el.nombre.value ? el.dni : el.nombre).focus(), 50);

  form.onsubmit = async e => {
    e.preventDefault();
    const fallo = (txt, campo) => { err.textContent = txt; err.hidden = false; if (campo) campo.focus(); };
    const nombre = el.nombre.value.trim().replace(/\s+/g, ' ').toUpperCase(), dni = el.dni.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const sociedad = el.soc.value || null;
    if (!nombre.includes(' ')) return fallo('Pon el nombre y los apellidos.', el.nombre);
    if (!dni) return fallo('El DNI es obligatorio: pídeselo al chofer.', el.dni);
    if (!el.otro.checked && !dniValido(dni)) return fallo('Ese DNI / NIE no es correcto: revisa los números y la letra.', el.dni);
    if (el.otro.checked && dni.length < 5) return fallo('El número del documento es demasiado corto.', el.dni);
    const btn = form.querySelector('.tras-btn.ok');
    btn.disabled = true; btn.textContent = 'Guardando…';
    const seguir = n => { cerrar(); _procesarSeleccionOperario(mat, n); };
    try {
      if (!await cargarPuntuales()) return fallo('No se pudo comprobar el chofer. Revisa la conexión y vuelve a intentarlo.');
      const limpio = d => String(d || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), n = _puntNorm(nombre);
      const ya = CONDUCTORES.find(c => limpio(c.dni) === dni) || PUNTUALES.find(p => limpio(p.dni) === dni);
      if (ya) {   // la misma persona: se usa la que ya hay
        const igual = _puntNorm(ya.nombre) === n;
        if ((!ya.puntual || !igual) && !await appConfirm(`Ese documento ya es de <strong>${esc(ya.nombre)}</strong>, ${ya.puntual ? 'que vino otro día como puntual' : 'que está en Conductores'}. ¿Es la misma persona?`,
          { titulo: 'Este chofer ya existe', icono: '👤', labelOk: 'Sí, asignarlo', labelCancel: 'No', colorOk: '#1a1a2e' })) return;
        if (ya.puntual && sociedad && sociedad !== ya.sociedad) await sb.from('choferes_puntuales').update({ sociedad }).eq('id', ya.id);
        await cargarPuntuales();
        return seguir(ya.nombre);
      }
      const tocayo = choferDatos(nombre);
      if (tocayo) return fallo(`Ya hay un ${tocayo.puntual ? 'chofer puntual' : 'conductor'} con ese nombre y otro documento (acaba en ${limpio(tocayo.dni).slice(-4) || '—'}). Si es otra persona, añade el segundo apellido.`, el.nombre);
      const { data, error } = await sb.from('choferes_puntuales').insert({ nombre, dni, sociedad, creado_por: usuarioActual.nombre }).select('id');
      if (error || !data || !data.length) return fallo('No se pudo guardar: ' + ((error && error.message) || 'no tienes permiso'));
      await cargarPuntuales();
      if (!choferDatos(nombre)) PUNTUALES.push({ id: data[0].id, nombre, dni, sociedad, creado_por: usuarioActual.nombre, numUsuario: '', puntual: true });
      registrarAccion('CUADRANTE', 'Añadir chofer puntual', [nombre, 'documento acabado en ' + dni.slice(-4), sociedad, mat].filter(Boolean).join(' · '));
      seguir(nombre);
    } catch (x) { fallo('No se pudo guardar: ' + (x.message || 'error de conexión')); }
    finally { btn.disabled = false; btn.textContent = 'Continuar'; }
  };
}

// ── Botón al pie del buscador del cuadrante ──────────────────────────────────
(function () {
  const dd = document.getElementById('operario-dropdown'), b = document.createElement('button');
  b.type = 'button';
  b.id = 'dd-chofer-puntual';
  b.textContent = '+ Chofer puntual (no está en la lista)';
  b.onmousedown = e => e.preventDefault();   // que el campo no pierda el foco antes del clic
  b.onclick = () => {
    const mat = _ddMat, escrito = _buscadorInputActivo ? _buscadorInputActivo.value : '';
    _cerrarDd(true);
    abrirChoferPuntual(mat, escrito);
  };
  dd.appendChild(b);
})();
