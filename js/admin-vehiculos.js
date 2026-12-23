// ════════════════════════════════════════════════════════════════════════════
// GESTIÓN VEHÍCULOS
// ════════════════════════════════════════════════════════════════════════════
// Vecino visible (no dado de baja) en esa dirección, o -1 si no hay
function _vecinoActivo(arr, vi, direccion) {
  let i = vi + direccion;
  while (i >= 0 && i < arr.length && arr[i].archivado) i += direccion;
  return (i >= 0 && i < arr.length) ? i : -1;
}

function moverVehiculoOrden(gi, vi, direccion) {
  const arr = GRUPOS[gi].vehiculos;
  const nvi = _vecinoActivo(arr, vi, direccion);
  if (nvi < 0) return;
  // Intercambiamos el valor de 'orden' entre los dos vehículos afectados
  const ordenA = arr[vi].orden, ordenB = arr[nvi].orden;
  arr[vi].orden  = ordenB;
  arr[nvi].orden = ordenA;
  // Y su posición en el array, para que se refleje al instante
  [arr[vi], arr[nvi]] = [arr[nvi], arr[vi]];
  renderAdminVehiculos();
  sincronizarVehiculosConSheets();
}

// ── Iconos del panel ─────────────────────────────────────────────────────────
const _ADM_ICO = {
  edit:   'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  clock:  'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  file:   'M6 3h8l4 4v14H6zM14 3v4h4',
  up:     'M12 19V5M6 11l6-6 6 6',
  down:   'M12 5v14M6 13l6 6 6-6',
  lock:   'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  ban:    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
  check:  'M5 12l5 5 9-10',
  archive:'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
  restore:'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  alert:  'M12 3l9 16H3zM12 10v4M12 17h.01',
  ok:     'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  dots:   'M5 12h.01M12 12h.01M19 12h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  chev:   'm9 6 6 6-6 6'
};
function _admIco(n) { return `<svg class="adm-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${_ADM_ICO[n]}"/></svg>`; }

function _admItvInfo(v, hoy) {
  if (!v.itv_fin) return { cls: 'na', txt: 'Sin fecha', dias: Infinity };
  const dias = Math.ceil((new Date(v.itv_fin + 'T00:00:00') - hoy) / 86400000);
  if (dias <= 0)  return { cls: 'bad',  txt: 'Caducada · ' + fmtFechaITV(v.itv_fin), dias };
  if (dias <= 30) return { cls: 'warn', txt: `Vence en ${dias} d · ${fmtFechaITV(v.itv_fin)}`, dias };
  if (dias <= 60) return { cls: 'warn', txt: `Vence en ${dias} d · ${fmtFechaITV(v.itv_fin)}`, dias };
  return { cls: 'ok', txt: fmtFechaITV(v.itv_fin), dias };
}

// ── Lista (js/listas.js) ─────────────────────────────────────────────────────
const _vehPropia = v => (v.nota || '').trim().toUpperCase() === 'PROPIEDAD';
const _vehProveedor = v => { const n = (v.nota || '').trim(); return _vehPropia(v) || n.toUpperCase() === 'OTRO ALQUILER' ? '' : n; };
const _vehEstado = v => v.archivado ? 'De baja' : v.bloqueado ? 'Bloqueado' : v.restringido ? 'Restringido' : 'Libre';
function _admHoy() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }
/** caducada | pronto (60 días o menos) | sin (fecha) | ok */
function _vehItv(v, hoy) { const i = _admItvInfo(v, hoy); return i.cls === 'bad' ? 'mal' : i.cls === 'warn' ? 'pronto' : i.cls === 'na' ? 'sin' : 'ok'; }

let _vehVisibles = [];   // [{ v, gi, vi, nave }]
function renderAdminVehiculos() {
  const hoy = _admHoy(), val = id => document.getElementById(id).value;
  const grupos = gruposVisibles().filter(g => g.vehiculos.length);   // los de la nave elegida en la cabecera
  lstOpciones('veh-filtro-nave', 'Todas', grupos.map(g => g.nombre));
  lstOpciones('veh-filtro-tipo', 'Todos', [...new Set(grupos.flatMap(g => g.vehiculos.map(v => v.tipo)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
  const txt = val('veh-filtro-txt'), nave = val('veh-filtro-nave'), tipo = val('veh-filtro-tipo'), prop = val('veh-filtro-prop'), itv = val('veh-filtro-itv'), estado = val('veh-filtro-estado');
  _vehVisibles = [];
  GRUPOS.forEach((g, gi) => {
    if (!grupos.includes(g) || (nave && g.nombre !== nave)) return;
    g.vehiculos.forEach((v, vi) => {
      if (tipo && v.tipo !== tipo) return;
      if (prop && (prop === 'propia') !== _vehPropia(v)) return;
      if (itv && (v.archivado || _vehItv(v, hoy) !== itv)) return;
      if (estado && (estado === 'activos' ? v.archivado : _vehEstado(v) !== estado)) return;
      if (!lstContiene(txt, [v.matricula, _vehProveedor(v), v.sociedad])) return;
      _vehVisibles.push({ v, gi, vi, nave: g.nombre });
    });
  });
  renderAdminStats();
  listaPintar('vehiculos');
  // Si la ficha del vehículo está abierta, se actualiza con el cambio
  if (typeof fichaRepintar === 'function') fichaRepintar();
}

/** Lo que hay que mirar: el número de cada pestaña. */
function _vehCuentas() {
  const hoy = _admHoy(), n = { mal: 0, pronto: 0, sin: 0, ok: 0 };
  let bloqueados = 0;
  gruposVisibles().forEach(g => g.vehiculos.forEach(v => {
    if (v.archivado) return;
    n[_vehItv(v, hoy)]++;
    if (v.bloqueado) bloqueados++;
  }));
  return { ...n, bloqueados };
}
function renderAdminStats() { listaPestanas('vehiculos'); }

const _vehItvTxt = v => _admItvInfo(v, _admHoy()).txt.replace(/(\d\d)-(\d\d)-(\d{4})/, '$1/$2/$3').replace(/(\d+) d ·/, (_, n) => `${n} día${n === '1' ? '' : 's'} ·`);
/** Llama a f(gi, vi) con su sitio actual: la flota se puede haber recargado desde que se pintó la lista. */
function _vehHacer(matricula, f) {
  for (let gi = 0; gi < GRUPOS.length; gi++) {
    const vi = GRUPOS[gi].vehiculos.findIndex(x => x.matricula === matricula);
    if (vi >= 0) return f(gi, vi);
  }
}

listaDefinir('vehiculos', {
  pestanas: [
    { t: 'Todos', filtro: {} },
    { t: 'ITV caducada', filtro: { 'veh-filtro-itv': 'mal' }, n: () => _vehCuentas().mal },
    { t: 'ITV vence en 60 días', filtro: { 'veh-filtro-itv': 'pronto' }, n: () => _vehCuentas().pronto, tipo: 'aviso' },
    { t: 'Sin fecha de ITV', filtro: { 'veh-filtro-itv': 'sin' }, n: () => _vehCuentas().sin, tipo: 'gris' },
    { t: 'Bloqueados', filtro: { 'veh-filtro-estado': 'Bloqueado' }, n: () => _vehCuentas().bloqueados }
  ],
  cols: [
    { t: 'Matrícula', v: f => f.v.matricula, link: f => () => abrirFichaVehiculo(f.v.matricula) },
    { t: 'Tipo', v: f => f.v.tipo }, { t: 'Nave', v: f => f.nave },
    { t: 'Propiedad', v: f => _vehPropia(f.v) ? 'Propia' : 'Alquiler' + (_vehProveedor(f.v) ? ' · ' + _vehProveedor(f.v) : ''), cls: 'lst-nom', tit: 1 },
    { t: 'Sociedad', v: f => f.v.sociedad, cls: 'lst-nom', tit: 1 },
    { t: 'ITV', v: f => f.v.archivado ? '' : _vehItvTxt(f.v), h: f => f.v.archivado ? ''
      : `<span class="${{ mal: 'lst-mal', pronto: 'lst-falta', sin: 'lst-falta', ok: '' }[_vehItv(f.v, _admHoy())]}">${esc(_vehItvTxt(f.v))}</span>` },
    { t: 'Estado', v: f => _vehEstado(f.v), h: f => lstPunto({ 'De baja': 'gris', Bloqueado: 'mal', Restringido: 'aviso', Libre: 'ok' }[_vehEstado(f.v)], _vehEstado(f.v)) },
    { t: 'Motivo', cls: 'lst-largo', tit: 1, v: f => f.v.archivado ? (f.v.fecha_archivado ? 'Desde el ' + _admFechaBaja(f.v.fecha_archivado) : '')
      : f.v.bloqueado ? [f.v.motivo_bloqueo || 'Sin motivo', f.v.bloqueado_por, f.v.fecha_bloqueo ? _fmtFechaHoraBloqueo(f.v.fecha_bloqueo) : ''].filter(Boolean).join(' · ') : '' },
    { t: 'Orden', cls: 'lst-orden', v: () => '', h: f => f.v.archivado ? '' : [[-1, 'up', 'Subir'], [1, 'down', 'Bajar']].map(([d, ico, txt]) =>
      `<button type="button" class="lst-flecha" data-mover="${d}" title="${txt} en el cuadrante" aria-label="${txt} ${esc(f.v.matricula)} en el cuadrante"${_vecinoActivo(GRUPOS[f.gi].vehiculos, f.vi, d) < 0 ? ' disabled' : ''}>${_admIco(ico)}</button>`).join('') }
  ],
  datos: () => _vehVisibles,
  abrir: () => renderAdminVehiculos(),
  buscar: () => renderAdminVehiculos(),
  vacio: 'No hay vehículos con estos filtros.',
  defecto: { 'veh-filtro-estado': 'activos' },
  accion: (b, f) => {
    const m = f.v.matricula, d = b.dataset.mover;
    _vehHacer(m, (gi, vi) => moverVehiculoOrden(gi, vi, +d));
    // El vehículo cambia de fila: el foco va con él, para poder seguir pulsando
    const i = _vehVisibles.findIndex(x => x.v.matricula === m), nuevo = document.querySelector(`#tab-panel-vehiculos tr[data-i="${i}"] [data-mover="${d}"]`);
    if (nuevo) nuevo.focus({ preventScroll: true });
  },
  menu: f => {
    const m = f.v.matricula, con = fn => () => _vehHacer(m, fn);
    const ficha = { txt: 'Abrir la ficha', hacer: () => abrirFichaVehiculo(m) };
    if (f.v.archivado) return [ficha, { txt: 'Volver a dar de alta', hacer: con((g, i) => desarchivarVehiculo(g, i)) }];
    return [ficha,
      tienePermiso('ficha_datos') && { txt: 'Editar los datos', hacer: con((g, i) => editarVehiculo(g, i)) },
      { txt: 'Ver la ITV', hacer: () => { abrirFichaVehiculo(m); fichaTabSwitch('itv'); } },
      { txt: f.v.restringido ? 'Quitar la restricción' : 'Restringir a personas autorizadas', hacer: con((g, i) => toggleRestringido(g, i)) },
      f.v.bloqueado ? tienePermiso('desbloquear') && { txt: 'Desbloquear', hacer: con((g, i) => desbloquearVehiculoAdmin(g, i)) }
        : tienePermiso('bloquear') && { txt: 'Bloquear', hacer: con((g, i) => abrirModalBloqueo(g, i)) },
      { txt: 'Dar de baja', peligro: 1, hacer: con((g, i) => eliminarVehiculo(g, i)) }];
  }
});

function toggleRestringido(gi, vi) {
  GRUPOS[gi].vehiculos[vi].restringido = !GRUPOS[gi].vehiculos[vi].restringido;
  renderAdminVehiculos(); renderAdminStats(); renderTabla();
  sincronizarVehiculosConSheets();
  mostrarToast('Restricción actualizada', 'success');
}

function abrirModalBloqueo(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10600;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:16px;padding:28px 24px 22px;width:400px;box-shadow:0 24px 64px rgba(0,0,0,0.4);font-family:Barlow,sans-serif;">
      <div style="font-size:36px;text-align:center;margin-bottom:10px;">⛔</div>
      <div style="font-size:16px;font-weight:900;color:#e84545;text-align:center;margin-bottom:4px;">Bloquear vehículo</div>
      <div style="font-size:12px;color:#8899aa;text-align:center;margin-bottom:18px;">Vehículo: <strong style="color:#1a1a2e">${esc(v.matricula)}</strong></div>
      <label style="font-size:10px;font-weight:800;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:5px;">Motivo del bloqueo *</label>
      <textarea id="bloqueo-motivo-input" rows="3" placeholder="Ej: Avería motor, en taller desde hoy…"
        style="width:100%;padding:10px;border:1.5px solid #dde1ea;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;color:#1a1a2e;outline:none;resize:vertical;margin-bottom:18px;box-sizing:border-box;"></textarea>
      <div style="display:flex;gap:8px;">
        <button id="btn-bloqueo-cancel" style="flex:1;padding:11px;background:#f0f2f5;color:#556;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:13px;font-weight:800;cursor:pointer;">Cancelar</button>
        <button id="btn-bloqueo-ok" style="flex:1;padding:11px;background:#e84545;color:white;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:13px;font-weight:800;cursor:pointer;">⛔ Bloquear</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#btn-bloqueo-cancel').onclick = () => document.body.removeChild(overlay);
  overlay.querySelector('#btn-bloqueo-ok').onclick = async () => {
    const motivo = overlay.querySelector('#bloqueo-motivo-input').value.trim();
    if (!motivo) { overlay.querySelector('#bloqueo-motivo-input').style.borderColor='#e84545'; return; }
    const bloqueado_por = usuarioActual?.nombre || 'Admin';
    const enviarCorreo = await preguntarEnviarCorreo(`Aviso de vehículo bloqueado: ${v.matricula}.`);
    try {
      const resp = await fetch(API_URL, {
        method:'POST', headers:{'Content-Type':'text/plain'},
        body: JSON.stringify({ accion:'bloquearVehiculo', matricula: v.matricula, motivo, bloqueado_por, enviarCorreo }),
        redirect:'follow'
      });
      const json = await resp.json();
      if (json.ok) {
        GRUPOS[gi].vehiculos[vi].bloqueado     = true;
        GRUPOS[gi].vehiculos[vi].motivo_bloqueo = motivo;
        GRUPOS[gi].vehiculos[vi].bloqueado_por  = bloqueado_por;
        GRUPOS[gi].vehiculos[vi].fecha_bloqueo  = json.fecha_bloqueo || new Date().toISOString();
        document.body.removeChild(overlay);
        renderAdminVehiculos(); renderAdminStats(); renderTabla();
        registrarAccion('VEHICULO', 'Bloquear vehículo', `${v.matricula} · ${motivo.substring(0,80)}`);
        mostrarToast(`⛔ ${v.matricula} bloqueado`, 'error');
        if (json.emailError) {
          appAlert(`El vehículo se ha bloqueado correctamente, pero no se pudo enviar el correo de aviso.<br><br><span style="color:#8899aa;font-size:12px">${json.emailError}</span>`, { titulo: 'Fallo al enviar correo electrónico', icono: '✉️⚠️' });
        }
      } else {
        mostrarToast('Error al bloquear: ' + (json.error||''), 'error');
      }
    } catch(e) { mostrarToast('Error de conexión', 'error'); }
  };
}

function desbloquearVehiculoAdmin(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10600;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:16px;padding:28px 24px 22px;width:400px;box-shadow:0 24px 64px rgba(0,0,0,0.4);font-family:Barlow,sans-serif;">
      <div style="font-size:36px;text-align:center;margin-bottom:10px;">🔓</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;text-align:center;margin-bottom:4px;">Desbloquear vehículo</div>
      <div style="font-size:12px;color:#8899aa;text-align:center;margin-bottom:14px;">Vehículo: <strong style="color:#1a1a2e">${esc(v.matricula)}</strong></div>
      <div style="font-size:12px;color:#556;line-height:1.6;margin-bottom:14px;">Esto también marcará como <strong>resuelta</strong> la incidencia pendiente asociada a este vehículo.</div>
      <label style="font-size:10px;font-weight:800;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:5px;">Motivo del desbloqueo *</label>
      <textarea id="desbloqueo-admin-motivo-input" rows="3" placeholder="Ej: Reparado en taller, vehículo revisado…"
        style="width:100%;padding:10px;border:1.5px solid #dde1ea;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;color:#1a1a2e;outline:none;resize:vertical;margin-bottom:18px;box-sizing:border-box;"></textarea>
      <div style="display:flex;gap:8px;">
        <button id="btn-desbloqueo-admin-cancel" style="flex:1;padding:11px;background:#f0f2f5;color:#556;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:13px;font-weight:800;cursor:pointer;">Cancelar</button>
        <button id="btn-desbloqueo-admin-ok" style="flex:1;padding:11px;background:#2ecc71;color:white;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:13px;font-weight:800;cursor:pointer;">✓ Desbloquear</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#btn-desbloqueo-admin-cancel').onclick = () => document.body.removeChild(overlay);
  overlay.querySelector('#btn-desbloqueo-admin-ok').onclick = async () => {
    const motivoInput = overlay.querySelector('#desbloqueo-admin-motivo-input');
    const motivo = motivoInput.value.trim();
    if (!motivo) { motivoInput.style.borderColor = '#e84545'; motivoInput.focus(); return; }

    const resueltoPor = usuarioActual?.nombre || 'Admin';
    const btnOk = overlay.querySelector('#btn-desbloqueo-admin-ok');
    btnOk.textContent = '⏳ Desbloqueando…'; btnOk.disabled = true;
    try {
      const resp = await fetch(API_URL, {
        method:'POST', headers:{'Content-Type':'text/plain'},
        body: JSON.stringify({ accion:'desbloquearVehiculo', matricula: v.matricula, motivo, resueltoPor }),
        redirect:'follow'
      });
      const json = await resp.json();
      if (json.ok) {
        GRUPOS[gi].vehiculos[vi].bloqueado      = false;
        GRUPOS[gi].vehiculos[vi].motivo_bloqueo = '';
        GRUPOS[gi].vehiculos[vi].bloqueado_por  = '';
        GRUPOS[gi].vehiculos[vi].fecha_bloqueo  = '';
        if (json.incidenciaResuelta && typeof incidenciasCache !== 'undefined' && incidenciasCache.length) {
          const inc = incidenciasCache.find(f => f.timestamp === json.incidenciaResuelta && f.matricula === v.matricula);
          if (inc) { inc.estado = 'COMPLETADO'; inc.resuelto_por = resueltoPor; inc.comentario_resolucion = motivo; }
        }
        document.body.removeChild(overlay);
        renderAdminVehiculos(); renderAdminStats(); renderTabla();
        actualizarBotonIncidenciasPendientes();
        registrarAccion('VEHICULO', 'Desbloquear vehículo', `${v.matricula} · ${motivo.substring(0,80)}`);
        mostrarToast(`✓ ${v.matricula} desbloqueado`, 'success');
        if (typeof fichaRefrescar === 'function') fichaRefrescar(v.matricula);
        if (typeof mantCargarResumen === 'function') mantCargarResumen(); // su avería también se cierra
      } else {
        mostrarToast('Error al desbloquear: ' + (json.error||''), 'error');
        btnOk.textContent = '✓ Desbloquear'; btnOk.disabled = false;
      }
    } catch(e) {
      mostrarToast('Error de conexión', 'error');
      btnOk.textContent = '✓ Desbloquear'; btnOk.disabled = false;
    }
  };
  // Un clic fuera NO cierra la ventana: solo la ✕ o su botón de cerrar.
}

function editarITV(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10600;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:14px;padding:28px 28px 22px;width:360px;box-shadow:0 24px 64px rgba(0,0,0,0.35);font-family:Barlow,sans-serif;">
      <div style="font-size:22px;margin-bottom:8px;">📋</div>
      <div style="font-size:15px;font-weight:900;color:#1a1a2e;margin-bottom:4px;">Fecha fin de ITV</div>
      <div style="font-size:12px;color:#8899aa;margin-bottom:16px;">Vehículo: <strong>${esc(v.matricula)}</strong></div>
      <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:5px;">Fin de ITV</label>
      <input type="date" id="itv-fecha-input" value="${v.itv_fin||''}"
        style="width:100%;padding:10px;border:1.5px solid #dde1ea;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;color:#1a1a2e;outline:none;margin-bottom:18px;">
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button onclick="this.closest('.itv-overlay').remove()" style="padding:9px 18px;background:#f4f5f8;color:#556;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:700;cursor:pointer;">Cancelar</button>
        <button id="btn-guardar-itv" style="padding:9px 20px;background:#3b5bdb;color:white;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;">Guardar ITV</button>
      </div>
    </div>`;
  overlay.classList.add('itv-overlay');
  document.body.appendChild(overlay);
  overlay.querySelector('#btn-guardar-itv').onclick = () => {
    const fecha = document.getElementById('itv-fecha-input').value;
    GRUPOS[gi].vehiculos[vi].itv_fin = fecha;
    document.body.removeChild(overlay);
    renderAdminVehiculos(); renderTabla();
    sincronizarVehiculosConSheets();
    mostrarToast('✓ Fecha ITV guardada', 'success');
  };
}

// ── EDITAR VEHÍCULO (nombre/matrícula, tipo, nave, propiedad) ────────────────
function _vehiculoTieneMovimientoActivo(mat) {
  // Asignaciones del cuadrante cargadas en memoria (clave: matricula|turno|fecha)
  const enCuadrante = Object.keys(datos || {}).some(k => {
    if (!k.startsWith(mat + '|')) return false;
    const d = datos[k] || {};
    return Object.values(d).some(val => val !== '' && val !== null && val !== undefined && val !== false);
  });
  const enRepostaje = (typeof _repostajesPendientesMat !== 'undefined' && _repostajesPendientesMat[mat]);
  return enCuadrante || !!enRepostaje;
}

// ── Desplegables comunes de vehículo: nave, propiedad y sociedad ─────────────
const VEH_PROPIEDADES = ['PROPIEDAD', 'DFM', 'PINVECO', 'ENTERPRISE', 'COVEY', 'OTRO ALQUILER'];
const _VEH_NUEVA = '__nueva__';

/** Sociedades activas (js/sociedades.js). Si no se han podido leer, las que ya tengan conductores y vehículos. */
function _vehSociedades() {
  if (_socOk) return SOCIEDADES.filter(s => s.activa).map(s => _socNorm(s.nombre));
  const set = new Set();
  (typeof CONDUCTORES !== 'undefined' ? CONDUCTORES : []).forEach(c => { const x = String(c.sociedad || '').trim().toUpperCase(); if (x) set.add(x); });
  GRUPOS.forEach(g => g.vehiculos.forEach(v => { const x = String(v.sociedad || '').trim().toUpperCase(); if (x) set.add(x); }));
  return [...set].sort((a, b) => a.localeCompare(b, 'es'));
}

/** Select + caja de texto para "otra" (se muestra solo al elegir esa opción). Sin textoOtra, solo se puede elegir de la lista. */
function _vehSelectConOtra(id, opciones, actual, textoOtra, placeholder, estilo, vacio) {
  const act = String(actual || '').trim().toUpperCase();
  const lista = opciones.slice();
  if (act && !lista.includes(act)) lista.unshift(act); // valor antiguo que no está en la lista
  return `<select id="${id}" style="${estilo}"${textoOtra ? ` onchange="document.getElementById('${id}-otra').style.display=this.value==='${_VEH_NUEVA}'?'block':'none';if(this.value==='${_VEH_NUEVA}')document.getElementById('${id}-otra').focus()"` : ''}>
      ${vacio ? `<option value="">${vacio}</option>` : ''}
      ${lista.map(o => `<option value="${esc(o)}"${o === act ? ' selected' : ''}>${esc(o)}</option>`).join('')}
      ${textoOtra ? `<option value="${_VEH_NUEVA}">${textoOtra}</option>` : ''}
    </select>${!textoOtra ? '' : `
    <input id="${id}-otra" placeholder="${placeholder}" oninput="this.value=this.value.toUpperCase()" style="${estilo}display:none;margin-top:6px;">`}`;
}
function _vehLeerSelect(id) {
  const sel = document.getElementById(id);
  if (!sel) return '';
  return (sel.value === _VEH_NUEVA ? document.getElementById(id + '-otra').value : sel.value).trim().toUpperCase();
}
function _vehCampoNave(id, actual, estilo) {
  return _vehSelectConOtra(id, GRUPOS.map(g => g.nombre.toUpperCase()), actual, '➕ Nueva nave…', 'Nombre de la nueva nave', estilo, actual ? '' : 'Elige la nave…');
}
function _vehCampoPropiedad(id, actual, estilo) {
  return _vehSelectConOtra(id, VEH_PROPIEDADES, actual, '✏️ Escribir otra…', 'Propiedad o proveedor', estilo, '');
}
/** Solo las registradas en Personal → Sociedades. */
function _vehCampoSociedad(id, actual, estilo) {
  return _vehSelectConOtra(id, _vehSociedades(), actual, '', '', estilo, '(Sin sociedad)');
}

// ── AdBlue: lleva, no lleva o sin indicar (null) ─────────────────────────────
const _vehAdblueTxt = a => a === true ? 'Lleva' : a === false ? 'No lleva' : 'Sin indicar';
function _vehCampoAdblue(id, actual, estilo) {
  return `<select id="${id}" style="${estilo}">${[[null, ''], [true, 'si'], [false, 'no']].map(([a, val]) =>
    `<option value="${val}"${a === (actual ?? null) ? ' selected' : ''}>${_vehAdblueTxt(a)}</option>`).join('')}</select>`;
}
const _vehLeerAdblue = id => ({ si: true, no: false })[document.getElementById(id).value] ?? null;
/** Se guarda solo en ese vehículo, sin mandar toda la flota. */
async function _vehGuardarAdblue(v, adblue) {
  if ((v.adblue ?? null) === adblue) return;
  const { data, error } = await sb.from('vehiculos').update({ adblue }).eq('matricula', v.matricula).select('matricula').then(r => r, e => ({ error: e }));
  if (error || !data || !data.length) { mostrarToast('⚠️ No se pudo guardar si lleva AdBlue: ' + ((error && error.message) || 'no tienes permiso'), 'error'); return; }
  v.adblue = adblue;
  registrarAccion('VEHICULO', 'Cambiar AdBlue', `${v.matricula} · ${_vehAdblueTxt(adblue)}`);
}

function editarVehiculo(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  const tiposBase = ['FURGONETA', 'CAMION 8P', 'CAMION 15P', 'CAMION 24P'];
  const tipos = tiposBase.includes(v.tipo) ? tiposBase : [v.tipo, ...tiposBase];
  const naves = GRUPOS.map(g => g.nombre);
  const lbl = 'font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;';
  const inp = 'width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:700;outline:none;';

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10600;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:14px;padding:28px;width:440px;max-width:95vw;max-height:90vh;overflow-y:auto;box-shadow:0 24px 64px rgba(0,0,0,0.4);font-family:Barlow,sans-serif;">
      <div style="font-size:15px;font-weight:900;color:#1a1a2e;margin-bottom:4px;">✏️ Editar vehículo</div>
      <div style="font-size:12px;color:#8899aa;margin-bottom:18px;">Actual: <strong>${esc(v.matricula)}</strong> · ${esc(GRUPOS[gi].nombre)}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div style="grid-column:1/-1">
          <label style="${lbl}">Nombre / Matrícula *</label>
          <input id="edv-mat" value="${esc(v.matricula)}" oninput="this.value=this.value.toUpperCase()" style="${inp}">
        </div>
        <div>
          <label style="${lbl}">Tipo</label>
          <select id="edv-tipo" style="${inp}">
            ${tipos.map(t => `<option value="${esc(t)}" ${t===v.tipo?'selected':''}>${esc(t)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label style="${lbl}">Nave / Ubicación *</label>
          ${_vehCampoNave('edv-nave', GRUPOS[gi].nombre, inp)}
        </div>
        <div>
          <label style="${lbl}">Propiedad</label>
          ${_vehCampoPropiedad('edv-nota', v.nota, inp)}
        </div>
        <div>
          <label style="${lbl}">Sociedad</label>
          ${_vehCampoSociedad('edv-soc', v.sociedad, inp)}
        </div>
        <div>
          <label style="${lbl}">AdBlue</label>
          ${_vehCampoAdblue('edv-adblue', v.adblue, inp)}
        </div>
      </div>
      <div id="edv-aviso" style="display:none;margin-top:12px;font-size:11px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;line-height:1.5;">
        ⚠️ El nombre solo se puede cambiar si el vehículo todavía no tiene registros (cuadrante, incidencias, repostajes o reasignaciones). Los documentos subidos seguirán guardados con el nombre antiguo.
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px;">
        <button id="edv-cancel" style="padding:9px 18px;background:#f4f5f8;color:#556;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:700;cursor:pointer;">Cancelar</button>
        <button id="edv-guardar" style="padding:9px 20px;background:#3b5bdb;color:white;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;">💾 Guardar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const matInput = overlay.querySelector('#edv-mat');
  const aviso = overlay.querySelector('#edv-aviso');
  matInput.addEventListener('input', () => {
    aviso.style.display = matInput.value.trim() !== v.matricula ? 'block' : 'none';
  });
  overlay.querySelector('#edv-cancel').onclick = () => overlay.remove();
  // Un clic fuera NO cierra la ventana: solo la ✕ o su botón de cerrar.

  overlay.querySelector('#edv-guardar').onclick = async () => {
    const nuevaMat  = matInput.value.trim().toUpperCase();
    const nuevoTipo = overlay.querySelector('#edv-tipo').value;
    const nuevaNave = _vehLeerSelect('edv-nave');
    const nuevaNota = _vehLeerSelect('edv-nota');
    const nuevaSoc  = _vehLeerSelect('edv-soc');
    const nuevoAdblue = _vehLeerAdblue('edv-adblue');

    if (!nuevaMat)  { mostrarToast('El nombre/matrícula es obligatorio', 'error'); return; }
    if (!nuevaNave) { mostrarToast('La nave es obligatoria', 'error'); return; }

    const cambiaMat = nuevaMat !== v.matricula;
    if (cambiaMat) {
      if (GRUPOS.some(g => g.vehiculos.some(x => x !== v && x.matricula === nuevaMat))) {
        mostrarToast('Ya existe un vehículo con ese nombre', 'error'); return;
      }
      if (_vehiculoTieneMovimientoActivo(v.matricula)) {
        appAlert(`<strong>${esc(v.matricula)}</strong> tiene una asignación o repostaje en curso en el cuadrante.<br><br>Libéralo primero y vuelve a intentar el cambio de nombre.`,
          { titulo: 'No se puede renombrar ahora', icono: '⚠️' });
        return;
      }
    }

    const btnG = overlay.querySelector('#edv-guardar');
    btnG.disabled = true; btnG.textContent = 'Guardando…';
    const restaurarBtn = () => { btnG.disabled = false; btnG.textContent = '💾 Guardar'; };

    // El cambio de matrícula se hace primero en la base de datos (es la clave del vehículo)
    if (cambiaMat) {
      try {
        const resp = await fetch(API_URL, {
          method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ accion: 'renombrarVehiculo', anterior: v.matricula, nueva: nuevaMat }), redirect: 'follow'
        });
        const json = await resp.json();
        if (!json.ok) {
          restaurarBtn();
          appAlert(esc(json.error || 'Error desconocido'), { titulo: 'No se pudo cambiar el nombre', icono: '⚠️' });
          return;
        }
      } catch (e) {
        restaurarBtn();
        mostrarToast('Error de conexión al cambiar el nombre', 'error');
        return;
      }
    }

    const antes = `${v.matricula} · ${v.tipo} · ${GRUPOS[gi].nombre}${v.sociedad ? ' · ' + v.sociedad : ''}`;
    const matAnterior = v.matricula;
    v.matricula = nuevaMat;
    if (typeof _fichaMat !== 'undefined' && _fichaMat === matAnterior) _fichaMat = nuevaMat;
    v.tipo      = nuevoTipo;
    v.nota      = nuevaNota;
    v.sociedad  = nuevaSoc;

    // Cambio de nave: sacar del grupo actual y añadir al final del nuevo
    const naveActual = GRUPOS[gi].nombre;
    if (nuevaNave !== naveActual.toUpperCase()) {
      GRUPOS[gi].vehiculos.splice(vi, 1);
      let g = GRUPOS.find(x => x.nombre.toUpperCase() === nuevaNave);
      if (!g) { g = { nombre: nuevaNave, vehiculos: [] }; GRUPOS.push(g); }
      const maxOrden = g.vehiculos.reduce((m, x) => Math.max(m, Number(x.orden) || 0), 0);
      v.orden = maxOrden + 1;
      g.vehiculos.push(v);
    }

    // Mover también las claves del cuadrante en memoria (matricula|turno|fecha)
    if (cambiaMat) {
      Object.keys(datos || {}).forEach(k => {
        if (k.startsWith(matAnterior + '|')) { datos[nuevaMat + k.slice(matAnterior.length)] = datos[k]; delete datos[k]; }
      });
    }

    const ok = await sincronizarVehiculosConSheets();
    if (!ok) { restaurarBtn(); renderAdminVehiculos(); renderAdminStats(); renderTabla(); return; }
    await _vehGuardarAdblue(v, nuevoAdblue);
    overlay.remove();
    // Si cambió la matrícula, el historial de naves la sigue
    if (cambiaMat && typeof sb !== 'undefined' && sb) {
      try { await sb.from('cambios_nave').update({ matricula: nuevaMat }).eq('matricula', matAnterior); } catch (e) {}
      (window.CAMBIOS_NAVE || []).forEach(c => { if (c.matricula === matAnterior) c.matricula = nuevaMat; });
    }
    // Nave nueva: solo para hoy en adelante; los días pasados conservan la que tenían
    if (nuevaNave !== naveActual.toUpperCase() && typeof sb !== 'undefined' && sb) {
      const cambio = { matricula: v.matricula, nave_anterior: naveActual, nave_nueva: nuevaNave, fecha: _registroHoyISO() };
      try { await sb.from('cambios_nave').insert(cambio); } catch (e) {}
      if (!window.CAMBIOS_NAVE) window.CAMBIOS_NAVE = [];
      window.CAMBIOS_NAVE.push(cambio);
      try {
        await sb.from('registros').update({ grupo: nuevaNave })
          .eq('matricula', v.matricula).gte('fecha', _registroHoyISO());
      } catch (e) { /* si falla, se corrige sola al guardar la fila de hoy */ }
    }
    renderAdminVehiculos(); renderAdminStats(); renderTabla();
    registrarAccion('VEHICULO', 'Editar vehículo', `${antes} → ${v.matricula} · ${v.tipo} · ${nuevaNave}${nuevaSoc ? ' · ' + nuevaSoc : ''}`);
    mostrarToast(`✓ ${v.matricula} actualizado`, 'success');
  };
}

// Comprueba si la ITV de un vehículo está caducada hoy
// Convierte YYYY-MM-DD a DD-MM-AAAA para mostrar al usuario
function fmtFechaITV(iso) {
  if (!iso || iso.length < 10) return iso || '';
  const [y, m, d] = iso.substring(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

function itvCaducada(matricula) {
  for (const g of GRUPOS) {
    const v = g.vehiculos.find(x => x.matricula === matricula);
    if (v && v.itv_fin) {
      const hoy = new Date(); hoy.setHours(0,0,0,0);
      const fin = new Date(v.itv_fin + 'T00:00:00');
      if (fin <= hoy) return { caducada: true, fecha: v.itv_fin };
    }
  }
  return { caducada: false };
}

function mostrarModalITVCaducada(matricula, fechaITV) {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:16px;padding:36px 32px 28px;width:380px;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.3s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:52px;margin-bottom:10px;">⛔</div>
      <div style="font-size:18px;font-weight:900;color:#e84545;margin-bottom:8px;">ITV CADUCADA</div>
      <div style="font-size:13px;color:#1a1a2e;font-weight:700;margin-bottom:6px;">${esc(matricula)}</div>
      <div style="font-size:12px;color:#8899aa;margin-bottom:18px;">La ITV de este vehículo caducó el <strong style="color:#e84545">${fmtFechaITV(fechaITV)}</strong>.<br>No se puede asignar hasta renovarla.</div>
      <button onclick="this.closest('div[style*=fixed]').remove()"
        style="width:100%;padding:13px;background:#1a1a2e;color:white;border:none;border-radius:10px;font-family:Barlow,sans-serif;font-size:14px;font-weight:800;cursor:pointer;letter-spacing:1px;">
        Entendido
      </button>
    </div>`;
  document.body.appendChild(overlay);
}

// '2026-10-26' → '26/10/2026'
function _admFechaBaja(iso) {
  const p = String(iso || '').substring(0, 10).split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(iso || '');
}

function eliminarVehiculo(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  appConfirm(`El vehículo <strong>${v.matricula}</strong> desaparecerá del cuadrante activo pero seguirá visible en históricos anteriores.`, {
    titulo: `¿Dar de baja ${v.matricula}?`, icono: '🚫', labelOk: 'Sí, dar de baja', colorOk: '#e84545', peligro: false
  }).then(ok => {
    if (!ok) return;
    GRUPOS[gi].vehiculos[vi].archivado = true;
    // Fecha de hoy (no la del cuadrante abierto, que puede ser otro día)
    const _h = new Date();
    GRUPOS[gi].vehiculos[vi].fecha_archivado = `${_h.getFullYear()}-${String(_h.getMonth()+1).padStart(2,'0')}-${String(_h.getDate()).padStart(2,'0')}`;
    renderAdminVehiculos(); renderAdminStats(); renderTabla();
    sincronizarVehiculosConSheets();
    registrarAccion('VEHICULO', 'Dar de baja (archivar) vehículo', v.matricula);
    mostrarToast(`✓ ${v.matricula} dado de baja`, 'info');
  });
}

function desarchivarVehiculo(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  appConfirm(`<strong>${v.matricula}</strong> volverá a aparecer en el cuadrante activo.`, {
    titulo: `¿Dar de alta ${v.matricula}?`, icono: '✅', labelOk: 'Sí, dar de alta', colorOk: '#16a34a'
  }).then(ok => {
    if (!ok) return;
    GRUPOS[gi].vehiculos[vi].archivado = false;
    GRUPOS[gi].vehiculos[vi].fecha_archivado = '';
    renderAdminVehiculos(); renderAdminStats(); renderTabla();
    sincronizarVehiculosConSheets();
    registrarAccion('VEHICULO', 'Dar de alta (restaurar) vehículo', v.matricula);
    mostrarToast(`✓ ${v.matricula} dado de alta`, 'success');
  });
}

function abrirModalNuevoVehiculo() {
  ['modal-add-matricula','modal-add-itv-fin',
   'modal-add-seguro-nombre','modal-add-seguro-cif','modal-add-seguro-poliza',
   'modal-add-seguro-vencimiento','modal-add-seguro-tel'].forEach(id => {
    const el = document.getElementById(id); if (el) el.value = '';
  });
  document.getElementById('modal-add-tipo').value = 'FURGONETA';
  // Nave, propiedad y sociedad: desplegables (se rellenan cada vez, con las naves y sociedades actuales)
  const est = '';   // el estilo lo pone .cond-campo (css/admin-panel.css)
  document.getElementById('modal-add-grupo-wrap').innerHTML = _vehCampoNave('modal-add-grupo', '', est);
  document.getElementById('modal-add-nota-wrap').innerHTML = _vehCampoPropiedad('modal-add-nota', 'PROPIEDAD', est);
  document.getElementById('modal-add-soc-wrap').innerHTML = _vehCampoSociedad('modal-add-soc', '', est);
  document.getElementById('modal-add-adblue-wrap').innerHTML = _vehCampoAdblue('modal-add-adblue', null, est);
  document.getElementById('modal-nuevo-vehiculo').style.display = 'flex';
  setTimeout(() => document.getElementById('modal-add-matricula').focus(), 100);
}
function cerrarModalNuevoVehiculo() {
  document.getElementById('modal-nuevo-vehiculo').style.display = 'none';
}
async function confirmarNuevoVehiculo() {
  const mat     = document.getElementById('modal-add-matricula').value.trim().toUpperCase();
  const tipo    = document.getElementById('modal-add-tipo').value;
  const grupo   = _vehLeerSelect('modal-add-grupo');
  const nota    = _vehLeerSelect('modal-add-nota');
  const sociedad = _vehLeerSelect('modal-add-soc');
  const itv_fin = document.getElementById('modal-add-itv-fin').value.trim();
  const seguro_aseguradora = (document.getElementById('modal-add-seguro-aseguradora')||{value:''}).value.trim();
  const seguro_nombre      = document.getElementById('modal-add-seguro-nombre').value.trim();
  const seguro_cif         = document.getElementById('modal-add-seguro-cif').value.trim().toUpperCase();
  const seguro_poliza      = document.getElementById('modal-add-seguro-poliza').value.trim();
  const seguro_vencimiento = document.getElementById('modal-add-seguro-vencimiento').value.trim();
  const seguro_tel         = document.getElementById('modal-add-seguro-tel').value.trim();
  if (!mat)     { mostrarToast('La matrícula es obligatoria', 'error'); return; }
  if (!grupo)   { mostrarToast('La nave es obligatoria', 'error'); return; }
  if (!itv_fin) { mostrarToast('La fecha de ITV es obligatoria', 'error'); return; }
  if (GRUPOS.some(g => g.vehiculos.some(v => v.matricula === mat))) { mostrarToast('Esa matrícula ya existe', 'error'); return; }
  let g = GRUPOS.find(g => g.nombre.toUpperCase() === grupo);
  const grupoNuevo = !g;
  if (!g) { g = { nombre: grupo, vehiculos: [] }; GRUPOS.push(g); }
  const maxOrden = g.vehiculos.reduce((m, x) => Math.max(m, Number(x.orden) || 0), 0);
  const nuevo = { matricula: mat, tipo, nota, sociedad, orden: maxOrden + 1, restringido: false, itv_fin, seguro_aseguradora, seguro_nombre, seguro_cif, seguro_poliza, seguro_vencimiento, seguro_tel };
  g.vehiculos.push(nuevo);

  const btn = document.querySelector('#modal-nuevo-vehiculo button[type=submit]');
  const txtBtn = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  const ok = await sincronizarVehiculosConSheets();
  if (btn) { btn.disabled = false; btn.textContent = txtBtn; }

  if (!ok) {
    // No se guardó: lo quitamos para no mostrar un vehículo que no existe
    g.vehiculos.splice(g.vehiculos.indexOf(nuevo), 1);
    if (grupoNuevo && !g.vehiculos.length) GRUPOS.splice(GRUPOS.indexOf(g), 1);
    return; // el modal sigue abierto con los datos para reintentar
  }
  await _vehGuardarAdblue(nuevo, _vehLeerAdblue('modal-add-adblue'));
  cerrarModalNuevoVehiculo();
  renderAdminVehiculos(); renderAdminStats(); renderTabla();
  registrarAccion('VEHICULO', 'Añadir vehículo', `${mat} · ${tipo} · ${grupo}`);
  mostrarToast(`✓ ${mat} añadido`, 'success');
}
function añadirVehiculo() { abrirModalNuevoVehiculo(); }

// ── FICHA VEHÍCULO (modal solo lectura desde mat-badge) ──────────────────────
function _getVehiculo(matricula) {
  for (const g of GRUPOS) {
    const v = g.vehiculos.find(x => x.matricula === matricula);
    if (v) return v;
  }
  return null;
}
function _tieneSeguro(matricula) {
  const v = _getVehiculo(matricula);
  return v && (v.seguro_aseguradora || v.seguro_nombre || v.seguro_tel || v.seguro_poliza);
}
function _seguroVencido(matricula) {
  const v = _getVehiculo(matricula);
  if (!v || !v.seguro_vencimiento) return false;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const venc = new Date(v.seguro_vencimiento); venc.setHours(0,0,0,0);
  return venc < hoy;
}
// Estado combinado (seguro + ITV) para el icono junto a la matrícula:
// 'expirado' → algo ya caducado · 'aviso' → algo vence en ≤30 días · 'ok' → hay datos, todo en regla · 'none' → sin datos
function _matBadgeEstado(matricula) {
  const v = _getVehiculo(matricula);
  if (!v) return 'none';
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  let expirado = false, aviso = false;

  if (v.seguro_vencimiento) {
    const dias = Math.ceil((new Date(v.seguro_vencimiento + 'T00:00:00') - hoy) / 86400000);
    if (dias <= 0) expirado = true; else if (dias <= 30) aviso = true;
  }
  if (v.itv_fin) {
    const dias = Math.ceil((new Date(v.itv_fin + 'T00:00:00') - hoy) / 86400000);
    if (dias <= 0) expirado = true; else if (dias <= 30) aviso = true;
  }

  if (expirado) return 'expirado';
  if (aviso) return 'aviso';
  if (_tieneSeguro(matricula) || v.itv_fin) return 'ok';
  return 'none';
}
function _matBadgeInfoHtml(matricula) {
  const mant = (typeof mantIconoCuadrante === 'function') ? mantIconoCuadrante(matricula) : '';
  return _matBadgeInfoHtmlBase(matricula) + mant;
}
function _matBadgeInfoHtmlBase(matricula) {
  const estado = _matBadgeEstado(matricula);
  if (estado === 'expirado') return `<span class="mat-badge-info has-alerta-expirado" title="Seguro o ITV caducados">!</span>`;
  if (estado === 'aviso')    return `<span class="mat-badge-info has-alerta-aviso" title="Seguro o ITV vencen en menos de 30 días">!</span>`;
  if (estado === 'ok')       return `<span class="mat-badge-info has-data" title="Ver ficha del vehículo">i</span>`;
  return `<span class="mat-badge-info" title="Ver ficha del vehículo">i</span>`;
}
// ── FICHA DEL VEHÍCULO: ahora en js/ficha-vehiculo.js ─────────────────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    // Primero cierra el visor si está abierto, luego la ficha
    const visor = document.getElementById('modal-visor-doc');
    if (visor && visor.classList.contains('visible')) {
      cerrarVisorDoc();
    } else if (!document.getElementById('overlay-docs')) {
      cerrarFichaVehiculo();
    }
  }
});

// ── VISOR DE DOCUMENTOS — PDF.js embebido ────────────────────────────────────
let _visorPdfDoc   = null;   // PDFDocumentProxy activo
let _visorRotDeg   = 0;      // rotación acumulada (0,90,180,270)
let _visorZoom     = 1.0;    // escala actual
let _visorIsPdf    = false;  // modo actual
let _visorImgDeg   = 0;      // rotación acumulada para imágenes
let _visorPrintUrl = '';     // URL para imprimir / descargar

async function abrirVisorDoc(url, nombre, formato) {
  _visorLiberar();
  const isPdf = formato === 'pdf' || (nombre || '').toLowerCase().endsWith('.pdf');
  _visorIsPdf  = isPdf;
  _visorRotDeg = 0;
  _visorZoom   = 1.0;
  _visorImgDeg = 0;
  _visorPrintUrl = url;

  // Elementos
  const modal       = document.getElementById('modal-visor-doc');
  const titulo      = document.getElementById('visor-doc-titulo');
  const pdfCont     = document.getElementById('visor-pdf-container');
  const imgEl       = document.getElementById('visor-doc-img');
  const loading     = document.getElementById('visor-loading');
  const pdfControls = document.getElementById('visor-pdf-controls');
  const imgControls = document.getElementById('visor-img-controls');
  const btnDl       = document.getElementById('visor-doc-descargar');
  const zoomLabel   = document.getElementById('visor-zoom-label');

  titulo.textContent = nombre || 'Documento';

  // ── Documento en Supabase: enlace firmado directo (rápido) ──
  const esSupabase = String(url).startsWith('sb:');
  let urlDirecta = null;
  if (esSupabase) {
    const path = url.slice(3);
    loading.classList.add('active');
    modal.classList.add('visible');
    try {
      [urlDirecta, btnDl.href] = await Promise.all([docsUrlFirmada(path), docsUrlFirmada(path, nombre || 'documento')]);
    } catch (e) {
      loading.classList.remove('active');
      pdfCont.innerHTML = '';
      _visorMostrarErrorPdf('No se pudo abrir el documento: ' + esc(e.message), '#', null);
      return;
    }
    _visorPrintUrl = urlDirecta;
  } else {
    urlDirecta = url;
    btnDl.href = url;
  }
  btnDl.download    = nombre || 'documento';

  // Resetear UI
  pdfCont.innerHTML = '';
  pdfCont.classList.remove('active');
  imgEl.classList.remove('active');
  imgEl.style.transform = 'none';
  pdfControls.style.display = 'none';
  imgControls.style.display = 'none';
  loading.classList.add('active');
  modal.classList.add('visible');

  if (isPdf) {
    pdfControls.style.display = 'flex';
    if (zoomLabel) zoomLabel.textContent = '100%';
    await _visorRenderPdf(url, urlDirecta);
  } else {
    imgControls.style.display = 'flex';
    imgEl.classList.add('active');
    imgEl.src = urlDirecta || url;
    imgEl.onload  = () => loading.classList.remove('active');
    imgEl.onerror = () => loading.classList.remove('active');
  }
}

async function _visorRenderPdf(url, urlDirecta) {
  const loading = document.getElementById('visor-loading');
  const pdfCont = document.getElementById('visor-pdf-container');

  // Esperar a que PDF.js esté disponible (carga async)
  for (let i = 0; i < 25 && !window._pdfjs; i++) await new Promise(r => setTimeout(r, 200));
  if (!window._pdfjs) {
    _visorMostrarErrorPdf('PDF.js no disponible. Recarga la página e inténtalo de nuevo.', url);
    return;
  }

  const pdfjsLib = window._pdfjs;

  // PDF.js descarga el archivo directamente (enlace firmado de Supabase), por partes
  const origen = urlDirecta || url;
  try {
    _visorPdfDoc = await pdfjsLib.getDocument({ url: origen }).promise;
    if (!document.getElementById('modal-visor-doc').classList.contains('visible')) { _visorLiberar(); return; }
    pdfCont.innerHTML = '';
    pdfCont.classList.add('active');
    await _visorRenderPaginas();
    loading.classList.remove('active');
  } catch (err) {
    console.warn('[Visor PDF.js]', err);
    _visorMostrarErrorPdf('Error al abrir el PDF.', origen);
  }
}

function _visorMostrarErrorPdf(msg, url) {
  const loading = document.getElementById('visor-loading');
  const pdfCont = document.getElementById('visor-pdf-container');
  const dlUrl   = url || '#';
  const viewUrl = url || '#';
  loading.classList.remove('active');
  pdfCont.innerHTML = `
    <div style="color:#e84545;font-family:Barlow,sans-serif;font-size:13px;font-weight:700;
                text-align:center;padding:40px 24px;background:#2a1a1a;border-radius:14px;
                margin:24px;max-width:420px;">
      <div style="font-size:32px;margin-bottom:12px;">⚠️</div>
      <div style="margin-bottom:10px;">${msg}</div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap;">
        <a href="${viewUrl}" target="_blank"
           style="color:#fff;background:#3b5bdb;border-radius:8px;padding:8px 16px;
                  text-decoration:none;font-size:12px;font-weight:800;">
          🔗 Abrir en otra pestaña
        </a>
        <a href="${dlUrl}" target="_blank" download
           style="color:#fff;background:#16a34a;border-radius:8px;padding:8px 16px;
                  text-decoration:none;font-size:12px;font-weight:800;">
          ⬇ Descargar
        </a>
      </div>
    </div>`;
  pdfCont.classList.add('active');
}

// Dibujo perezoso: se crean los huecos de todas las páginas, pero solo se
// pintan las que están (o están a punto de estar) en pantalla. Al cerrar o
// cambiar de documento se cancela todo y se libera la memoria.
let _visorGen      = 0;           // sube cada vez que el contenido deja de ser válido
let _visorObserver = null;
let _visorTareas   = new Set();   // renderTask de PDF.js en curso

function _visorCancelarDibujo() {
  _visorGen++;
  if (_visorObserver) { _visorObserver.disconnect(); _visorObserver = null; }
  _visorTareas.forEach(t => { try { t.cancel(); } catch (e) {} });
  _visorTareas.clear();
  const pdfCont = document.getElementById('visor-pdf-container');
  if (pdfCont) {
    // Vaciar los canvas libera su memoria de inmediato
    pdfCont.querySelectorAll('canvas').forEach(c => { c.width = 0; c.height = 0; });
    pdfCont.innerHTML = '';
  }
}

function _visorLiberar() {
  _visorCancelarDibujo();
  if (_visorPdfDoc) { try { _visorPdfDoc.destroy(); } catch (e) {} }
  _visorPdfDoc = null;
}

async function _visorRenderPaginas() {
  const pdfCont = document.getElementById('visor-pdf-container');
  if (!_visorPdfDoc) return;
  _visorCancelarDibujo();
  const gen = _visorGen;
  const doc = _visorPdfDoc;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);   // nítido sin disparar memoria
  const scroller = document.getElementById('visor-body');

  _visorObserver = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const c = en.target;
      _visorObserver && _visorObserver.unobserve(c);
      _visorPintarPagina(doc, c, gen, dpr);
    });
  }, { root: scroller, rootMargin: '800px 0px' });

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    if (gen !== _visorGen) return;
    const vp = page.getViewport({ scale: _visorZoom, rotation: (page.rotate + _visorRotDeg) % 360 });
    const canvas = document.createElement('canvas');
    canvas.className = 'visor-pdf-page';
    canvas.dataset.page = p;
    canvas.style.width  = Math.floor(vp.width) + 'px';
    canvas.style.height = Math.floor(vp.height) + 'px';
    pdfCont.appendChild(canvas);
    _visorObserver.observe(canvas);
    if (p === 1) await _visorPintarPagina(doc, canvas, gen, dpr); // la primera, ya
  }
}

async function _visorPintarPagina(doc, canvas, gen, dpr) {
  if (canvas.dataset.pintada || gen !== _visorGen) return;
  canvas.dataset.pintada = '1';
  try {
    const page = await doc.getPage(Number(canvas.dataset.page));
    if (gen !== _visorGen) return;
    const vp = page.getViewport({ scale: _visorZoom * dpr, rotation: (page.rotate + _visorRotDeg) % 360 });
    canvas.width  = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    const tarea = page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport: vp });
    _visorTareas.add(tarea);
    await tarea.promise.catch(() => {});
    _visorTareas.delete(tarea);
  } catch (e) { /* documento cerrado o cancelado */ }
}

async function rotarVisorDoc() {
  if (_visorIsPdf) {
    _visorRotDeg = (_visorRotDeg + 90) % 360;
    const loading = document.getElementById('visor-loading');
    loading.classList.add('active');
    await _visorRenderPaginas();
    loading.classList.remove('active');
  } else {
    _visorImgDeg = (_visorImgDeg + 90) % 360;
    const imgEl = document.getElementById('visor-doc-img');
    if (imgEl) imgEl.style.transform = `rotate(${_visorImgDeg}deg)`;
  }
}

async function visorZoom(delta) {
  _visorZoom = Math.max(0.25, Math.min(4, _visorZoom + delta));
  const zoomLabel = document.getElementById('visor-zoom-label');
  if (zoomLabel) zoomLabel.textContent = Math.round(_visorZoom * 100) + '%';
  if (!_visorIsPdf || !_visorPdfDoc) return;
  const loading = document.getElementById('visor-loading');
  loading.classList.add('active');
  await _visorRenderPaginas();
  loading.classList.remove('active');
}

function cerrarVisorDoc() {
  const modal   = document.getElementById('modal-visor-doc');
  const pdfCont = document.getElementById('visor-pdf-container');
  const imgEl   = document.getElementById('visor-doc-img');
  const loading = document.getElementById('visor-loading');
  modal.classList.remove('visible');
  _visorLiberar();
  pdfCont.classList.remove('active');
  imgEl.classList.remove('active');
  imgEl.removeAttribute('src');
  imgEl.style.transform = 'none';
  loading.classList.remove('active');
  _visorRotDeg = 0;
  _visorZoom   = 1.0;
  _visorImgDeg = 0;
}

function imprimirVisorDoc() {
  if (_visorIsPdf) {
    // Abrir en nueva pestaña para imprimir (el navegador tiene su propio diálogo)
    const win = window.open(_visorPrintUrl, '_blank');
    win && win.addEventListener('load', () => { try { win.print(); } catch(e) {} });
  } else {
    const imgEl = document.getElementById('visor-doc-img');
    if (imgEl && imgEl.src) {
      const w = window.open(imgEl.src, '_blank');
      w && w.addEventListener('load', () => w.print());
    }
  }
}

// ── EDITAR SEGURO DESDE ADMIN PANEL ──────────────────────────────────────────
function editarSeguro(gi, vi) {
  const v = GRUPOS[gi].vehiculos[vi];
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10600;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:14px;padding:28px;width:440px;max-width:95vw;max-height:90vh;overflow-y:auto;box-shadow:0 24px 64px rgba(0,0,0,0.4);font-family:Barlow,sans-serif;">
      <div style="font-size:15px;font-weight:900;color:#1a1a2e;margin-bottom:4px;">🛡️ Datos del seguro</div>
      <div style="font-size:12px;color:#8899aa;margin-bottom:18px;">Vehículo: <strong>${esc(v.matricula)}</strong></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">Aseguradora</label>
          <input id="seg-aseguradora" value="${esc(v.seguro_aseguradora||'')}" placeholder="Ej: Mapfre"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;outline:none;">
        </div>
        <div>
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">Tomador</label>
          <input id="seg-nombre" value="${esc(v.seguro_nombre||'')}" placeholder="Nombre del tomador"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;outline:none;">
        </div>
        <div>
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">CIF</label>
          <input id="seg-cif" value="${esc(v.seguro_cif||'')}" placeholder="Ej: A12345678"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;outline:none;">
        </div>
        <div>
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">Nº Póliza</label>
          <input id="seg-poliza" value="${esc(v.seguro_poliza||'')}" placeholder="POL-2024-XXXX"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;outline:none;">
        </div>
        <div>
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">Vencimiento</label>
          <input type="date" id="seg-vencimiento" value="${esc(v.seguro_vencimiento||'')}"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:600;outline:none;">
        </div>
        <div style="grid-column:1/-1">
          <label style="font-size:10px;font-weight:700;color:#556;letter-spacing:1px;text-transform:uppercase;display:block;margin-bottom:4px;">📞 Tel. Asistencia / Grúa</label>
          <input id="seg-tel" type="tel" value="${esc(v.seguro_tel||'')}" placeholder="900 123 456"
            style="width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:14px;font-weight:800;color:#e84545;outline:none;">
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:20px;">
        <button id="seg-cancel" style="padding:9px 18px;background:#f4f5f8;color:#556;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:700;cursor:pointer;">Cancelar</button>
        <button id="seg-guardar" style="padding:9px 20px;background:#3b5bdb;color:white;border:none;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;">💾 Guardar</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#seg-cancel').onclick  = () => overlay.remove();
  overlay.querySelector('#seg-guardar').onclick = () => {
    GRUPOS[gi].vehiculos[vi].seguro_aseguradora = overlay.querySelector('#seg-aseguradora').value.trim();
    GRUPOS[gi].vehiculos[vi].seguro_nombre      = overlay.querySelector('#seg-nombre').value.trim();
    GRUPOS[gi].vehiculos[vi].seguro_cif         = overlay.querySelector('#seg-cif').value.trim().toUpperCase();
    GRUPOS[gi].vehiculos[vi].seguro_poliza      = overlay.querySelector('#seg-poliza').value.trim();
    GRUPOS[gi].vehiculos[vi].seguro_vencimiento = overlay.querySelector('#seg-vencimiento').value.trim();
    GRUPOS[gi].vehiculos[vi].seguro_tel         = overlay.querySelector('#seg-tel').value.trim();
    overlay.remove();
    renderAdminVehiculos(); renderTabla();
    sincronizarVehiculosConSheets();
    mostrarToast('✓ Datos del seguro guardados', 'success');
    registrarAccion('VEHICULO', 'Editar datos seguro', GRUPOS[gi].vehiculos[vi].matricula);
  };
}

