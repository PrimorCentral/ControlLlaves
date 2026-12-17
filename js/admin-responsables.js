// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/admin-responsables.js — USUARIOS Y PERMISOS (Panel Admin)
//
// Lista de usuarios (tabla `responsables`) y su ficha: datos, rol, nave, acceso,
// contraseña y permisos. Todo se guarda con funciones de Supabase que comprueban
// quién lo pide (usuarios_listar, usuario_guardar, usuario_clave, usuario_eliminar):
// solo un administrador toca a otro administrador, y siempre queda uno activo.
// El catálogo de permisos está en js/permisos.js.
// ════════════════════════════════════════════════════════════════════════════
let responsablesCache = [];
let _usuFicha = null;          // { original|null, foco } de la ficha abierta

const _usuAdmin = r => String(r.admin || '').trim().toUpperCase() === 'SI';
const _usuSinAcentos = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

async function cargarResponsables() {
  const lista = document.getElementById('admin-lista-responsables');
  if (lista && !responsablesCache.length) lista.innerHTML = '<div class="cond-vacio"><span>Cargando usuarios…</span></div>';
  const json = await fetch(`${API_URL}?accion=cargarResponsables`).then(r => r.json()).catch(e => ({ ok: false, error: e.message }));
  if (!json.ok) {
    if (lista) lista.innerHTML = `<div class="cond-vacio"><strong>No se pudieron cargar los usuarios</strong><span>${esc(json.error || 'Comprueba la conexión')}</span></div>`;
    return;
  }
  responsablesCache = json.responsables || [];
  renderAdminResponsables();
}

function _usuNaves() {
  const n = new Set([...GRUPOS.map(g => g.nombre), 'ILLESCAS', ...responsablesCache.map(r => String(r.rol || '').toUpperCase())]);
  return [...n].filter(Boolean);
}

/** Naves que ve (lista vacía = todas). */
function _usuNavesDe(r) { const n = r && (r.permisos || {}).naves; return Array.isArray(n) ? n.map(x => String(x).toUpperCase()) : []; }

function renderAdminResponsables() {
  const lista = document.getElementById('admin-lista-responsables');
  if (!lista) return;
  // Los de la nave elegida en la cabecera
  const deLaNave = responsablesCache.filter(r => enNaveVisible(r.rol)), naves = _usuNaves().filter(puedeVerNave);
  const v = id => document.getElementById(id).value;
  const selNave = document.getElementById('usu-filtro-nave'), naveAntes = selNave.value;
  selNave.innerHTML = '<option value="">Todas las naves</option>' + naves.map(n => `<option${n === naveAntes ? ' selected' : ''}>${esc(n)}</option>`).join('');
  selNave.style.display = naves.length > 1 ? '' : 'none';
  const filtro = _usuSinAcentos(v('resp-filtro')).trim(), nave = selNave.value, rol = v('usu-filtro-rol'), estado = v('usu-filtro-estado');
  const admins = deLaNave.filter(_usuAdmin).length, inactivos = deLaNave.filter(r => r.activo === false).length;
  document.getElementById('usu-resumen').textContent =
    `${deLaNave.length} usuarios · ${admins} administradores · ${deLaNave.length - admins} responsables${inactivos ? ` · ${inactivos} inactivos` : ''}`;

  const visible = deLaNave.filter(r =>
    (!filtro || _usuSinAcentos(r.nombre + ' ' + r.numUsuario).includes(filtro)) &&
    (!nave || String(r.rol || '').toUpperCase() === nave) &&
    (!rol || (rol === 'admin') === _usuAdmin(r)) &&
    (!estado || (estado === 'activos') === (r.activo !== false)));
  document.getElementById('usu-pie').textContent = visible.length ? `${visible.length} de ${deLaNave.length} usuarios · pulsa una fila para abrir su ficha` : '';
  if (!visible.length) {
    lista.innerHTML = '<div class="cond-vacio"><strong>Sin resultados</strong><span>No hay usuarios que coincidan con el filtro.</span></div>';
    return;
  }
  lista.innerHTML = `<table class="adm-table tall-table usu-table">
    <thead><tr><th>Nombre</th><th>Nº usuario</th><th>Rol</th><th>Nave</th><th>Permisos</th><th>Acceso</th><th>Estado</th><th><span class="adm-sr">Abrir ficha</span></th></tr></thead>
    <tbody>${visible.map(r => {
      const adm = _usuAdmin(r), n = PERMISOS_CLAVES.filter(k => (r.permisos || {})[k] === true).length;
      return `<tr class="cond-fila" data-num="${esc(r.numUsuario)}">
        <td><button type="button" class="cond-nombre">${esc(r.nombre || '—')}</button></td>
        <td class="adm-mat cond-dni">${esc(r.numUsuario)}</td>
        <td><span class="usu-rol${adm ? ' admin' : ''}">${adm ? 'Administrador' : 'Responsable'}</span></td>
        <td>${esc(r.rol || '—')}${adm ? '' : `<span class="usu-ve">${_usuNavesDe(r).length ? 'Ve: ' + esc(_usuNavesDe(r).join(', ')) : 'Ve todas'}</span>`}</td>
        <td>${adm ? 'Acceso a todo' : `${n} de ${PERMISOS_CLAVES.length}`}</td>
        <td>${r.externo ? '🌍 También desde fuera' : 'Solo en el trabajo'}</td>
        <td><span class="adm-pill ${r.activo === false ? 'na' : 'ok'}">${r.activo === false ? 'Inactivo' : 'Activo'}</span></td>
        <td class="cond-chev"><svg class="adm-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></td>
      </tr>`;
    }).join('')}</tbody></table>`;
  lista.querySelectorAll('tr[data-num]').forEach(tr => { tr.onclick = () => abrirFichaUsuario(tr.dataset.num); });
}

// ── Ficha: alta y modificación ───────────────────────────────────────────────
function abrirFichaUsuario(num) {
  const r = num ? responsablesCache.find(x => String(x.numUsuario) === String(num)) : null;
  if (num && !r) return;
  if (r && _usuAdmin(r) && !usuarioEsAdmin()) { mostrarToast('Solo un administrador puede cambiar a otro administrador', 'error'); return; }
  cerrarFichaUsuario();
  _usuFicha = { original: r ? String(r.numUsuario) : null, foco: document.activeElement };
  const soyYo = !!r && String(r.numUsuario) === String(usuarioActual.numUsuario);
  const perm = r ? (r.permisos || {}) : Object.fromEntries(PERMISOS_BASE.map(k => [k, true]));
  const adm = !!r && _usuAdmin(r), nave = String((r && r.rol) || '').toUpperCase();
  const op = (name, val, txt, on, dis) => `<label><input type="radio" name="${name}" value="${esc(val)}"${on ? ' checked' : ''}${dis ? ' disabled' : ''}><span>${esc(txt)}</span></label>`;
  const check = (attrs, tit, txt) => `<label class="usu-check"><input type="checkbox" ${attrs}><span><b>${esc(tit)}</b>${esc(txt)}</span></label>`;

  const ov = document.createElement('div');
  ov.id = 'modal-ficha-usuario';
  ov.className = 'cond-ficha-overlay';
  ov.style.display = 'flex';
  ov.innerHTML = `
    <div class="cond-ficha usu-ficha" role="dialog" aria-modal="true" aria-labelledby="usu-ficha-tit">
      <div class="cond-ficha-head">
        <div class="cond-ficha-ini" aria-hidden="true">${r ? esc(_condIniciales(r.nombre)) : '+'}</div>
        <div class="cond-ficha-tit">
          <div class="cond-ficha-sup">Usuario · ${r ? (r.activo === false ? 'Inactivo' : 'Activo') : 'Nuevo'}</div>
          <h2 id="usu-ficha-tit">${r ? esc(r.nombre) : 'Añadir usuario'}</h2>
        </div>
        <button type="button" class="cond-ficha-x" data-cerrar aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <form novalidate autocomplete="off">
        <div class="usu-cuerpo">
          <div class="usu-izq">
            <label class="cond-campo"><span>Nombre completo *</span><input type="text" name="nombre" value="${esc(r ? r.nombre : '')}" autocomplete="off"></label>
            <label class="cond-campo"><span>Nº usuario *</span><input type="text" name="num" value="${esc(r ? r.numUsuario : '')}" maxlength="10" autocomplete="off" data-lpignore="true"></label>
            ${r ? '' : '<label class="cond-campo"><span>Contraseña *</span><input type="text" class="inp-clave" name="clave" placeholder="Mínimo 4 caracteres" autocomplete="off" data-lpignore="true" data-1p-ignore="true"></label>'}
            <div><span class="cond-ficha-lbl">Rol</span><div class="usu-ops">${op('rol', 'admin', 'Administrador', adm, !usuarioEsAdmin())}${op('rol', 'resp', 'Responsable', !adm)}</div></div>
            <div><span class="cond-ficha-lbl">Nave *</span><div class="usu-ops">${_usuNaves().map(n => op('nave', n, n, n === nave)).join('')}</div></div>
            <div data-naves><span class="cond-ficha-lbl">Naves que ve</span><div class="usu-ops">
              <label class="ancho"><input type="checkbox" name="veTodas"${_usuNavesDe(r).length ? '' : ' checked'}><span>Todas</span></label>
              ${_usuNaves().map(n => `<label><input type="checkbox" data-ve="${esc(n)}"${_usuNavesDe(r).includes(n) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></div>
            ${check(`name="activo"${!r || r.activo !== false ? ' checked' : ''}${soyYo ? ' disabled' : ''}`, 'Activo', 'Puede entrar en la app')}
            ${check(`name="externo"${r && r.externo ? ' checked' : ''}`, 'Usuario externo', 'Puede entrar también desde fuera del trabajo')}
            ${r ? '<button type="button" class="adm-btn" data-clave>Cambiar contraseña</button>' : ''}
          </div>
          <div class="usu-der">
            <div data-admin><div class="usu-nota">Un administrador tiene acceso a todo: aquí no hay nada que marcar.</div></div>
            <div data-resp>
              <div class="usu-perm-cab"><div><b>Permisos</b><span>Lo que no esté marcado no lo verá ni podrá usarlo.</span></div>
                <label><span class="adm-sr">Copiar los permisos de otro usuario</span><select class="cond-select" data-copiar><option value="">Copiar de otro usuario…</option>${
                  responsablesCache.filter(x => !_usuAdmin(x) && x !== r).map(x => `<option value="${esc(x.numUsuario)}">${esc(x.nombre)}</option>`).join('')}</select></label></div>
              <div class="usu-grupos">${CATALOGO_PERMISOS.map(g => `<section class="usu-grupo"><h3>${esc(g.grupo)}<button type="button" data-todo></button></h3>
                ${g.items.map(([k, tit, txt]) => check(`data-perm="${k}"${perm[k] === true ? ' checked' : ''}${!tienePermiso(k) && perm[k] !== true ? ' disabled' : ''}`, tit, txt)).join('')}</section>`).join('')}</div>
            </div>
          </div>
        </div>
        <div class="tall-error" role="alert" hidden></div>
        <div class="cond-ficha-pie">
          ${r && !soyYo ? '<button type="button" class="adm-btn cond-btn-eliminar" data-eliminar>Eliminar usuario</button>' : ''}
          <span style="flex:1"></span>
          <button type="button" class="adm-btn" data-cerrar>Cancelar</button>
          <button type="submit" class="adm-btn adm-btn-primary">${r ? 'Guardar cambios' : 'Añadir usuario'}</button>
        </div>
      </form>
    </div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const form = ov.querySelector('form');
  forzarMayusculas(form.elements.nombre);
  const marcas = sec => [...sec.querySelectorAll('[data-perm]:not(:disabled)')];
  const refrescar = () => {
    const esAdm = form.elements.rol.value === 'admin';
    ov.querySelector('[data-admin]').hidden = !esAdm;
    ov.querySelector('[data-resp]').hidden = esAdm;
    ov.querySelector('[data-naves]').hidden = esAdm;
    ov.querySelectorAll('.usu-grupo').forEach(s => { s.querySelector('[data-todo]').textContent = marcas(s).every(c => c.checked) ? 'Quitar todo' : 'Marcar todo'; });
    form.querySelector('.tall-error').hidden = true;
  };
  ov.querySelectorAll('[data-todo]').forEach(b => {
    b.onclick = () => { const c = marcas(b.closest('section')), poner = !c.every(x => x.checked); c.forEach(x => { x.checked = poner; }); refrescar(); };
  });
  ov.querySelector('[data-copiar]').onchange = e => {
    const de = responsablesCache.find(x => String(x.numUsuario) === e.target.value);
    e.target.value = '';
    if (!de) return;
    marcas(form).forEach(c => { c.checked = (de.permisos || {})[c.dataset.perm] === true; });
    refrescar();
    mostrarToast(`Copiados los permisos de ${de.nombre}. Falta guardar.`, 'info');
  };
  // Naves: o «Todas» o las que se marquen; sin ninguna, vuelve a «Todas»
  const ve = [...form.querySelectorAll('[data-ve]')], todas = form.elements.veTodas;
  todas.onchange = () => { ve.forEach(c => { c.checked = false; }); todas.checked = true; };
  ve.forEach(c => { c.onchange = () => { todas.checked = !ve.some(x => x.checked); }; });
  form.addEventListener('change', refrescar);
  form.addEventListener('input', () => { form.querySelector('.tall-error').hidden = true; });
  refrescar();
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrarFichaUsuario; });
  const bClave = ov.querySelector('[data-clave]'), bElim = ov.querySelector('[data-eliminar]');
  if (bClave) bClave.onclick = () => _usuCambiarClave(r);
  if (bElim) bElim.onclick = () => _usuEliminar(r);
  form.onsubmit = ev => { ev.preventDefault(); _usuGuardar(form); };
  document.addEventListener('keydown', _usuTeclas, true);
  setTimeout(() => (r ? ov.querySelector('.cond-ficha-x') : form.elements.nombre).focus(), 50);
}

function cerrarFichaUsuario() {
  const ov = document.getElementById('modal-ficha-usuario');
  if (!ov) return;
  ov.remove();
  document.removeEventListener('keydown', _usuTeclas, true);
  const foco = _usuFicha && _usuFicha.foco;
  _usuFicha = null;
  if (foco && document.contains(foco)) foco.focus();
}
function _usuTeclas(e) {
  if (e.key !== 'Escape' || document.getElementById('_ac-ok') || document.getElementById('modal-usu-clave')) return;
  e.preventDefault(); e.stopPropagation(); cerrarFichaUsuario();
}

const _usuApi = cuerpo => fetch(API_URL, { method: 'POST', body: JSON.stringify(cuerpo) }).then(r => r.json()).catch(e => ({ ok: false, error: e.message }));

async function _usuGuardar(form) {
  const errEl = form.querySelector('.tall-error');
  const fallo = txt => { errEl.textContent = txt; errEl.hidden = false; };
  const el = form.elements, original = _usuFicha.original;
  const u = {
    numUsuario: el.num.value.trim(), nombre: el.nombre.value.trim().replace(/\s+/g, ' ').toUpperCase(), rol: el.nave.value,
    admin: el.rol.value === 'admin', activo: el.activo.checked, externo: el.externo.checked,
    permisos: Object.fromEntries([...form.querySelectorAll('[data-perm]:checked')].map(c => [c.dataset.perm, true]))
  };
  const naves = [...form.querySelectorAll('[data-ve]:checked')].map(c => c.dataset.ve);
  if (naves.length && !u.admin) u.permisos.naves = naves;
  if (!u.nombre) { el.nombre.focus(); return fallo('El nombre es obligatorio.'); }
  if (!u.numUsuario) { el.num.focus(); return fallo('El Nº de usuario es obligatorio.'); }
  if (!u.rol) return fallo('Elige la nave.');
  if (!original) {
    const clave = el.clave.value.trim();
    if (clave.length < 4) { el.clave.focus(); return fallo('La contraseña tiene que tener al menos 4 caracteres.'); }
    u.hashClave = await hashStr(clave);
  }
  const btn = form.querySelector('[type=submit]'), txt = btn.textContent;
  btn.disabled = true; btn.textContent = 'Guardando…';
  const json = await _usuApi({ accion: 'guardarUsuario', original, usuario: u });
  btn.disabled = false; btn.textContent = txt;
  if (!json.ok) return fallo(json.error || 'No se pudo guardar.');
  const antes = original && responsablesCache.find(x => String(x.numUsuario) === original);
  registrarAccion('ADMIN', original ? 'Editar usuario' : 'Añadir usuario', `${u.nombre} · Nº${u.numUsuario} · ${_usuResumenCambios(antes, u)}`);
  mostrarToast(original ? `✓ ${u.nombre}: cambios guardados` : `✓ ${u.nombre} añadido`, 'success');
  // Si me he cambiado a mí mismo, se nota al momento; a los demás les llega en menos de un minuto
  if (original === String(usuarioActual.numUsuario)) {
    Object.assign(usuarioActual, { numUsuario: u.numUsuario, num: u.numUsuario, nombre: u.nombre, rol: u.rol, admin: u.admin ? 'SI' : 'NO', permisos: u.permisos });
    aplicarPermisosUI();
  }
  cerrarFichaUsuario();
  cargarResponsables();
}

/** Qué ha cambiado, para el log de acciones. */
function _usuResumenCambios(antes, u) {
  const rol = u.admin ? 'administrador' : 'responsable';
  if (!antes) return `${rol} · ${u.rol}`;
  const tit = k => (CATALOGO_PERMISOS.flatMap(g => g.items).find(i => i[0] === k) || [k, k])[1];
  const tenia = k => (antes.permisos || {})[k] === true, tiene = k => u.permisos[k] === true;
  const c = [];
  if (_usuAdmin(antes) !== u.admin) c.push('ahora es ' + rol);
  if ((antes.activo !== false) !== u.activo) c.push(u.activo ? 'activado' : 'desactivado');
  if (!!antes.externo !== u.externo) c.push(u.externo ? 'puede entrar desde fuera' : 'ya no entra desde fuera');
  if (String(antes.rol || '') !== u.rol) c.push('nave ' + u.rol);
  const ve = p => _usuNavesDe({ permisos: p }).join(', ') || 'todas las naves';
  if (ve(antes.permisos) !== ve(u.permisos)) c.push('ve ' + ve(u.permisos));
  const mas = PERMISOS_CLAVES.filter(k => tiene(k) && !tenia(k)).map(tit), menos = PERMISOS_CLAVES.filter(k => !tiene(k) && tenia(k)).map(tit);
  if (mas.length) c.push('da: ' + mas.join(', '));
  if (menos.length) c.push('quita: ' + menos.join(', '));
  return c.join(' · ') || 'datos';
}

function _usuCambiarClave(r) {
  const ov = document.createElement('div');
  ov.id = 'modal-usu-clave';
  ov.className = 'cond-ficha-overlay';
  ov.style.cssText = 'display:flex;z-index:4100;align-items:center;';
  ov.innerHTML = `<div class="cond-ficha" style="max-width:420px" role="dialog" aria-modal="true" aria-labelledby="usu-clave-tit">
      <div class="cond-ficha-head"><div class="cond-ficha-tit"><div class="cond-ficha-sup">Cambiar contraseña</div><h2 id="usu-clave-tit" style="font-size:18px">${esc(r.nombre)}</h2></div></div>
      <form novalidate autocomplete="off"><div class="cond-ficha-body">
        <label class="cond-campo"><span>Contraseña nueva</span><input type="text" class="inp-clave" name="clave" placeholder="Mínimo 4 caracteres" autocomplete="off" data-lpignore="true" data-1p-ignore="true"></label>
        <div class="tall-error" role="alert" hidden style="margin:0"></div></div>
        <div class="cond-ficha-pie"><span style="flex:1"></span><button type="button" class="adm-btn" data-no>Cancelar</button><button type="submit" class="adm-btn adm-btn-primary">Guardar</button></div></form></div>`;
  document.querySelector('#modal-admin .admin-main').appendChild(ov);
  const form = ov.querySelector('form'), err = ov.querySelector('.tall-error');
  ov.querySelector('[data-no]').onclick = () => ov.remove();
  form.onsubmit = async ev => {
    ev.preventDefault();
    const clave = form.elements.clave.value.trim();
    if (clave.length < 4) { err.textContent = 'Tiene que tener al menos 4 caracteres.'; err.hidden = false; return; }
    const b = form.querySelector('[type=submit]');
    b.disabled = true;
    const hash = await hashStr(clave), json = await _usuApi({ accion: 'claveUsuario', numUsuario: r.numUsuario, hash });
    b.disabled = false;
    if (!json.ok) { err.textContent = json.error || 'No se pudo cambiar.'; err.hidden = false; return; }
    if (String(r.numUsuario) === String(usuarioActual.numUsuario)) usuarioActual.hash = hash;
    registrarAccion('ADMIN', 'Cambiar contraseña de usuario', `${r.nombre} · Nº${r.numUsuario}`);
    mostrarToast(`✓ Contraseña de ${r.nombre} cambiada`, 'success');
    ov.remove();
  };
  setTimeout(() => form.elements.clave.focus(), 50);
}

async function _usuEliminar(r) {
  const ok = await appConfirm(`Se eliminará a <strong>${esc(r.nombre)}</strong> y no podrá volver a entrar. Si es algo temporal, mejor quítale la marca de «Activo».`,
    { titulo: '¿Eliminar usuario?', icono: '🗑️', labelOk: 'Sí, eliminar', peligro: true });
  if (!ok) return;
  const json = await _usuApi({ accion: 'eliminarResponsable', numUsuario: r.numUsuario });
  if (!json.ok) { mostrarToast(json.error || 'No se pudo eliminar', 'error'); return; }
  registrarAccion('ADMIN', 'Eliminar usuario', `${r.nombre} · Nº${r.numUsuario}`);
  mostrarToast('Usuario eliminado', 'info');
  cerrarFichaUsuario();
  cargarResponsables();
}
