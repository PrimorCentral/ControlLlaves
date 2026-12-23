// ════════════════════════════════════════════════════════════════════════════
// ADMIN LOGIN
// ════════════════════════════════════════════════════════════════════════════
// ¿El usuario que ha iniciado sesión tiene permiso de administrador?
function usuarioEsAdmin() {
  return !!usuarioActual && String(usuarioActual.admin || '').trim().toUpperCase() === 'SI';
}

function abrirLoginAdmin() {
  // El botón del panel solo se muestra a los usuarios con permiso de admin,
  // así que entran directamente, sin pedir contraseña.
  if (puedeAbrirPanel()) { abrirAdmin(); return; }
  if (usuarioActual) avisoSinPermiso();
}

async function verificarPasswordAdmin() {
  const val = document.getElementById('inp-admin-password').value;
  if (!val) return;

  // Mostrar estado de carga
  const btnEntrar   = document.getElementById('btn-admin-entrar');
  const btnCancelar = document.getElementById('btn-admin-cancelar');
  const loadingEl   = document.getElementById('admin-login-loading');
  const loadingMsg  = document.getElementById('admin-login-loading-msg');
  const inp         = document.getElementById('inp-admin-password');
  const subtitle    = document.getElementById('admin-login-subtitle');

  btnEntrar.disabled   = true;
  btnEntrar.textContent = '⏳ Verificando…';
  inp.disabled         = true;
  if (loadingEl) { loadingEl.style.display = 'flex'; }
  if (loadingMsg) loadingMsg.textContent = 'Consultando autorización…';
  document.getElementById('admin-error-msg').style.display = 'none';

  const hash = await hashStr(val);

  // La comprueba el servidor: la contraseña no llega nunca al navegador
  const json = await claveApp('admin', 'verificar', hash);

  // Restaurar UI
  btnEntrar.disabled    = false;
  btnEntrar.textContent = 'Entrar';
  inp.disabled          = false;
  if (loadingEl) loadingEl.style.display = 'none';

  if (json.ok && json.valor) {
    document.getElementById('modal-login-admin').classList.remove('open');
    if (_pendingAdminCallback) {
      const cb = _pendingAdminCallback;
      _pendingAdminCallback = null;
      await cb();
    }
  } else {
    inp.classList.add('error');
    document.getElementById('admin-error-msg').style.display = 'block';
    inp.value = '';
    setTimeout(() => { inp.classList.remove('error'); inp.focus(); }, 400);
  }
}

function abrirAdmin() {
  renderAdminVehiculos();
  poblarSelectsMatricula();
  cambiarTab(null); // el panel se abre en blanco: el usuario elige la pestaña que quiere ver
  document.getElementById('modal-admin').classList.add('open');
}

function cerrarAdmin() {
  document.getElementById('modal-admin').classList.remove('open');
}

// ════════════════════════════════════════════════════════════════════════════
// PRESENCIA — USUARIOS ACTIVOS
// ════════════════════════════════════════════════════════════════════════════
let _heartbeatInterval = null;

/** Envía un heartbeat en Supabase para registrar que este usuario sigue activo */
async function enviarHeartbeat(aunqueOculta) {
  if (!API_URL || !usuarioActual) return;
  if (document.hidden && !aunqueOculta) return;
  try {
    const _appVersion = document.querySelector('meta[name="app-version"]')?.getAttribute('content') || '—';
    const params = new URLSearchParams({
      accion:      'registrarPresencia',
      numUsuario:  usuarioActual.numUsuario || '',
      nombre:      usuarioActual.nombre     || '',
      rol:         usuarioActual.rol        || 'Responsable',
      version:     _appVersion,
    });
    const j = await fetch(`${API_URL}?${params}`, { redirect: 'follow' }).then(r => r.json());
    if (!usuarioActual) return;
    if (j.sesionPerdida) {
      // La han cerrado desde Usuarios (inactivo, contraseña cambiada, eliminado) o ha caducado
      _cerrarSesionInterno();
      ocultarErrorCarga();
      const errEl = document.getElementById('mlr-error');
      errEl.textContent = 'Tu sesión se ha cerrado (12 horas sin usar la app, o la han cerrado desde Usuarios). Vuelve a entrar.';
      errEl.style.display = 'block';
    } else if (j.sesion && JSON.stringify([j.sesion.admin, j.sesion.permisos]) !== JSON.stringify([usuarioActual.admin, usuarioActual.permisos])) {
      // Le han cambiado los permisos: se aplican sin tener que volver a entrar
      Object.assign(usuarioActual, j.sesion);
      aplicarPermisosUI();
      renderTabla();
      actualizarBotonIncidenciasPendientes();
    }
  } catch(e) {
    // silencioso — no interrumpir la app si falla
  }
}

/**
 * Si una carga llega vacía, puede ser que la sesión haya caducado (12 horas sin latido,
 * p. ej. el equipo toda la noche con la app minimizada): el servidor ya no enseña nada.
 * Lo comprueba y, si es así, lleva a la pantalla de entrada en vez de enseñar un error.
 */
async function sesionPerdida() {
  if (!usuarioActual || typeof _flotaLlave === 'undefined' || !_flotaLlave) return false;
  await enviarHeartbeat(true);
  return !usuarioActual;
}

/** Marca al usuario como desconectado en Supabase */
async function enviarDesconexion() {
  if (!API_URL || !usuarioActual) return;
  try {
    const params = new URLSearchParams({
      accion:     'registrarDesconexion',
      numUsuario: usuarioActual.numUsuario || '',
    });
    await fetch(`${API_URL}?${params}`, { redirect: 'follow' });
  } catch(e) { /* silencioso */ }
}

/** Inicia el heartbeat cada 30 segundos tras el login */
function iniciarHeartbeat() {
  detenerHeartbeat();
  enviarHeartbeat(); // inmediato al login
  _heartbeatInterval = setInterval(enviarHeartbeat, 60_000);
}

function detenerHeartbeat() {
  if (_heartbeatInterval) { clearInterval(_heartbeatInterval); _heartbeatInterval = null; }
}

// ── Admin → Usuarios conectados (lista: js/listas.js) ────────────────────────
let _activosTodos = [], _activosVisibles = [];
async function cargarUsuariosActivos() {
  listaAviso('activos', 'Buscando…');
  try {
    const data = await fetch(`${API_URL}?accion=cargarPresencia&_t=${Date.now()}`, { redirect: 'follow' }).then(r => r.json());
    if (!data.ok) throw new Error(data.error || 'sin respuesta del servidor');
    _activosTodos = data.usuarios || [];
    renderUsuariosActivos();
  } catch (e) { listaAviso('activos', 'No se pudo cargar: ' + e.message); }
}
function renderUsuariosActivos() {
  const txt = document.getElementById('act-filtro-txt').value, vieja = document.getElementById('act-filtro-version').value;
  _activosVisibles = _activosTodos.filter(u => enNaveVisible(u.rol) && lstContiene(txt, [u.nombre, u.numUsuario]) && (!vieja || (vieja === 'vieja') === _activoAtrasado(u)));
  listaPintar('activos');
}
const _activoAtrasado = u => String(u.version || '') !== (document.querySelector('meta[name="app-version"]')?.getAttribute('content') || '');
async function _activoFicha(u) {
  if (!responsablesCache.length) await cargarResponsables();
  abrirFichaUsuario(u.numUsuario);
}
listaDefinir('activos', {
  cols: [
    { t: 'Nombre', v: u => u.nombre, link: u => () => _activoFicha(u) }, { t: 'Nº usuario', v: u => u.numUsuario }, { t: 'Nave por defecto', v: u => u.rol },
    { t: 'Conectado', v: u => u.segundos < 60 ? 'Ahora' : 'Hace ' + u.hace, h: u => u.segundos < 60 ? lstPunto('ok', 'Ahora') : lstPunto('aviso', 'Hace ' + u.hace) },
    { t: 'Última señal', v: u => u.ultimaVez },
    { t: 'Versión', v: u => (u.version || 'Sin dato') + (_activoAtrasado(u) ? ' · Distinta de la tuya' : ''), h: u => `<span class="${_activoAtrasado(u) ? 'lst-falta' : ''}">${esc(u.version || 'Sin dato')}${_activoAtrasado(u) ? ' · Distinta de la tuya' : ''}</span>` }
  ],
  datos: () => _activosVisibles,
  buscar: () => cargarUsuariosActivos(),
  vacio: 'No hay nadie conectado con estos filtros.',
  menu: u => [{ txt: 'Abrir la ficha y los permisos', hacer: () => _activoFicha(u) }]
});

function cambiarTab(tab) {
  if (tab !== 'config' && typeof _rutasSinGuardar !== 'undefined' && _rutasSinGuardar) {
    _rutasPuedeSalirSinGuardar().then(puede => { if (puede) cambiarTab(tab); });
    return;
  }
  const homeWatermark = document.getElementById('admin-home-watermark');
  if (homeWatermark) homeWatermark.style.display = tab ? 'none' : 'flex';
  ['vehiculos','conductores','asignaciones','sociedades','talleres','historial','log','reasignaciones','incidencias','repostajes','responsables','config','activos','tarjetas','anrepostajes','anincidencias','anfactura','anacciones'].forEach(t => {
    document.getElementById('tab-btn-'+t).classList.toggle('active', t===tab);
    document.getElementById('tab-panel-'+t).classList.toggle('active', t===tab);
  });
  if (tab === 'historial') {
    if (!document.getElementById('hist-fecha-desde').value) {
      document.getElementById('hist-fecha-desde').value = fechaActual;
      document.getElementById('hist-fecha-hasta').value = fechaActual;
    }
  }
  if (tab === 'log') {
    if (!document.getElementById('log-fecha-desde').value) {
      document.getElementById('log-fecha-desde').value = fechaActual;
      document.getElementById('log-fecha-hasta').value = fechaActual;
    }
  }
  if (tab === 'reasignaciones') {
    if (!document.getElementById('reasig-fecha-desde').value) {
      document.getElementById('reasig-fecha-desde').value = fechaActual;
      document.getElementById('reasig-fecha-hasta').value = fechaActual;
    }
  }
  if (tab === 'incidencias') {
    if (!document.getElementById('incid-fecha-desde').value) {
      document.getElementById('incid-fecha-desde').value = fechaActual;
      document.getElementById('incid-fecha-hasta').value = fechaActual;
    }
  }
  if (tab === 'repostajes') {
    if (!document.getElementById('repo-tab-fecha-desde').value) {
      document.getElementById('repo-tab-fecha-desde').value = fechaActual;
      document.getElementById('repo-tab-fecha-hasta').value = fechaActual;
    }
  }
  if (tab === 'anrepostajes') analisisRepostajesAbrir();
  if (tab === 'anincidencias') analisisIncidenciasAbrir();
  if (tab === 'anfactura') analisisFacturaAbrir();
  if (tab === 'anacciones') analisisAccionesAbrir();
  if (LISTAS[tab]) listaAlAbrir(tab);   // ninguna busca hasta pulsar «Buscar» (js/listas.js)
  if (tab === 'config') cargarEstadoPassAdmin();
}


async function cambiarPasswordAdmin() {
  const nueva   = document.getElementById('admin-pass-nueva').value;
  const confirm = document.getElementById('admin-pass-confirm').value;
  if (!nueva)            { mostrarToast('Introduce la nueva contraseña', 'error'); return; }
  if (nueva !== confirm) { mostrarToast('Las contraseñas no coinciden', 'error'); return; }
  if (nueva.length < 4)  { mostrarToast('Mínimo 4 caracteres', 'error'); return; }

  const hash = await hashStr(nueva);
  const btn = document.getElementById('btn-cambiar-pass');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }

  const guardadoEnSheets = (await claveApp('admin', 'guardar', hash)).ok;

  document.getElementById('admin-pass-nueva').value = '';
  document.getElementById('admin-pass-confirm').value = '';
  if (btn) { btn.disabled = false; btn.textContent = '🚛 Cambiar y guardar'; }

  if (guardadoEnSheets) {
    mostrarToast('✓ Contraseña guardada', 'success');
    actualizarEstadoPassSync(true);
    registrarAccion('ADMIN', 'Cambiar contraseña de administrador', 'Contraseña actualizada');
  } else {
    mostrarToast('No se pudo guardar la contraseña', 'error');
    cargarEstadoPassAdmin();
  }
}

async function cargarEstadoPassAdmin() {
  const icon = document.getElementById('admin-pass-sync-icon');
  const text = document.getElementById('admin-pass-sync-text');
  if (!icon || !text) return;
  if (!API_URL) {
    actualizarEstadoPassSync(false, 'Sin conexión con el servidor');
    return;
  }
  const json = await claveApp('admin', 'existe');
  if (!json.ok) actualizarEstadoPassSync(false, 'No se pudo comprobar: ' + json.error);
  else actualizarEstadoPassSync(json.valor, json.valor ? 'Contraseña de administrador activa ✓' : 'Sin contraseña: nadie puede autorizar cambios. Pon una.');
}

function actualizarEstadoPassSync(ok, msg) {
  const icon = document.getElementById('admin-pass-sync-icon');
  const text = document.getElementById('admin-pass-sync-text');
  if (!icon || !text) return;
  if (ok) {
    icon.textContent = '✅';
    text.textContent = msg || 'Contraseña sincronizada en Google Sheets';
    text.style.color = '#2ecc71';
  } else {
    icon.textContent = '⚠️';
    text.textContent = msg || 'Contraseña no sincronizada';
    text.style.color = '#e84545';
  }
}

// ════════════════════════════════════════════════════════════════════════════
// DEVOLUCIONES PENDIENTES DEL TURNO ANTERIOR
// ════════════════════════════════════════════════════════════════════════════

// Llama a Sheets para buscar filas donde este responsable entregó llaves
// (resp_entrega = su nombre) en fechas anteriores a hoy, con operario relleno
// pero hora_devolucion vacía.
// Clave de localStorage donde guardamos los pendientes sin resolver
function _devolStorageKey() {
  return 'devol_pendientes_' + (usuarioActual.numUsuario || usuarioActual.nombre);
}

async function comprobarDevolPendientes() {
  if (!API_URL || !usuarioActual) return;

  const hoy = new Date().toISOString().slice(0, 10);

  try {
    // SIEMPRE consultar el servidor primero — es la fuente de verdad.
    // El localStorage solo se usa si no hay conexión.
    const url = `${API_URL}?accion=devolPendientes&responsable=${encodeURIComponent(usuarioActual.nombre)}&hoy=${encodeURIComponent(hoy)}`;
    const resp = await fetch(url, { redirect: 'follow' });
    const json = await resp.json();

    if (!json.ok || !json.pendientes || json.pendientes.length === 0) {
      // El servidor dice que no hay pendientes (o ya fueron resueltos desde fuera)
      // → limpiar caché local por si quedó algo antiguo
      localStorage.removeItem(_devolStorageKey());
      return;
    }

    // Hay pendientes reales según el servidor → guardar en caché y mostrar modal
    localStorage.setItem(_devolStorageKey(), JSON.stringify(json.pendientes));
    abrirModalDevolPendientes(json.pendientes);

  } catch(e) {
    // Sin conexión — usar caché local si existe para no perder el aviso
    const cached = localStorage.getItem(_devolStorageKey());
    if (cached) {
      try {
        const pendientesCached = JSON.parse(cached);
        if (pendientesCached && pendientesCached.length > 0) {
          abrirModalDevolPendientes(pendientesCached);
        }
      } catch(e2) { localStorage.removeItem(_devolStorageKey()); }
    }
  }
}

let _devolPendientesList = [];

function abrirModalDevolPendientes(pendientes) {
  _devolPendientesList = pendientes;
  const modal = document.getElementById('modal-devol-pendientes');
  const lista = document.getElementById('dp-lista');
  const sub   = document.getElementById('dp-head-sub');

  // Agrupar por turno+fecha para el subtítulo
  const resumen = [...new Set(pendientes.map(p => {
    const f = (p.fecha || '').split('-').reverse().join('/');
    const t = p.turno === 'MANANA' ? 'Mañana' : 'Tarde';
    return `${t} ${f}`;
  }))].join(', ');
  sub.textContent = resumen || 'Turno anterior';

  lista.innerHTML = pendientes.map((p, i) => {
    const f = (p.fecha || '').split('-').reverse().join('/');
    const turnoLabel = p.turno === 'MANANA' ? 'Mañana' : 'Tarde';
    return `
    <div class="dp-item">
      <div class="dp-item-mat">${p.matricula || '—'}</div>
      <div class="dp-item-info">
        <div class="dp-item-op">${p.operario || '—'}</div>
        <div class="dp-item-meta">${turnoLabel} · ${f} · Entregada a las ${p.hora_entrega || '—'}</div>
      </div>
      <div class="dp-item-hora">
        <input
          class="dp-hora-input"
          type="time"
          id="dp-hora-${i}"
          placeholder="HH:MM"
          oninput="onDpHoraInput(this)"
          title="Hora de devolución de ${p.matricula}">
      </div>
    </div>`;
  }).join('');

  modal.classList.add('visible');
}

function onDpHoraInput(el) {
  el.classList.toggle('filled', el.value !== '');
}

function cerrarModalDevolPendientes(guardado) {
  document.getElementById('modal-devol-pendientes').classList.remove('visible');
  if (guardado) {
    // Limpiar caché local y ocultar banner
    if (usuarioActual) localStorage.removeItem(_devolStorageKey());
    const banner = document.getElementById('banner-devol-pendientes');
    if (banner) banner.classList.remove('visible');
  }
  // Si no se guardó, el modal simplemente se oculta visualmente pero los datos
  // siguen en localStorage: la próxima vez que entre a la app volverá a aparecer.
}

function reabrirModalDevolPendientes() {
  if (_devolPendientesList && _devolPendientesList.length > 0) {
    document.getElementById('modal-devol-pendientes').classList.add('visible');
  }
}

async function guardarDevolPendientes() {
  const btn = document.getElementById('dp-btn-guardar');
  const pendientes = _devolPendientesList;

  // Recoger horas introducidas
  const items = pendientes.map((p, i) => {
    const inputEl = document.getElementById('dp-hora-' + i);
    return { ...p, hora_devolucion: inputEl ? inputEl.value : '' };
  });

  const sinHora = items.filter(it => !it.hora_devolucion);
  if (sinHora.length > 0) {
    mostrarToast(`Introduce la hora de devolución de ${sinHora.length} vehículo(s)`, 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = '⏳ Guardando…';

  let errores = 0;
  for (const item of items) {
    try {
      const fila = {
        fecha:           item.fecha,
        turno:           item.turno,
        matricula:       item.matricula,
        tipo:            item.tipo || '',
        operario:        item.operario        || '',
        resp_entrega:    item.resp_entrega     || '',
        resp_recibe:     usuarioActual ? usuarioActual.nombre : (item.resp_recibe || ''),
        hora_entrega:    item.hora_entrega     || '',
        hora_devolucion: item.hora_devolucion,
        num_tarjeta:     item.num_tarjeta      || '',
        itv:             item.itv              || '',
        incidencias:     item.incidencias      || '',
      };
      const resp = await fetch(API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, redirect: 'follow',
        body: JSON.stringify({ accion: 'guardarFila', fila }),
      });
      const json = await resp.json();
      if (!json.ok) errores++;
    } catch(e) {
      errores++;
    }
  }

  btn.disabled = false;
  btn.textContent = '💾 Guardar devoluciones';

  if (errores === 0) {
    mostrarToast(`✓ ${items.length} devolución(es) registradas correctamente`, 'success');
    cerrarModalDevolPendientes(true);
  } else {
    mostrarToast(`⚠️ ${errores} devolución(es) no se pudieron guardar`, 'error');
  }
}


