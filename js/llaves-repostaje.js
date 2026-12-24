// Límites del importe de un ticket de gasoil: menos de 5 € es que no se repostó (para eso está
// «Devolver sin repostar») y más de 1.200 € es un error al escribirlo (el depósito más grande de
// la flota, el del 0497 DFK, no llega a 1.000 €).
const IMPORTE_TICKET_MIN = 5, IMPORTE_TICKET_MAX = 1200;
/** '' si el importe vale; si no, lo que hay que decir. */
function importeTicketError(v, manual) {
  const n = parseFloat(String(v ?? '').trim().replace(',', '.'));
  if (String(v ?? '').trim() === '' || isNaN(n)) return 'El importe del ticket es obligatorio';
  if (n < IMPORTE_TICKET_MIN) return manual ? 'El importe no puede ser menor de 5 €. Si no se repostó, no hace falta apuntarlo.'
    : 'El importe no puede ser menor de 5 €. Si no ha repostado, usa «Devolver sin repostar».';
  if (n > IMPORTE_TICKET_MAX) return `El importe no puede ser de más de 1.200 €. Revisa que esté bien escrito (por ejemplo, 145,30).`;
  return '';
}

// ════════════════════════════════════════════════════════════════════════════
// RECIBIR LLAVES
// ════════════════════════════════════════════════════════════════════════════
function abrirModalRecibirLlaves() {
  if (!usuarioActual) {
    mostrarToast('Debes iniciar sesión para recibir llaves', 'error');
    return;
  }
  document.getElementById('modal-recibir-llaves').classList.add('open');
  renderListaRecibirLlaves();
}

function cerrarModalRecibirLlaves() {
  document.getElementById('modal-recibir-llaves').classList.remove('open');
}

function renderListaRecibirLlaves() {
  const lista = document.getElementById('recibir-llaves-lista');

  // Vehículos con operario asignado y sin resp_recibe aún
  const pendientes = [];
  gruposVisibles().forEach(g => g.vehiculos.forEach(v => {
    const d = getDato(v.matricula);
    if (d.operario && d.operario.trim() && !(d.resp_recibe && d.resp_recibe.trim())) {
      pendientes.push({ v, d });
    }
  }));

  if (!pendientes.length) {
    lista.innerHTML = `
      <div style="text-align:center;padding:50px 20px;color:#8899aa">
        <div style="font-size:36px;margin-bottom:12px">✅</div>
        <div style="font-size:15px;font-weight:800;color:#1a1a2e">Todo recibido</div>
        <div style="font-size:12px;margin-top:6px">No hay vehículos pendientes de recibir llaves en este turno.</div>
      </div>`;
    return;
  }

  lista.innerHTML = pendientes.map(({ v, d }) => `
    <div style="display:flex;align-items:center;gap:12px;background:#f7f8fa;border:1.5px solid #dde1e8;border-radius:10px;padding:12px 14px;" id="rl-row-${CSS.escape(v.matricula)}">
      <div style="flex:1;min-width:0">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
          <span style="font-size:12px;font-weight:800;color:#1a1a2e;background:#e8eaef;border-radius:5px;padding:2px 8px;white-space:nowrap">${esc(v.matricula)}</span>
          <span style="font-size:10px;color:#8899aa;font-weight:700">${esc(v.tipo)}</span>
        </div>
        <div style="font-size:12px;color:#334;font-weight:700">👤 ${esc(d.operario)}</div>
        <div style="font-size:10px;color:#8899aa;margin-top:2px">Entregado por: <strong>${esc(d.resp_entrega||'—')}</strong></div>
      </div>
      <button onclick="confirmarRecibirLlave('${esc(v.matricula)}')"
        style="flex-shrink:0;padding:9px 18px;background:#1a3a2a;color:#4ade80;border:1.5px solid #2a5a3a;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:all .15s;white-space:nowrap"
        onmouseover="this.style.background='#15532e';this.style.color='#86efac'"
        onmouseout="this.style.background='#1a3a2a';this.style.color='#4ade80'">
        ✓ Recibir llave
      </button>
    </div>`).join('');
}

function pedirConfirmacionRecibirLlave(matricula) {
  const modal = document.getElementById('modal-confirmar-recibir-llaves');
  const label = document.getElementById('confirmar-recibir-matricula');
  const btn   = document.getElementById('btn-confirmar-recibir-ok');
  if (label) label.textContent = matricula;
  if (btn)   btn.onclick = () => {
    modal.classList.remove('open');
    confirmarRecibirLlave(matricula);
  };
  if (modal) modal.classList.add('open');
}

async function confirmarRecibirLlave(matricula) {
  if (!usuarioActual) return;

  // Mostrar modal de confirmando recepción
  const modalConf = document.getElementById('modal-confirmando-recepcion');
  const matLabel  = document.getElementById('confirmando-recepcion-matricula');
  if (matLabel) matLabel.textContent = matricula;
  if (modalConf) modalConf.classList.add('open');

  const ahora = new Date();
  const horaStr = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const valorRecibe = usuarioActual.nombre || usuarioActual.numUsuario;

  // Guardar en datos locales
  setDato(matricula, 'resp_recibe', valorRecibe);
  setDato(matricula, 'hora_devolucion', horaStr); // hora de devolución

  // Actualizar la fila del modal visualmente (eliminarla de pendientes)
  const rowId = 'rl-row-' + CSS.escape(matricula);
  const rowEl = document.getElementById(rowId);
  if (rowEl) {
    rowEl.style.opacity = '0.4';
    rowEl.style.pointerEvents = 'none';
    rowEl.querySelector('button').textContent = '✓ Recibido';
    rowEl.style.borderColor = '#2ecc71';
    rowEl.style.background = '#f0fff4';
  }

  // Guardar inmediatamente en Sheets
  await guardarTodo();

  // Cerrar modal de confirmando y mostrar resultado
  if (modalConf) modalConf.classList.remove('open');

  mostrarToast(`✓ Llaves de ${matricula} recibidas — ${horaStr}`, 'success');
  renderTabla(); // reflejar resp_recibe en la tabla principal

  // Después de un momento, re-renderizar lista para quitar el vehículo
  setTimeout(() => renderListaRecibirLlaves(), 600);
}

// ════════════════════════════════════════════════════════════════════════════
// REPOSTAJE
// ════════════════════════════════════════════════════════════════════════════

// Devuelve una lista plana { matricula, tipo } de todos los vehículos de la flota
function listaMatriculasRepostaje() {
  const lista = [];
  gruposVisibles().forEach(g => g.vehiculos.forEach(v => lista.push({ matricula: v.matricula, tipo: v.tipo })));
  return lista;
}

// Abre el modal de repostaje preseleccionando la matrícula indicada
function abrirModalRepostajeConMat(matricula) {
  abrirModalRepostaje();
  const sel = document.getElementById('repo-matricula');
  if (sel) { sel.value = matricula; onCambioMatriculaRepostaje(); }
}

// ── Dropdown operarios para el campo chofer del modal de repostaje ────────────
let _repoDropdownAbierto = false;
let _repoDropdownInput   = null;

function abrirBuscadorOperarioRepo(input) {
  _repoDropdownInput = input;
  _repoDropdownAbierto = true;
  filtrarBuscadorOperarioRepo(input);
}

function filtrarBuscadorOperarioRepo(input) {
  const q = (input.value || '').trim().toUpperCase();
  const dd = document.getElementById('operario-dropdown-repo');
  if (!dd) return;
  const lista = CONDUCTORES.filter(c =>
    !q ||
    c.nombre.toUpperCase().includes(q) ||
    (c.dni||'').toUpperCase().includes(q) ||
    String(c.numUsuario||'').includes(q)
  );
  const list = dd.querySelector('.operario-dropdown-list');
  list.innerHTML = lista.length
    ? lista.map(c => `<div class="operario-dropdown-item" onmousedown="seleccionarConductorRepo('${esc(c.nombre)}')">
        <span class="operario-item-nombre">${esc(c.nombre)}</span>
        <span class="operario-item-meta">${esc(c.sociedad||'')} · DNI ${esc(c.dni)} · Nº ${esc(String(c.numUsuario))}</span>
      </div>`).join('')
    : '<div class="operario-dropdown-empty">Sin resultados</div>';
  // Posicionar el dropdown: abajo si hay espacio, si no, arriba
  const rect = input.getBoundingClientRect();
  const ddH2 = 260;
  const spaceBelow2 = window.innerHeight - rect.bottom - 4;
  const spaceAbove2 = rect.top - 4;
  if (spaceBelow2 >= ddH2 || spaceBelow2 >= spaceAbove2) {
    dd.style.top    = (rect.bottom + 4) + 'px';
    dd.style.bottom = 'auto';
  } else {
    dd.style.top    = 'auto';
    dd.style.bottom = (window.innerHeight - rect.top + 4) + 'px';
  }
  dd.style.left   = rect.left + 'px';
  dd.style.width  = Math.max(280, rect.width) + 'px';
  dd.classList.add('open');
}

function seleccionarConductorRepo(nombre) {
  const input = document.getElementById('repo-chofer');
  if (input) input.value = nombre;
  const dd = document.getElementById('operario-dropdown-repo');
  if (dd) dd.classList.remove('open');
  _repoDropdownAbierto = false;
}

document.addEventListener('click', (e) => {
  if (!_repoDropdownAbierto) return;
  const dd = document.getElementById('operario-dropdown-repo');
  const input = document.getElementById('repo-chofer');
  if (dd && !dd.contains(e.target) && e.target !== input) {
    dd.classList.remove('open');
    _repoDropdownAbierto = false;
  }
});

// ── Selector de nivel GASOIL ──────────────────────────────────────────────────
function abrirSelectorGasoil(event) {
  event.stopPropagation();
  const dd = document.getElementById('dropdown-gasoil');
  const ddA = document.getElementById('dropdown-adblue');
  if (ddA) ddA.style.display = 'none';
  if (!dd) return;
  if (dd.style.display === 'block') { dd.style.display = 'none'; return; }
  const rect = event.currentTarget.getBoundingClientRect();
  dd.style.top  = (rect.bottom + 6) + 'px';
  dd.style.left = rect.left + 'px';
  dd.style.display = 'block';
}

function setGasoil(pct) {
  document.getElementById('dropdown-gasoil').style.display = 'none';
  document.getElementById('repo-gasoil-antes').value = pct;

  // Actualizar aguja del velocímetro
  const needle = document.getElementById('needle-gasoil');
  const arcFill = document.getElementById('arc-fill-gasoil');
  const pctLabel = document.getElementById('pct-gasoil');

  if (needle) {
    // La aguja parte apuntando a la izquierda (E), 0%=0deg, 100%=180deg
    const deg = (pct / 100) * 180;
    needle.style.transform = 'rotate(' + deg + 'deg)';
  }

  if (arcFill) {
    // Con pathLength=100, stroke-dasharray trabaja directamente en %
    let color = '#ef4444';
    if (pct >= 50) color = '#22c55e';
    else if (pct >= 25) color = '#f97316';
    arcFill.setAttribute('stroke-dasharray', pct + ' ' + (100 - pct));
    arcFill.setAttribute('stroke', color);
    arcFill.style.opacity = '1';
  }

  if (pctLabel) pctLabel.textContent = pct + '%';
}

/**
 * Pone la casilla «Sin AdBlue» según la ficha del vehículo. No lleva: marcada y fija. Lleva: no
 * sale. Sin indicar en la ficha: se marca a mano, como siempre.
 */
function adblueSegunFicha(matricula, idCasilla, alCambiar) {
  const v = _getVehiculo(matricula), a = v ? v.adblue : null, chk = document.getElementById(idCasilla);
  chk.checked = a === false;
  chk.disabled = a === false;
  chk.closest('label').style.display = a === true ? 'none' : 'flex';
  chk.closest('label').title = a === false ? 'Según su ficha, este vehículo no lleva AdBlue' : 'Marcar si el vehículo no tiene depósito de AdBlue';
  alCambiar(chk.checked);
}

function toggleSinAdblue(sinAdblue) {
  const gauge = document.getElementById('wrap-adblue-gauge');
  const badge = document.getElementById('wrap-sin-adblue');
  const hidden = document.getElementById('repo-adblue-antes');
  const dd = document.getElementById('dropdown-adblue');
  if (sinAdblue) {
    gauge.style.display = 'none';
    badge.style.display = 'flex';
    dd.style.display = 'none';
    hidden.value = 'N/A';
  } else {
    gauge.style.display = 'block';
    badge.style.display = 'none';
    hidden.value = '';
  }
}
  
// ── Selector de nivel ADBLUE ──────────────────────────────────────────────────
function abrirSelectorAdblue(event) {
  event.stopPropagation();
  const dd = document.getElementById('dropdown-adblue');
  const ddG = document.getElementById('dropdown-gasoil');
  if (ddG) ddG.style.display = 'none';
  if (!dd) return;
  if (dd.style.display === 'block') { dd.style.display = 'none'; return; }
  const rect = event.currentTarget.getBoundingClientRect();
  dd.style.top  = (rect.bottom + 6) + 'px';
  dd.style.left = rect.left + 'px';
  dd.style.display = 'block';
}

function setAdblue(pct) {
  document.getElementById('dropdown-adblue').style.display = 'none';
  document.getElementById('repo-adblue-antes').value = pct;

  // Actualizar barra horizontal
  const fill = document.getElementById('fill-adblue');
  const pctLabel = document.getElementById('pct-adblue');

  if (fill) {
    // Barra: x=12, ancho máximo=96
    const w = (pct / 100) * 96;
    fill.setAttribute('width', w);
  }

  if (pctLabel) pctLabel.textContent = pct > 0 ? pct + '%' : '—';
}

// Cerrar dropdowns al hacer clic fuera
document.addEventListener('click', function() {
  const ddG = document.getElementById('dropdown-gasoil');
  const ddA = document.getElementById('dropdown-adblue');
  const ddDG = document.getElementById('dropdown-dev-gasoil');
  const ddDA = document.getElementById('dropdown-dev-adblue');
  if (ddG)  ddG.style.display  = 'none';
  if (ddA)  ddA.style.display  = 'none';
  if (ddDG) ddDG.style.display = 'none';
  if (ddDA) ddDA.style.display = 'none';
});

function abrirModalRepostaje() {
  if (!usuarioActual) {
    mostrarToast('Debes iniciar sesión para registrar un repostaje', 'error');
    return;
  }

  // El campo matrícula es de solo lectura, se rellena en abrirModalRepostajeConMat()
  document.getElementById('repo-matricula').value = '';

  // Fecha y hora automáticas
  const ahora = new Date();
  const fecha = fechaActual || (ahora.getFullYear() + '-' + String(ahora.getMonth()+1).padStart(2,'0') + '-' + String(ahora.getDate()).padStart(2,'0'));
  const hora  = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  // Mostrar fecha en formato DD-MM-AAAA
  const fechaDisplay = fecha ? fecha.split('-').reverse().join('-') : fecha;

  // Actualizar pills de cabecera
  const pillFecha = document.getElementById('repo-pill-fecha');
  const pillTurno = document.getElementById('repo-pill-turno');
  const pillHora  = document.getElementById('repo-pill-hora');
  if (pillFecha) pillFecha.textContent = '📅 ' + fechaDisplay;
  if (pillHora)  pillHora.textContent  = '🕐 ' + hora;
  if (pillTurno) {
    const esMañana = turnoActual === 'MANANA';
    pillTurno.textContent = '● ' + (esMañana ? 'Mañana' : 'Tarde');
    pillTurno.style.background    = esMañana ? '#fffbeb' : '#fff5f0';
    pillTurno.style.borderColor   = esMañana ? '#fde68a' : '#fecaca';
    pillTurno.style.color         = esMañana ? '#92600a' : '#9a3412';
  }

  // Valores por defecto
  document.getElementById('repo-tarjeta').value = ''; document.getElementById('repo-tarjeta').style.color = '#b0bac8';
  textosRepostaje();
  document.getElementById('repo-km').value            = '';
  document.getElementById('repo-gasoil-antes').value   = '';
  document.getElementById('repo-adblue-antes').value   = '';

  // Resetear visualmente el velocímetro gasoil
  const needle = document.getElementById('needle-gasoil');
  const arcFill = document.getElementById('arc-fill-gasoil');
  const pctGasoil = document.getElementById('pct-gasoil');
  if (needle)   { needle.style.transform = 'rotate(-90deg)'; }
  if (arcFill)  { arcFill.setAttribute('stroke-dasharray', '0 100'); arcFill.setAttribute('stroke', '#dde1ea'); arcFill.style.opacity = '0'; }
  if (pctGasoil){ pctGasoil.textContent = '—'; }

  // Resetear visualmente la barra adblue
  const fillAdblue = document.getElementById('fill-adblue');
  const pctAdblue  = document.getElementById('pct-adblue');
  if (fillAdblue) fillAdblue.setAttribute('width', '0');
  if (pctAdblue)  pctAdblue.textContent = '—';
  // Resetear checkbox "Sin AdBlue"
  const chkSinAdblue = document.getElementById('chk-sin-adblue');
  if (chkSinAdblue) chkSinAdblue.checked = false;
  const wrapGauge = document.getElementById('wrap-adblue-gauge');
  const wrapBadge = document.getElementById('wrap-sin-adblue');
  if (wrapGauge) wrapGauge.style.display = 'block';
  if (wrapBadge) wrapBadge.style.display = 'none';
  document.getElementById('repo-chofer').value         = '';

  // Resetear botón por si quedó en estado de carga
  const btnEnviar = document.getElementById('btn-enviar-repostaje');
  if (btnEnviar) { btnEnviar.disabled = false; btnEnviar.textContent = '⛽ Entregar tarjeta y registrar'; }

  onCambioMatriculaRepostaje();

  document.getElementById('modal-registrar-repostaje').classList.add('open');
}

function cerrarModalRepostaje() {
  document.getElementById('modal-registrar-repostaje').classList.remove('open');
}

// Al elegir la matrícula, autocompleta el chofer si ya hay un conductor asignado en el cuadrante
function onCambioMatriculaRepostaje() {
  const matricula = document.getElementById('repo-matricula').value;
  const choferInput = document.getElementById('repo-chofer');
  adblueSegunFicha(matricula, 'chk-sin-adblue', toggleSinAdblue);
  if (!matricula) return;
  const d = getDato(matricula);
  if (d && d.operario && d.operario.trim() && !choferInput.value.trim()) {
    choferInput.value = d.operario;
  }
}

// Fuerza a que el campo de kilometraje solo admita dígitos (sin puntos, comas ni otros caracteres)
// para evitar que se interprete un punto de miles como decimal.
function soloDigitosKm(input) {
  const limpio = input.value.replace(/[^0-9]/g, '');
  if (limpio !== input.value) input.value = limpio;
}

// Resalta en rojo un campo de kilometraje cuando el backend rechaza el valor introducido
// (kilometraje menor al último registrado, o salto de más de 800 km respecto al anterior)
function resaltarCampoErrorKm(id) {
  const input = document.getElementById(id);
  if (!input) return;
  input.style.borderColor = '#e84545';
  input.style.boxShadow = '0 0 0 3px rgba(232,69,69,0.15)';
  input.focus();
  input.select();
  setTimeout(() => { input.style.borderColor = '#dde1ea'; input.style.boxShadow = 'none'; }, 2500);
}

// Modal centrado (no toast) para avisar de un kilometraje no válido
function mostrarModalErrorKm(mensaje) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:6000;display:flex;align-items:center;justify-content:center;';
  modal.innerHTML = `
    <div style="background:white;border-radius:16px;padding:34px 30px;width:380px;max-width:92vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:44px;margin-bottom:14px;">⚠️</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:10px;">Kilometraje no válido</div>
      <div style="font-size:13px;color:#5a6478;line-height:1.6;margin-bottom:24px;">${esc(mensaje)}</div>
      <button id="btn-cerrar-modal-km" style="background:#e84545;color:#fff;border:none;border-radius:10px;padding:11px 30px;font-size:13px;font-weight:800;font-family:Barlow,sans-serif;cursor:pointer;">Entendido</button>
    </div>`;
  document.body.appendChild(modal);
  const cerrar = () => { if (document.body.contains(modal)) document.body.removeChild(modal); };
  modal.querySelector('#btn-cerrar-modal-km').addEventListener('click', cerrar);
  // Un clic fuera NO cierra la ventana: solo la ✕ o su botón de cerrar.
}

/** Con EFECTIVO no se entrega ninguna tarjeta: cambian los textos de la ventana. */
function textosRepostaje() {
  const ef = esEfectivo(document.getElementById('repo-tarjeta').value);
  document.getElementById('repo-sub').textContent = (ef ? 'Repostaje en EFECTIVO, sin tarjeta' : 'Entrega de tarjeta GASOIL') + ' — rellena los datos antes de repostar';
  document.getElementById('btn-enviar-repostaje').textContent = ef ? '⛽ Registrar en efectivo' : '⛽ Entregar tarjeta y registrar';
}

async function enviarRegistroRepostaje() {
  if (!usuarioActual) return;

  const matricula     = document.getElementById('repo-matricula').value;
  const chofer        = document.getElementById('repo-chofer').value.trim();
  const km            = document.getElementById('repo-km').value.trim();
  const tarjeta       = document.getElementById('repo-tarjeta').value;
  const gasoilAntes   = document.getElementById('repo-gasoil-antes').value;
  const adblueAntes   = document.getElementById('repo-adblue-antes').value;

  if (!matricula)   { mostrarToast('Selecciona la matrícula', 'error'); return; }
  if (!tarjeta)     { const sel = document.getElementById('repo-tarjeta'); sel.style.borderColor='#e84545'; sel.style.boxShadow='0 0 0 3px rgba(232,69,69,0.15)'; mostrarToast('Selecciona el número de tarjeta o EFECTIVO', 'error'); sel.focus(); setTimeout(()=>{sel.style.borderColor='#dde1ea';sel.style.boxShadow='none';},2500); return; }
  if (!chofer)      { mostrarToast('Indica el usuario/chofer', 'error'); return; }
  if (km === '')    { mostrarToast('Indica el kilometraje', 'error'); return; }
  if (gasoilAntes === '' || adblueAntes === '') {
    mostrarToast('Indica los depósitos antes de repostar', 'error');
    return;
  }

  const ahora = new Date();
  const fecha = fechaActual || (ahora.getFullYear() + '-' + String(ahora.getMonth()+1).padStart(2,'0') + '-' + String(ahora.getDate()).padStart(2,'0'));
  const hora  = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  const repostaje = {
    fecha,
    matricula,
    usuario_chofer:  chofer,
    kilometraje:     km,
    num_tarjeta:     tarjeta,
    hora_entrega:    hora,
    gasoil_antes:    gasoilAntes,
    adblue_antes:    adblueAntes,
    resp_entrega:    usuarioActual.nombre || usuarioActual.numUsuario,
  };

  const btn = document.getElementById('btn-enviar-repostaje');
  const txtOriginal = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }

  // Modal de progreso (igual que incidencias)
  const modalProgreso = document.createElement('div');
  modalProgreso.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  modalProgreso.innerHTML = `
    <div style="background:white;border-radius:16px;padding:36px 32px;width:360px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:44px;margin-bottom:14px;">⛽</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">Registrando repostaje</div>
      <div id="modal-progreso-msg" style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:22px;">Guardando en el sistema…<br>Por favor, espere un momento.</div>
      <div style="display:flex;justify-content:center;gap:7px;align-items:center;">
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.2s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.4s"></div>
      </div>
    </div>`;
  document.body.appendChild(modalProgreso);

  try {
    const resp = await fetch(API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ accion: 'registrarRepostaje', repostaje }),
      redirect: 'follow'
    });
    const json = await resp.json();
    if (json.ok) {
      cerrarModalRepostaje();
      // Escribir num_tarjeta en el cuadrante para que se guarde en la hoja Registros
      setDato(matricula, 'num_tarjeta', tarjeta);
      programarGuardado();
      // Actualizar badge en el cuadrante — mantener modal hasta que todo esté listo
      const msgEl = document.getElementById('modal-progreso-msg');
      if (msgEl) msgEl.innerHTML = 'Sincronizando repostajes…<br>Un momento.';
      await sincronizarRepostajesPendientes();
      await sincronizarRepostajesFecha();
      if (msgEl) msgEl.innerHTML = 'Actualizando cuadrante…';
      renderTabla();
      document.body.removeChild(modalProgreso);
      registrarAccion('REPOSTAJE', esEfectivo(tarjeta) ? 'Registrar repostaje en efectivo' : 'Registrar repostaje (entrega tarjeta)', `${matricula} · ${tarjetaTxt(tarjeta)} · km ${km}`);
      mostrarToast(`⛽ ${esEfectivo(tarjeta) ? 'Repostaje en efectivo registrado' : 'Tarjeta GASOIL entregada'} para ${matricula} — ${hora}`, 'success');
    } else {
      document.body.removeChild(modalProgreso);
      if ((json.error||'').toLowerCase().includes('kilometraje')) {
        resaltarCampoErrorKm('repo-km');
        mostrarModalErrorKm(json.error);
      } else {
        mostrarToast('⚠️ No se pudo registrar el repostaje: ' + (json.error||'error'), 'error');
      }
    }
  } catch (e) {
    if (document.body.contains(modalProgreso)) document.body.removeChild(modalProgreso);
    mostrarToast('⚠️ Error de conexión al registrar el repostaje', 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = txtOriginal; }
  }
}

function abrirModalRepostajesPendientes() {
  if (!usuarioActual) {
    mostrarToast('Debes iniciar sesión para ver los repostajes pendientes', 'error');
    return;
  }
  document.getElementById('modal-repostajes-pendientes').classList.add('open');
  cargarRepostajesPendientes();
}

function cerrarModalRepostajesPendientes() {
  document.getElementById('modal-repostajes-pendientes').classList.remove('open');
}

async function cargarRepostajesPendientes() {
  const lista = document.getElementById('repostajes-pendientes-lista');
  lista.innerHTML = `<div class="cargando-linea" style="text-align:center;padding:40px;color:#8899aa;font-size:13px">⏳ Cargando datos un momento por favor…</div>`;
  try {
    const resp = await fetch(API_URL + '?accion=cargarRepostajesPendientes&_t=' + Date.now(), { redirect: 'follow', cache: 'no-store' });
    const json = await resp.json();
    renderListaRepostajesPendientes((json.ok ? (json.filas||[]) : []).filter(f => puedeVerVehiculo(f.matricula)));
  } catch (e) {
    lista.innerHTML = `<div style="text-align:center;padding:40px;color:#e84545;font-size:13px">⚠️ Error al cargar los repostajes pendientes</div>`;
  }
}

function renderListaRepostajesPendientes(filas) {
  const lista = document.getElementById('repostajes-pendientes-lista');

  if (!filas.length) {
    lista.innerHTML = `
      <div style="text-align:center;padding:50px 20px;color:#8899aa">
        <div style="font-size:36px;margin-bottom:12px">✅</div>
        <div style="font-size:15px;font-weight:800;color:#1a1a2e">Sin repostajes pendientes</div>
        <div style="font-size:12px;margin-top:6px">Todas las tarjetas GASOIL han sido devueltas.</div>
      </div>`;
    return;
  }

  lista.innerHTML = filas.map(f => `
    <div class="repo-pend-row" id="rp-row-${esc(f.id)}" data-gasoil-antes="${esc(f.gasoil_antes)}" data-adblue-antes="${esc(f.adblue_antes)}" data-matricula="${esc(f.matricula)}" data-tarjeta="${esc(f.num_tarjeta)}">
      <div class="repo-pend-info">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
          <span style="font-size:12px;font-weight:800;color:#1a1a2e;background:#e8eaef;border-radius:5px;padding:2px 8px;white-space:nowrap">${esc(f.matricula)}</span>
          <span style="font-size:10px;color:#8899aa;font-weight:700">🪪 ${esc(f.num_tarjeta)}</span>
          <span style="font-size:10px;color:#8899aa;font-weight:700">🛣️ ${esc(f.kilometraje)} km</span>
        </div>
        <div style="font-size:12px;color:#334;font-weight:700">👤 ${esc(f.usuario_chofer)}</div>
        <div style="font-size:10px;color:#8899aa;margin-top:2px">
          ${esEfectivo(f.num_tarjeta) ? 'Registrado' : 'Entregada'} por <strong>${esc(f.resp_entrega||'—')}</strong> a las <strong>${esc(f.hora_entrega||'—')}</strong>
          &nbsp;·&nbsp; Antes: ⛽ ${esc(f.gasoil_antes)}% &nbsp; 🧪 AdBlue ${esc(f.adblue_antes)}%
        </div>
      </div>
      <div class="repo-pend-inputs">
        <div class="repo-field">
          <label>Gasoil después (%)</label>
          <input type="number" min="0" max="100" placeholder="0-100" id="rp-gasoil-${esc(f.id)}">
        </div>
        <div class="repo-field">
          <label>AdBlue después (%)</label>
          <input type="number" min="0" max="100" placeholder="0-100" id="rp-adblue-${esc(f.id)}">
        </div>
        <div class="repo-field">
          <label>Referencia ticket <span style="color:#e84545">*</span></label>
          <input type="text" placeholder="Nº de ticket" id="rp-ticket-ref-${esc(f.id)}">
        </div>
        <div class="repo-field">
          <label>Importe € <span style="color:#e84545">*</span></label>
          <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" id="rp-ticket-importe-${esc(f.id)}">
        </div>
        <button type="button" onclick="devolverSinRepostarFila('${esc(f.id)}')" title="Vuelve sin haber repostado"
          style="padding:8px 12px;background:white;color:#b45309;border:1.5px solid #f59e0b;border-radius:8px;font-family:Barlow,sans-serif;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;">🚫 Sin repostar</button>
        <button class="btn-confirmar-repo" onclick="confirmarDevolucionRepostaje('${esc(f.id)}','${esc(f.matricula)}')">✓ ${esEfectivo(f.num_tarjeta) ? 'Confirmar repostaje' : 'Confirmar devolución'}</button>
      </div>
    </div>`).join('');
}

// Tras resolver una incidencia: si el servidor quitó el bloqueo del vehículo,
// reflejarlo ya en el cuadrante sin esperar a recargar.
function _aplicarDesbloqueoTrasResolver(json, matricula) {
  if (!json || !json.vehiculoDesbloqueado) return false;
  GRUPOS.forEach(g => g.vehiculos.forEach(v => {
    if (v.matricula === matricula) { v.bloqueado = false; v.motivo_bloqueo = ''; v.bloqueado_por = ''; v.fecha_bloqueo = ''; }
  }));
  if (typeof renderTabla === 'function') renderTabla();
  if (typeof renderAdminVehiculos === 'function') { try { renderAdminVehiculos(); renderAdminStats(); } catch (e) {} }
  if (typeof mantCargarResumen === 'function') mantCargarResumen();
  return true;
}

// ── MODAL: INCIDENCIAS ACTIVAS ───────────────────────────────────────────
async function actualizarBotonIncidenciasPendientes() {
  if (!API_URL || !usuarioActual) return;
  const btn = document.getElementById('btn-incidencias-pendientes');
  if (!btn) return;
  try {
    const resp = await fetch(`${API_URL}?accion=cargarIncidencias&_t=${Date.now()}`, { redirect: 'follow', cache: 'no-store' });
    const json = await resp.json();
    const pendientes = (json.ok ? (json.filas||[]) : []).filter(f => (f.estado||'').toUpperCase() !== 'COMPLETADO' && puedeVerVehiculo(f.matricula));
    if (pendientes.length > 0) {
      btn.classList.add('btn-incidencias-alerta');
      btn.textContent = `⚠️ ${pendientes.length} incidencia${pendientes.length === 1 ? '' : 's'} activa${pendientes.length === 1 ? '' : 's'}`;
    } else {
      btn.classList.remove('btn-incidencias-alerta');
      btn.textContent = '✅ Sin incidencias activas';
    }
  } catch(e) { /* si falla, se deja el último estado conocido */ }
}

let incidPendModalState = { verResueltas: false };

function abrirModalIncidenciasPendientes() {
  if (!usuarioActual) {
    mostrarToast('Debes iniciar sesión para ver las incidencias activas', 'error');
    return;
  }
  incidPendModalState.verResueltas = false;
  const btnToggle = document.getElementById('btn-toggle-incid-resueltas');
  if (btnToggle) {
    btnToggle.textContent = '📋 Ver incidencias resueltas';
    btnToggle.style.background = '#eafaf1';
    btnToggle.style.color = '#1a6635';
    btnToggle.style.borderColor = '#a9dfbf';
  }
  const fMat = document.getElementById('incid-pend-filtro-matricula');
  const fDesde = document.getElementById('incid-pend-filtro-desde');
  const fHasta = document.getElementById('incid-pend-filtro-hasta');
  if (fMat) fMat.value = '';
  if (fDesde) fDesde.value = '';
  if (fHasta) fHasta.value = '';
  const subt = document.getElementById('incid-pend-subtitulo');
  if (subt) subt.textContent = 'Incidencias de flota que aún no se han resuelto';
  document.getElementById('modal-incidencias-pendientes').classList.add('open');
  cargarIncidenciasPendientesModal();
}

function cerrarModalIncidenciasPendientes() {
  document.getElementById('modal-incidencias-pendientes').classList.remove('open');
}

function limpiarFiltroIncidenciasPendientesModal() {
  const fMat = document.getElementById('incid-pend-filtro-matricula');
  const fDesde = document.getElementById('incid-pend-filtro-desde');
  const fHasta = document.getElementById('incid-pend-filtro-hasta');
  if (fMat) fMat.value = '';
  if (fDesde) fDesde.value = '';
  if (fHasta) fHasta.value = '';
  cargarIncidenciasPendientesModal();
}

function toggleIncidenciasResueltasModal() {
  incidPendModalState.verResueltas = !incidPendModalState.verResueltas;
  const btn = document.getElementById('btn-toggle-incid-resueltas');
  if (btn) {
    if (incidPendModalState.verResueltas) {
      btn.textContent = '⬅ Ver activas';
      btn.style.background = '#eef0f5';
      btn.style.color = '#1a1a2e';
      btn.style.borderColor = '#d5d9e2';
    } else {
      btn.textContent = '📋 Ver incidencias resueltas';
      btn.style.background = '#eafaf1';
      btn.style.color = '#1a6635';
      btn.style.borderColor = '#a9dfbf';
    }
  }
  cargarIncidenciasPendientesModal();
}

let incidPendModalFilas = [];
let incidPendModalAverias = {};

function buscarVehiculoPorMatricula(matricula) {
  if (!matricula || typeof GRUPOS === 'undefined') return null;
  for (const g of GRUPOS) {
    const v = (g.vehiculos || []).find(v => v.matricula === matricula);
    if (v) return v;
  }
  return null;
}

async function cargarIncidenciasPendientesModal() {
  const lista = document.getElementById('incidencias-pendientes-lista');
  lista.innerHTML = `<div class="cargando-linea" style="text-align:center;padding:40px;color:#8899aa;font-size:13px">⏳ Cargando datos un momento por favor…</div>`;

  const matricula = (document.getElementById('incid-pend-filtro-matricula')?.value || '').trim();
  const desde     = document.getElementById('incid-pend-filtro-desde')?.value || '';
  const hasta     = document.getElementById('incid-pend-filtro-hasta')?.value || '';

  try {
    let url = `${API_URL}?accion=cargarIncidencias&_t=${Date.now()}`;
    if (desde)     url += `&desde=${encodeURIComponent(desde)}`;
    if (hasta)     url += `&hasta=${encodeURIComponent(hasta)}`;
    if (matricula) url += `&matricula=${encodeURIComponent(matricula)}`;

    const resp = await fetch(url, { redirect: 'follow', cache: 'no-store' });
    const json = await resp.json();
    // Si se busca una matrícula concreta de otra nave, también sale
    const todas = (json.ok ? (json.filas||[]) : []).filter(f => puedeVerVehiculo(f.matricula) || f.matricula === matricula);
    const filtradas = incidPendModalState.verResueltas
      ? todas.filter(f => (f.estado||'').toUpperCase() === 'COMPLETADO')
      : todas.filter(f => (f.estado||'').toUpperCase() !== 'COMPLETADO');
    // Averías enlazadas (js/mantenimiento.js) para mostrar su estado en cada tarjeta
    let averiasMap = {};
    try {
      if (typeof mantAveriasPorIncidencia === 'function') averiasMap = await mantAveriasPorIncidencia(filtradas.map(f => f.id));
    } catch (e) { /* sin enlace de averías: la lista se muestra igual */ }
    // Fotos de los accidentes (js/mantenimiento.js)
    let fotosMap = {};
    try {
      if (typeof mantFotosPorIncidencia === 'function') fotosMap = await mantFotosPorIncidencia(filtradas.filter(f => f.tipo === 'accidente').map(f => f.id));
    } catch (e) { /* sin fotos: la lista se muestra igual */ }
    // Órdenes de traslado / recogida ya sacadas de los que están en taller (js/talleres.js)
    let ordenesMap = {};
    try {
      if (!incidPendModalState.verResueltas && typeof trasOrdenesSacadas === 'function')
        ordenesMap = await trasOrdenesSacadas(filtradas.filter(f => averiasMap[f.id] && averiasMap[f.id].estado === 'en_taller').map(f => f.matricula));
    } catch (e) { /* sin las órdenes: la lista se muestra igual */ }
    renderListaIncidenciasPendientes(filtradas, incidPendModalState.verResueltas, averiasMap, fotosMap, ordenesMap);
  } catch (e) {
    lista.innerHTML = `<div style="text-align:center;padding:40px;color:#e84545;font-size:13px">⚠️ Error al cargar las incidencias</div>`;
  }
}

/** «PROPIEDAD», «ALQUILER · COVEY»… según la ficha del vehículo ('' si no consta). */
function _incidPropiedad(v) {
  const nota = String((v && v.nota) || '').trim().toUpperCase();
  if (!nota || nota === 'PROPIEDAD') return nota;
  return nota === 'OTRO ALQUILER' ? 'ALQUILER' : `ALQUILER · ${nota}`;
}

/** Imprime el listado de incidencias activas que se está viendo (con el filtro puesto, si lo hay). */
function imprimirIncidenciasActivas() {
  const filas = incidPendModalFilas;
  if (incidPendModalState.verResueltas || !filas.length) return;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const tipos = (typeof MANT_TIPOS_INCID !== 'undefined') ? MANT_TIPOS_INCID : {};
  const fmt = iso => iso ? String(iso).substring(0, 10).split('-').reverse().join('/') : '—';
  const enTaller = f => (incidPendModalAverias[f.id] || {}).estado === 'en_taller';
  const tabla = (titulo, cls, lista) => {
    const taller = cls === 'taller';
    return `<section class="${cls}"><h2>${titulo} <b>${lista.length}</b></h2>${!lista.length ? '<p class="nada">Ninguna</p>' : `
      <table><colgroup><col style="width:15%"><col style="width:9%"><col style="width:13%"><col style="width:10%"><col style="width:9%"><col>${taller ? '<col style="width:16%">' : ''}<col style="width:14%"></colgroup>
      <thead><tr><th>Vehículo</th><th>Nave</th><th>Propiedad</th><th>Fecha</th><th>Tipo</th><th>Descripción</th>${taller ? '<th>Taller asignado</th>' : ''}<th>Registrada por</th></tr></thead>
      <tbody>${lista.map(f => {
        const v = buscarVehiculoPorMatricula(f.matricula);
        const dias = Math.round((hoy - new Date(f.fecha + 'T00:00:00')) / 86400000);
        const tipo = f.tipo && tipos[f.tipo] ? tipos[f.tipo].txt : incidPendModalAverias[f.id] ? 'Avería' : 'Incidencia';
        return `<tr><td><strong>${esc(f.matricula || '—')}</strong>${v && v.tipo ? `<small>${esc(v.tipo)}</small>` : ''}</td>
          <td>${esc((v && _registroGrupoActual(f.matricula)) || '—')}</td><td>${esc(_incidPropiedad(v) || '—')}</td>
          <td><strong>${fmt(f.fecha)}</strong>${isNaN(dias) ? '' : `<small>${dias <= 0 ? 'Hoy' : `Hace ${dias} día${dias === 1 ? '' : 's'}`}</small>`}</td>
          <td>${esc(tipo)}</td><td>${esc(f.descripcion || '—')}</td>
          ${taller ? `<td><strong>${esc(incidPendModalAverias[f.id].taller || 'Sin indicar')}</strong><small>${mantEnTallerDesde(incidPendModalAverias[f.id]).replace(/^(?=.)/, 'Desde el ')}</small></td>` : ''}<td>${esc(f.responsable || '—')}</td></tr>`;
      }).join('')}</tbody></table>`}</section>`;
  };
  const val = id => ((document.getElementById(id) || {}).value || '').trim();
  const filtro = [val('incid-pend-filtro-matricula') && `matrícula «${val('incid-pend-filtro-matricula')}»`,
    val('incid-pend-filtro-desde') && `desde ${fmt(val('incid-pend-filtro-desde'))}`,
    val('incid-pend-filtro-hasta') && `hasta ${fmt(val('incid-pend-filtro-hasta'))}`].filter(Boolean).join(' · ');
  const n = new Date();
  const ahora = `${n.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${n.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Incidencias activas</title>
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 landscape; margin: 10mm; }
      * { box-sizing:border-box; margin:0; padding:0; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
      body { font-family:'Barlow',sans-serif; color:#1a1a2e; font-size:12px; }
      .cab { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #1a1a2e; padding-bottom:10px; margin-bottom:16px; }
      h1 { font-size:21px; font-weight:900; letter-spacing:1.5px; } .cab p { font-size:12px; color:#555; margin-top:3px; font-weight:600; }
      .fecha { text-align:right; font-size:14px; font-weight:700; white-space:nowrap; } .fecha span { display:block; font-size:9px; font-weight:800; color:#777; letter-spacing:1px; text-transform:uppercase; }
      section { margin-bottom:20px; } h2 { font-size:13px; font-weight:900; letter-spacing:.8px; margin-bottom:7px; break-after:avoid; }
      h2 b { border-radius:9px; padding:1px 9px; font-size:12px; }
      .sin h2 { color:#b91c1c; } .sin h2 b { background:#fde2e2; } .taller h2 { color:#92580a; } .taller h2 b { background:#fdecc8; }
      table { width:100%; border-collapse:collapse; table-layout:fixed; } thead { display:table-header-group; } tr { break-inside:avoid; }
      th { background:#1a1a2e; color:#fff; text-align:left; font-size:10px; font-weight:800; letter-spacing:.4px; padding:7px 8px; text-transform:uppercase; }
      td { border-bottom:1px solid #cfd4dd; padding:7px 8px; vertical-align:top; line-height:1.35; overflow-wrap:anywhere; }
      td strong { font-weight:800; } small { display:block; font-size:10.5px; color:#666; font-weight:600; } .nada { color:#777; padding:4px 0; }
    </style></head><body>
      <div class="cab"><div><h1>INCIDENCIAS ACTIVAS</h1><p>${filas.length} incidencia${filas.length === 1 ? '' : 's'}${filtro ? ` · Filtro: ${esc(filtro)}` : ''}</p></div><div class="fecha"><span>Impreso</span>${ahora}</div></div>
      ${tabla('SIN GESTIONAR', 'sin', filas.filter(f => !enTaller(f)))}${tabla('EN REPARACIÓN', 'taller', filas.filter(enTaller))}
    </body></html>`;
  // Iframe oculto, como las demás hojas (evita el bloqueo de ventanas)
  const viejo = document.getElementById('print-incid-frame');
  if (viejo) viejo.remove();
  const frame = document.createElement('iframe');
  frame.id = 'print-incid-frame';
  frame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none;visibility:hidden;';
  frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); };
  frame.srcdoc = html;
  document.body.appendChild(frame);
}

function renderListaIncidenciasPendientes(filas, modoResueltas, averiasMap, fotosMap, ordenesMap) {
  ordenesMap = ordenesMap || {};
  averiasMap = averiasMap || {};
  fotosMap = fotosMap || {};
  const lista = document.getElementById('incidencias-pendientes-lista');
  const subt  = document.getElementById('incid-pend-subtitulo');

  filas.sort((a, b) => (b.timestamp||'').localeCompare(a.timestamp||''));
  incidPendModalFilas = filas;
  incidPendModalAverias = averiasMap;
  const btnImpr = document.getElementById('btn-imprimir-incid');
  if (btnImpr) btnImpr.style.display = modoResueltas || !filas.length ? 'none' : '';
  lista.style.overflowY = 'auto'; // en modo activas cada columna lleva su propio scroll

  if (subt) {
    subt.textContent = modoResueltas
      ? `${filas.length} incidencia${filas.length===1?'':'s'} resuelta${filas.length===1?'':'s'}`
      : `${filas.length} incidencia${filas.length===1?'':'s'} activa${filas.length===1?'':'s'}`;
  }

  if (!filas.length) {
    lista.innerHTML = modoResueltas ? `
      <div style="text-align:center;padding:50px 20px;color:#8899aa">
        <div style="font-size:36px;margin-bottom:12px">📋</div>
        <div style="font-size:15px;font-weight:800;color:#1a1a2e">Sin incidencias resueltas</div>
        <div style="font-size:12px;margin-top:6px">No hay incidencias que coincidan con el filtro.</div>
      </div>` : `
      <div style="text-align:center;padding:50px 20px;color:#8899aa">
        <div style="font-size:36px;margin-bottom:12px">✅</div>
        <div style="font-size:15px;font-weight:800;color:#1a1a2e">Sin incidencias activas</div>
        <div style="font-size:12px;margin-top:6px">No hay incidencias de flota por resolver.</div>
      </div>`;
    return;
  }

  const hoy = new Date(); hoy.setHours(0,0,0,0);

  const tarjetas = filas.map((f, idx) => {
    let fechaLabel = f.fecha || '—';
    try { fechaLabel = new Date(f.fecha + 'T00:00:00').toLocaleDateString('es-ES', { day:'2-digit', month:'2-digit', year:'numeric' }); } catch(e){}

    const vehiculo = buscarVehiculoPorMatricula(f.matricula);
    const tipoPill = vehiculo && vehiculo.tipo
      ? `<span style="background:#eef0f5;color:#556;border-radius:6px;padding:2px 9px;font-size:10.5px;font-weight:700;white-space:nowrap;">${esc(vehiculo.tipo)}</span>`
      : '';

    // Nave y propiedad, de la ficha del vehículo
    const nave = vehiculo ? _registroGrupoActual(f.matricula) : '';
    const prop = _incidPropiedad(vehiculo);
    const origenHtml = nave || prop ? `
          ${nave ? `<span style="background:#34445C;color:#fff;border-radius:6px;padding:2px 7px;font-size:10.5px;font-weight:800;white-space:nowrap;">NAVE ${esc(nave)}</span>` : ''}
          ${prop ? `<span style="${prop === 'PROPIEDAD' ? 'background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe' : 'background:#f5f3ff;color:#7c3aed;border:1px solid #ddd6fe'};border-radius:6px;padding:1px 7px;font-size:10.5px;font-weight:800;white-space:nowrap;">${esc(prop)}</span>` : ''}` : '';

    let badgeAntig = '', cardBorder = '#e8eaf0', cardBg = '#ffffff';
    if (!modoResueltas) {
      let dias = null;
      try { dias = Math.floor((hoy - new Date(f.fecha + 'T00:00:00')) / 86400000); } catch(e){}
      if (dias !== null && !isNaN(dias)) {
        let color = '#1a6635', bg = '#eafaf1', bd = '#a9dfbf', txt = dias <= 0 ? 'Hoy' : `Hace ${dias} día${dias===1?'':'s'}`;
        if (dias >= 1 && dias <= 3) { color = '#b07040'; bg = '#fff8f0'; bd = '#fde8d0'; }
        if (dias > 3) { color = '#b91c1c'; bg = '#fff0f0'; bd = '#fecaca'; cardBorder = '#fecaca'; }
        badgeAntig = `<span style="background:${bg};color:${color};border:1.5px solid ${bd};border-radius:7px;padding:3px 10px;font-size:10.5px;font-weight:800;white-space:nowrap;">${txt}</span>`;
      }
    }

    // Tipo de incidencia (solo se muestra; no se puede cambiar desde aquí)
    const tiposIncid = (typeof MANT_TIPOS_INCID !== 'undefined') ? MANT_TIPOS_INCID : {};
    // Con avería enlazada ya sale «Avería · Abierta / En taller»: no se repite «Avería»
    const tipoIncidHtml = (f.tipo && tiposIncid[f.tipo] && !(f.tipo === 'averia' && averiasMap[f.id]))
      ? `<span class="incid-tipo-pill">${tiposIncid[f.tipo].emoji} ${tiposIncid[f.tipo].txt}</span>` : '';
    const av = averiasMap[f.id];
    const estadosAv = { abierta: 'Abierta', en_taller: 'En taller', reparada: 'Reparada' };
    const averiaHtml = av ? `<button type="button" class="incid-averia-pill est-${esc(av.estado)}" title="Ver en Averías"
        onclick="abrirFichaVehiculo('${esc(f.matricula)}');fichaTabSwitch('averias')">🔧 Avería · ${estadosAv[av.estado] || 'Abierta'}</button>` : '';

    let footer;
    if (modoResueltas) {
      let fechaResLabel = '—';
      try { fechaResLabel = new Date(f.fecha_resolucion).toLocaleDateString('es-ES', { day:'2-digit', month:'2-digit', year:'numeric' }); } catch(e){}
      const accRevisado = f.tipo === 'accidente' && f.resolucion === 'revisado';
      const txtRes = f.tipo !== 'accidente' ? '✅ Resuelto por' : accRevisado ? '👁 Revisado (sin reparar) por' : '✅ Reparado por';
      footer = `
        <div style="font-size:11px;color:#8899aa;margin-top:10px;">
          ${txtRes} <strong style="color:${accRevisado ? '#34445C' : '#1a6635'}">${esc(f.resuelto_por||'—')}</strong> · ${fechaResLabel}
        </div>
        ${f.comentario_resolucion ? `
        <div style="margin-top:8px;padding:9px 12px;background:#f4f6fb;border:1px solid #e3e8f5;border-radius:9px;font-size:11.5px;color:#334;line-height:1.5;">
          <strong style="color:#556">Comentario de resolución:</strong> ${esc(f.comentario_resolucion)}
        </div>` : ''}`;
    } else {
      const tallerHtml = av && av.estado === 'en_taller'
        ? `<div style="font-size:11px;color:#8899aa;margin-top:10px;">Taller asignado: <strong style="color:#8a5a00">${esc(av.taller || 'Sin indicar')}</strong></div>` : '';
      // Hojas del taller (js/talleres.js). Sin gestionar: sacar el traslado. En taller: reimprimir el
      // traslado y sacar la recogida (o reimprimirla si ya se sacó)
      const btnOrden = (txt, color, accion) => `<button type="button" onclick="${accion}"
              style="padding:7px 12px;background:${color};color:#fff;border:1.5px solid ${color};border-radius:8px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">🖨️ ${txt}</button>`;
      const mat = esc(f.matricula);
      const bloq = !!(vehiculo && vehiculo.bloqueado) && typeof abrirOrdenTraslado === 'function';
      const ord = ordenesMap[f.matricula] || {};
      let ordenesHtml = '';
      if (av && av.estado === 'en_taller') {
        if (ord.traslado) ordenesHtml += btnOrden('Reimprimir traslado', '#b45309', `reimprimirOrdenTaller('${mat}',false,this)`);
        if (ord.recogida) ordenesHtml += btnOrden('Reimprimir recogida', '#0f766e', `reimprimirOrdenTaller('${mat}',true,this)`);
        else if (bloq && tienePermiso('orden_recogida')) ordenesHtml += btnOrden('Recogida', '#0f766e', `abrirOrdenTraslado('${mat}')`);
      } else if (av && av.estado === 'abierta' && bloq && tienePermiso('orden_traslado')) {
        ordenesHtml = btnOrden('Traslado', '#b45309', `abrirOrdenTraslado('${mat}',true)`);
      }
      footer = `${tallerHtml}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:${tallerHtml ? 4 : 10}px;gap:10px;flex-wrap:wrap;">
          <div style="font-size:11px;color:#8899aa;">Registrada por: <strong style="color:#556">${esc(f.responsable||'—')}</strong></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-left:auto;">
            ${!av && f.id && typeof mantPasarIncidenciaAAveria === 'function' ? `<button type="button" class="incid-btn-averia" onclick="mantPasarIncidenciaAAveria(incidPendModalFilas[${idx}])">🔧 Pasar a avería</button>` : ''}
            ${ordenesHtml}
            <button id="btn-resolver-${idx}" onclick="mostrarFormResolverModal(${idx})"
              style="padding:7px 16px;background:#eafaf1;color:#1a6635;border:1.5px solid #a9dfbf;border-radius:8px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">✓ Resolver</button>
          </div>
        </div>
        <div id="form-resolver-${idx}" style="display:none;margin-top:10px;padding:12px;background:#f9faff;border:1.5px solid #e3e8f5;border-radius:10px;">
          ${av && av.estado !== 'reparada' ? `<div style="font-size:11.5px;color:#166534;background:#E7F5EC;border-radius:7px;padding:7px 10px;margin-bottom:8px;font-weight:600;">🔧 La avería enlazada se marcará también como reparada en Mantenimiento, con este comentario.</div>` : ''}
          <textarea id="comentario-resolver-${idx}" rows="2" placeholder="Comentario opcional al resolver la incidencia…"
            style="width:100%;border:1.5px solid #e0e4ee;border-radius:8px;padding:8px 10px;font-family:Barlow,sans-serif;font-size:12px;color:#1a1a2e;resize:vertical;box-sizing:border-box;"></textarea>
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
            <button onclick="ocultarFormResolverModal(${idx})"
              style="padding:7px 14px;background:#f4f5f8;color:#556;border:none;border-radius:7px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:700;cursor:pointer;">Cancelar</button>
            ${f.tipo === 'accidente' && !(av && av.estado !== 'reparada') ? `
            <button data-res="revisado" onclick="confirmarResolverModal(${idx},'revisado')" title="Se ha revisado y no se va a reparar"
              style="padding:7px 16px;background:#E9EEF5;color:#34445C;border:1.5px solid #CBD5E1;border-radius:7px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:800;cursor:pointer;">👁 Revisado</button>
            <button data-res="reparado" onclick="confirmarResolverModal(${idx},'reparado')"
              style="padding:7px 16px;background:#2ecc71;color:white;border:none;border-radius:7px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:800;cursor:pointer;">✓ Reparado</button>` : `
            <button id="btn-confirmar-resolver-${idx}" data-res="${f.tipo === 'accidente' ? 'reparado' : ''}" onclick="confirmarResolverModal(${idx}${f.tipo === 'accidente' ? ",'reparado'" : ''})"
              style="padding:7px 16px;background:#2ecc71;color:white;border:none;border-radius:7px;font-family:Barlow,sans-serif;font-size:11.5px;font-weight:800;cursor:pointer;">✓ Confirmar resolución</button>`}
          </div>
        </div>`;
    }

    // En reparación = su avería está en taller; si no, está sin gestionar
    // (al marcar la avería como reparada la incidencia se resuelve sola y sale de aquí)
    const gestionada = !!(av && av.estado === 'en_taller');

    const html = `
      <div style="border:1.5px solid ${cardBorder};background:${cardBg};border-radius:13px;padding:14px 16px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div style="flex:1;min-width:0;">
          <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            <span style="background:#1a1a2e;color:#fff;border-radius:7px;padding:3px 11px;font-size:12.5px;font-weight:900;letter-spacing:0.3px;">${esc(f.matricula||'—')}</span>
            ${tipoPill}
            ${origenHtml}
            ${tipoIncidHtml}
            ${averiaHtml}
          </div>
          <div style="margin-top:10px;font-size:13px;color:#334;line-height:1.55;word-break:break-word;">${esc(f.descripcion||'—')}</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex-shrink:0;white-space:nowrap;">
            <span style="font-size:15px;color:#1a1a2e;font-weight:800;">${esc(fechaLabel)}</span>
            ${badgeAntig}
          </div>
        </div>
        ${(fotosMap[f.id] || []).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">${fotosMap[f.id].map(ft => `
          <button type="button" onclick="abrirVisorDoc('${esc(ft.ref)}','${esc(ft.nombre || '')}','imagen')" aria-label="Ver foto del accidente"
            style="all:unset;width:66px;height:50px;border-radius:7px;overflow:hidden;background:#eef1f5;box-shadow:0 0 0 1px #d5dbe4;cursor:zoom-in;flex-shrink:0;">
            <img data-path="${esc(ft.path)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;"></button>`).join('')}</div>` : ''}
        ${footer}
      </div>`;
    return { html, gestionada };
  });

  if (modoResueltas) {
    lista.innerHTML = tarjetas.map(t => t.html).join('');
    if (typeof docsPintarMiniaturas === 'function') docsPintarMiniaturas(lista);
    return;
  }

  // Activas: dos columnas, sin gestionar a la izquierda y en reparación a la derecha
  const sinGest = tarjetas.filter(t => !t.gestionada);
  const gest    = tarjetas.filter(t => t.gestionada);
  const columna = (titulo, ico, items, c, vacio) => `
    <div style="display:flex;flex-direction:column;min-height:0;min-width:0;background:${c.fondo};border:1.5px solid ${c.borde};border-radius:14px;">
      <div style="display:flex;align-items:center;gap:8px;padding:12px 14px 10px;flex-shrink:0;">
        <span style="font-size:14px;">${ico}</span>
        <span style="font-size:12.5px;font-weight:900;letter-spacing:0.6px;color:${c.texto};">${titulo}</span>
        <span style="background:${c.chip};color:${c.texto};border-radius:10px;padding:1px 9px;font-size:11px;font-weight:800;">${items.length}</span>
      </div>
      <div style="flex:1;overflow-y:auto;min-height:0;display:flex;flex-direction:column;gap:10px;padding:0 12px 12px;">
        ${items.length ? items.map(t => t.html).join('') : `<div style="text-align:center;padding:30px 10px;color:#8899aa;font-size:12px;font-weight:700;">${vacio}</div>`}
      </div>
    </div>`;

  lista.style.overflowY = 'hidden';
  lista.innerHTML = `
    <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;flex:1;min-height:0;">
      ${columna('SIN GESTIONAR', '⚠️', sinGest, { fondo:'#fdf6f6', borde:'#f5d0d0', texto:'#b91c1c', chip:'#fde2e2' }, 'Ninguna sin gestionar')}
      ${columna('EN REPARACIÓN', '🔧', gest, { fondo:'#fffaf0', borde:'#f3dfb5', texto:'#a8620a', chip:'#fdecc8' }, 'Ninguna en reparación')}
    </div>`;
  if (typeof docsPintarMiniaturas === 'function') docsPintarMiniaturas(lista);
}

function mostrarFormResolverModal(idx) {
  const form = document.getElementById(`form-resolver-${idx}`);
  const btn  = document.getElementById(`btn-resolver-${idx}`);
  if (form) form.style.display = 'block';
  if (btn)  btn.style.display  = 'none';
}

function ocultarFormResolverModal(idx) {
  const form = document.getElementById(`form-resolver-${idx}`);
  const btn  = document.getElementById(`btn-resolver-${idx}`);
  if (form) form.style.display = 'none';
  if (btn)  btn.style.display  = 'inline-block';
}

async function confirmarResolverModal(idx, resolucion) {
  const inc = incidPendModalFilas[idx];
  if (!inc || !API_URL) return;

  const comentario = (document.getElementById(`comentario-resolver-${idx}`)?.value || '').trim();
  // Botones de confirmar (en accidentes: «Revisado» y «Reparado»)
  const botones = [...document.querySelectorAll(`#form-resolver-${idx} button[data-res]`)];
  const btnConfirmar = botones.find(b => (b.dataset.res || '') === (resolucion || '')) || botones[0];
  const txtOriginal = botones.map(b => b.textContent);
  botones.forEach(b => { b.disabled = true; });
  if (btnConfirmar) btnConfirmar.textContent = 'Guardando…';

  try {
    const resp = await fetch(API_URL, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        accion: 'resolverIncidencia',
        timestamp: inc.timestamp,
        matricula: inc.matricula,
        resueltoPor: usuarioActual ? (usuarioActual.nombre || usuarioActual.numUsuario) : '—',
        comentario: comentario,
        resolucion: resolucion || null
      })
    });
    const json = await resp.json();
    if (!json.ok) throw new Error(json.error || 'Error en Sheets');

    // Sincronizar con la caché del panel admin si está cargada
    if (typeof incidenciasCache !== 'undefined' && incidenciasCache.length) {
      const i2 = incidenciasCache.findIndex(x => x.timestamp === inc.timestamp && x.matricula === inc.matricula);
      if (i2 >= 0) {
        incidenciasCache[i2].estado = 'COMPLETADO';
        incidenciasCache[i2].resuelto_por = usuarioActual ? (usuarioActual.nombre || usuarioActual.numUsuario) : '—';
        incidenciasCache[i2].comentario_resolucion = comentario;
      }
    }

    const desbloqueado = _aplicarDesbloqueoTrasResolver(json, inc.matricula);
    if (json.averiaCerrada && !desbloqueado && typeof mantCargarResumen === 'function') mantCargarResumen();
    const txtResuelta = resolucion === 'revisado' ? 'accidente revisado' : resolucion === 'reparado' ? 'accidente reparado' : 'incidencia resuelta';
    mostrarToast(`✅ ${inc.matricula}: ${txtResuelta}${json.averiaCerrada ? ' · avería reparada' : ''}${desbloqueado ? ' · vehículo disponible de nuevo' : ''}`, 'success');
    registrarAccion('INCIDENCIA', 'Resolver incidencia', `${inc.matricula} · ${(inc.descripcion||'').substring(0,60)}${desbloqueado ? ' · desbloqueado' : ''}`);
    actualizarBotonIncidenciasPendientes();
    cargarIncidenciasPendientesModal();
  } catch (e) {
    mostrarToast('Error al resolver la incidencia: ' + e.message, 'error');
    botones.forEach((b, i) => { b.disabled = false; b.textContent = txtOriginal[i]; });
  }
}

// ── Devolución directa desde badge del cuadrante ────────────────────────────
let _devDirRepostaje = null; // repostaje activo para devolución directa
let _devDirModo = 'GASOIL';  // qué se ha echado: AMBOS, GASOIL o ADBLUE

/** Lo que no se ha echado no se marca: se guarda con el nivel que tenía al entregar la tarjeta. */
function devdirElegirModo(modo) {
  const repo = _devDirRepostaje;
  if (!repo) return;
  const sinDeposito = repo.adblue_antes === 'N/A';
  _devDirModo = sinDeposito ? 'GASOIL' : modo;
  const ver = (id, si) => { document.getElementById(id).style.display = si ? 'flex' : 'none'; };
  ver('devdir-modo', !sinDeposito);
  ver('wrap-dev-sin-adblue', sinDeposito);
  document.querySelectorAll('#devdir-modo button').forEach(b => b.setAttribute('aria-pressed', b.dataset.modo === _devDirModo));
  [['gasoil', 'ADBLUE'], ['adblue', 'GASOIL']].forEach(([c, noSeEcha]) => {
    const no = _devDirModo === noSeEcha, antes = parseFloat(repo[c + '_antes']);
    ver(`wrap-dev-no-${c}`, no && !(c === 'adblue' && sinDeposito));
    ver(`wrap-dev-${c}-gauge`, !no);
    document.getElementById(`dropdown-dev-${c}`).style.display = 'none';
    document.getElementById(`dev-no-${c}-nivel`).textContent = isNaN(antes) ? '' : `Sigue al ${antes}%`;
  });
}

// ── Selectores DEVOLUCIÓN: Gasoil ────────────────────────────────────────────
function abrirSelectorDevGasoil(event) {
  event.stopPropagation();
  const dd = document.getElementById('dropdown-dev-gasoil');
  const ddA = document.getElementById('dropdown-dev-adblue');
  if (ddA) ddA.style.display = 'none';
  if (!dd) return;
  if (dd.style.display === 'block') { dd.style.display = 'none'; return; }
  const rect = event.currentTarget.getBoundingClientRect();
  dd.style.top  = (rect.bottom + 6) + 'px';
  dd.style.left = rect.left + 'px';
  dd.style.display = 'block';
}

function setDevGasoil(pct) {
  document.getElementById('dropdown-dev-gasoil').style.display = 'none';
  document.getElementById('devdir-gasoil').value = pct;
  const needle   = document.getElementById('needle-dev-gasoil');
  const arcFill  = document.getElementById('arc-fill-dev-gasoil');
  const pctLabel = document.getElementById('pct-dev-gasoil');
  if (needle) needle.style.transform = 'rotate(' + (pct / 100) * 180 + 'deg)';
  if (arcFill) {
    let color = '#ef4444';
    if (pct >= 50) color = '#22c55e';
    else if (pct >= 25) color = '#f97316';
    arcFill.setAttribute('stroke-dasharray', pct + ' ' + (100 - pct));
    arcFill.setAttribute('stroke', color);
    arcFill.style.opacity = '1';
  }
  if (pctLabel) pctLabel.textContent = pct + '%';
}

// ── Selectores DEVOLUCIÓN: AdBlue ────────────────────────────────────────────
function abrirSelectorDevAdblue(event) {
  event.stopPropagation();
  const dd = document.getElementById('dropdown-dev-adblue');
  const ddG = document.getElementById('dropdown-dev-gasoil');
  if (ddG) ddG.style.display = 'none';
  if (!dd) return;
  if (dd.style.display === 'block') { dd.style.display = 'none'; return; }
  const rect = event.currentTarget.getBoundingClientRect();
  dd.style.top  = (rect.bottom + 6) + 'px';
  dd.style.left = rect.left + 'px';
  dd.style.display = 'block';
}

function setDevAdblue(pct) {
  document.getElementById('dropdown-dev-adblue').style.display = 'none';
  document.getElementById('devdir-adblue').value = pct;
  const fill     = document.getElementById('fill-dev-adblue');
  const pctLabel = document.getElementById('pct-dev-adblue');
  if (fill) fill.setAttribute('width', (pct / 100) * 96);
  if (pctLabel) pctLabel.textContent = pct > 0 ? pct + '%' : '—';
}

function abrirDevolucionDirecta(repo) {
  _devDirRepostaje = repo;
  // Placa (como en la ficha del vehículo) y vehículo: marca en grande, tipo y nota en pequeño
  const matTxt  = repo.matricula || '';
  const placa   = typeof _fichaMatReal === 'function' ? _fichaMatReal(matTxt) : matTxt;
  const marca   = matTxt.replace(placa, '').trim();
  let vehInfo = null;
  if (typeof GRUPOS !== 'undefined') GRUPOS.forEach(g => (g.vehiculos || []).forEach(v => { if (v.matricula === matTxt) vehInfo = v; }));
  const detalle = vehInfo ? [vehInfo.tipo, vehInfo.nota].filter(Boolean).join(' · ') : '';
  document.getElementById('devdir-placa-txt').textContent = placa || '—';
  document.getElementById('devdir-matricula').innerHTML =
    esc(marca || matTxt || '—') + (detalle ? ` <span style="font-size:12px;font-weight:700;color:#5b6576;">· ${esc(detalle)}</span>` : '');
  const ef = esEfectivo(repo.num_tarjeta);
  document.getElementById('devdir-titulo').textContent      = ef ? 'Completar repostaje en efectivo' : 'Devolver tarjeta GASOIL';
  document.getElementById('devdir-tarjeta-lbl').textContent = ef ? 'Pago' : 'Nº tarjeta';
  document.getElementById('btn-devdir-sin-repostar').textContent = ef ? '🚫 Sin repostar' : '🚫 Devolver sin repostar';
  document.getElementById('btn-devdir-sin-repostar').title  = ef ? 'Vuelve sin haber repostado' : 'La tarjeta se devuelve sin haber repostado';
  document.getElementById('devdir-tarjeta').textContent   = repo.num_tarjeta || 'GASOIL';
  document.getElementById('devdir-chofer').textContent    = repo.usuario_chofer || '—';
  // «Entregada por X el DD-MM-AAAA a las HH:MMh»
  const fEnt = String(repo.fecha || fechaActual || '').substring(0, 10).split('-').reverse().join('-');
  const hEnt = String(repo.hora_entrega || '').substring(0, 5);
  document.getElementById('devdir-sub').innerHTML =
    (repo.resp_entrega ? `${ef ? 'Registrado' : 'Entregada'} por <b style="color:#fff">${esc(repo.resp_entrega)}</b><br>` : ef ? 'Registrado ' : 'Entregada ') +
    `el <b style="color:#fff">${esc(fEnt || '—')}</b>` + (hEnt ? ` a las <b style="color:#fff">${esc(hEnt)}h</b>` : '');
  // Badges "antes" con colorcito
  const gAntes = parseFloat(repo.gasoil_antes);
  const aAntes = parseFloat(repo.adblue_antes);
  const antesDiv = document.getElementById('devdir-antes');
  if (antesDiv) {
    const gColor = isNaN(gAntes) ? '#aab' : (gAntes < 25 ? '#ef4444' : gAntes < 50 ? '#f97316' : '#22c55e');
    const aColor = isNaN(aAntes) ? '#aab' : (aAntes < 25 ? '#ef4444' : aAntes < 50 ? '#60a5fa' : '#1d4ed8');
    antesDiv.innerHTML =
      `<span style="font-size:11px;font-weight:800;color:#5b6576;letter-spacing:1px;text-transform:uppercase;margin-right:4px;">Antes:</span>` +
      `<span style="display:inline-flex;align-items:center;gap:4px;background:#f4f5f8;border:1px solid #dde1e8;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:800;color:${gColor};">⛽ ${isNaN(gAntes)?'—':gAntes+'%'}</span>` +
      (repo.adblue_antes === 'N/A' ? `<span style="display:inline-flex;align-items:center;gap:4px;background:#f1f5f9;border:1px solid #94a3b8;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:800;color:#64748b;">🚫 Sin AdBlue</span>` : `<span style="display:inline-flex;align-items:center;gap:4px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:3px 8px;font-size:11px;font-weight:800;color:${aColor};">🧪 AdBlue ${isNaN(aAntes)?'—':aAntes+'%'}</span>`);
  }
  // Dibujar arco fantasma gasoil "antes"
  const arcAntes = document.getElementById('arc-antes-dev-gasoil');
  if (arcAntes && !isNaN(gAntes)) {
    arcAntes.setAttribute('stroke-dasharray', gAntes + ' ' + (100 - gAntes));
  } else if (arcAntes) {
    arcAntes.setAttribute('stroke-dasharray', '0 100');
  }
  // Dibujar barra fantasma adblue "antes"
  const fillAntes = document.getElementById('fill-antes-dev-adblue');
  if (fillAntes) fillAntes.setAttribute('width', isNaN(aAntes) ? 0 : (aAntes / 100) * 96);

  document.getElementById('devdir-gasoil').value = '';
  document.getElementById('devdir-adblue').value = '';
  document.getElementById('devdir-ticket-ref').value = '';
  document.getElementById('devdir-ticket-importe').value = '';
  // Resetear dibujos gasoil
  const dneedle = document.getElementById('needle-dev-gasoil');
  const darcFill = document.getElementById('arc-fill-dev-gasoil');
  const dpctG = document.getElementById('pct-dev-gasoil');
  if (dneedle)  dneedle.style.transform = 'rotate(0deg)';
  if (darcFill) { darcFill.setAttribute('stroke-dasharray','0 100'); darcFill.setAttribute('stroke','#dde1ea'); darcFill.style.opacity='0'; }
  if (dpctG)    dpctG.textContent = '—';
  // Resetear barra adblue
  const dfillA = document.getElementById('fill-dev-adblue');
  const dpctA  = document.getElementById('pct-dev-adblue');
  if (dfillA) dfillA.setAttribute('width','0');
  if (dpctA)  dpctA.textContent = '—';
  devdirElegirModo('GASOIL');   // lo más habitual
  const btn = document.getElementById('btn-devdir-confirmar');
  if (btn) { btn.disabled = false; btn.textContent = ef ? '✓ Confirmar repostaje' : '✓ Confirmar devolución'; }
  document.getElementById('modal-devolucion-directa').classList.add('open');
  setTimeout(() => document.getElementById('devdir-gasoil').focus(), 120);
}

function cerrarDevolucionDirecta() {
  document.getElementById('modal-devolucion-directa').classList.remove('open');
  _devDirRepostaje = null;
}

// Muestra un modal de aviso/confirmación cuando el nivel "después" es menor que el "antes"
// (o igual). Lo que no se ha echado llega como NaN y no se mira
// Devuelve una Promise<boolean> -> true si el usuario quiere continuar igualmente
function preguntarNivelMenorQueAntes({ gasoilAntes, gasoilDespues, adblueAntes, adblueDespues }) {
  return new Promise((resolve) => {
    let overlay = document.getElementById('confirmar-nivel-menor-overlay');
    if (overlay) overlay.remove();

    const filas = [];
    if (!isNaN(gasoilAntes) && !isNaN(gasoilDespues) && gasoilDespues <= gasoilAntes) {
      filas.push(`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;color:#92600a;">
        <span>⛽ Gasoil</span><span>${gasoilAntes}% → ${gasoilDespues}%</span>
      </div>`);
    }
    if (!isNaN(adblueAntes) && !isNaN(adblueDespues) && adblueDespues <= adblueAntes) {
      filas.push(`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:800;color:#1d4ed8;">
        <span>🧪 AdBlue</span><span>${adblueAntes}% → ${adblueDespues}%</span>
      </div>`);
    }

    overlay = document.createElement('div');
    overlay.id = 'confirmar-nivel-menor-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5500;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = `
      <div style="background:white;border-radius:16px;padding:30px 32px;width:380px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
        <div style="font-size:40px;margin-bottom:12px;">⚠️</div>
        <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">Nivel igual o inferior al registrado al entregar</div>
        <div style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:16px;">
          Has indicado un nivel igual o menor al que ya teníamos anotado cuando se entregó la tarjeta. Revisa los datos antes de continuar:
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:22px;">${filas.join('')}</div>
        <div style="display:flex;justify-content:center;gap:10px;">
          <button id="btn-nivel-menor-cancelar"
            style="padding:10px 22px;background:#f4f5f8;color:#556;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:background .15s;"
            onmouseover="this.style.background='#e8eaf0'" onmouseout="this.style.background='#f4f5f8'">Revisar</button>
          <button id="btn-nivel-menor-continuar"
            style="padding:10px 26px;background:#e8a23d;color:white;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:900;cursor:pointer;letter-spacing:0.5px;box-shadow:0 4px 14px rgba(232,162,61,0.35);transition:background .15s;"
            onmouseover="this.style.background='#c8821d'" onmouseout="this.style.background='#e8a23d'">Sí, continuar</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    document.getElementById('btn-nivel-menor-cancelar').onclick = () => { overlay.remove(); resolve(false); };
    document.getElementById('btn-nivel-menor-continuar').onclick = () => { overlay.remove(); resolve(true); };
  });
}

// Muestra un modal preguntando si se quiere imprimir el informe PDF del repostaje
function preguntarImprimirInformeRepostaje(repo) {
  let overlay = document.getElementById('confirmar-imprimir-repostaje-overlay');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'confirmar-imprimir-repostaje-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML = `
    <div style="background:white;border-radius:16px;padding:30px 32px;width:380px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:40px;margin-bottom:12px;">📄</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">¿Imprimir informe de repostaje?</div>
      <div style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:22px;">Se generará el PDF de la solicitud de repostaje de <strong>${esc(repo.matricula || '')}</strong>.</div>
      <div style="display:flex;justify-content:center;gap:10px;">
        <button onclick="document.getElementById('confirmar-imprimir-repostaje-overlay').remove();"
          style="padding:10px 22px;background:#f4f5f8;color:#556;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:background .15s;"
          onmouseover="this.style.background='#e8eaf0'" onmouseout="this.style.background='#f4f5f8'">No</button>
        <button onclick="document.getElementById('confirmar-imprimir-repostaje-overlay').remove();generarPDFRepostajeDirecto(${JSON.stringify(repo).replace(/"/g,'&quot;')})"
          style="padding:10px 26px;background:#e8a23d;color:white;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:900;cursor:pointer;letter-spacing:0.5px;box-shadow:0 4px 14px rgba(232,162,61,0.35);transition:background .15s;"
          onmouseover="this.style.background='#c8821d'" onmouseout="this.style.background='#e8a23d'">Sí, imprimir</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
}

async function confirmarDevolucionDirecta() {
  if (!usuarioActual || !_devDirRepostaje) return;
  const repo = _devDirRepostaje;

  const modo = _devDirModo, conGasoil = modo !== 'ADBLUE', conAdblue = modo !== 'GASOIL';
  const nivelAntes = v => v === undefined || v === null ? '' : String(v);
  const gasoilDespues = conGasoil ? document.getElementById('devdir-gasoil').value : nivelAntes(repo.gasoil_antes);
  const adblueDespues = conAdblue ? document.getElementById('devdir-adblue').value : nivelAntes(repo.adblue_antes);
  const ticketRef     = document.getElementById('devdir-ticket-ref').value.trim();
  const ticketImporte = document.getElementById('devdir-ticket-importe').value;

  if ((conGasoil && gasoilDespues === '') || (conAdblue && adblueDespues === '')) {
    mostrarToast(modo === 'AMBOS' ? 'Indica los depósitos después de repostar' : `Marca el nivel de ${conGasoil ? 'gasoil' : 'AdBlue'} después de repostar`, 'error');
    return;
  }

  if (!ticketRef) {
    mostrarToast('El número de referencia del ticket es obligatorio', 'error');
    document.getElementById('devdir-ticket-ref').focus();
    return;
  }
  if (importeTicketError(ticketImporte)) {
    mostrarToast(importeTicketError(ticketImporte), 'error');
    document.getElementById('devdir-ticket-importe').focus();
    return;
  }

  // Aviso si lo que se ha echado no sube respecto a cuando se entregó la tarjeta
  const gAntesNum = conGasoil ? parseFloat(repo.gasoil_antes) : NaN;
  const aAntesNum = conAdblue ? parseFloat(repo.adblue_antes) : NaN;
  const gDespuesNum = parseFloat(gasoilDespues);
  const aDespuesNum = parseFloat(adblueDespues);
  const hayNivelMenor =
    (!isNaN(gAntesNum) && !isNaN(gDespuesNum) && gDespuesNum <= gAntesNum) ||
    (!isNaN(aAntesNum) && !isNaN(aDespuesNum) && aDespuesNum <= aAntesNum);
  if (hayNivelMenor) {
    const continuar = await preguntarNivelMenorQueAntes({
      gasoilAntes: gAntesNum, gasoilDespues: gDespuesNum,
      adblueAntes: aAntesNum, adblueDespues: aDespuesNum
    });
    if (!continuar) return;
  }

  const ahora = new Date();
  const hora  = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  const btn = document.getElementById('btn-devdir-confirmar');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }

  // Cerrar modal de devolución y mostrar modal de progreso
  cerrarDevolucionDirecta();

  const modalProgreso = document.createElement('div');
  modalProgreso.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  modalProgreso.innerHTML = `
    <div style="background:white;border-radius:16px;padding:36px 32px;width:360px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:44px;margin-bottom:14px;">⛽</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">${esEfectivo(repo.num_tarjeta) ? 'Registrando repostaje' : 'Registrando devolución'}</div>
      <div id="devdir-progreso-msg" style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:22px;">Guardando en el sistema…<br>Por favor, espere un momento.</div>
      <div style="display:flex;justify-content:center;gap:7px;align-items:center;">
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.2s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.4s"></div>
      </div>
    </div>`;
  document.body.appendChild(modalProgreso);

  try {
    let repoId = repo.id;

    // Si no tenemos id (fallback desde hoja Registros), buscar el id real en los pendientes
    if (!repoId) {
      const msgEl2 = document.getElementById('devdir-progreso-msg');
      if (msgEl2) msgEl2.innerHTML = 'Buscando registro activo…';
      const respBuscar = await fetch(
        `${API_URL}?accion=cargarRepostajesPendientes&_t=${Date.now()}`, { redirect: 'follow', cache: 'no-store' }
      );
      const jsonBuscar = await respBuscar.json();
      if (jsonBuscar.ok && jsonBuscar.filas) {
        const mat = (repo.matricula || '').trim().toUpperCase();
        const encontrado = jsonBuscar.filas.find(
          f => (f.matricula||'').trim().toUpperCase() === mat
        );
        if (encontrado) {
          repoId = encontrado.id;
        } else {
          // No está pendiente — ya fue completado, refrescar y avisar
          document.body.removeChild(modalProgreso);
          await sincronizarRepostajesPendientes();
          await sincronizarRepostajesFecha();
          renderTabla();
          mostrarToast(`ℹ️ La tarjeta de ${repo.matricula} ya fue devuelta anteriormente`, 'info');
          return;
        }
      }
    }

    const resp = await fetch(API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ accion: 'completarRepostaje', repostaje: {
        id:              repoId,
        hora_devolucion: hora,
        gasoil_despues:  gasoilDespues,
        adblue_despues:  adblueDespues,
        ticket_ref:      ticketRef,
        ticket_importe:  ticketImporte,
        resp_recibe:     usuarioActual.nombre || usuarioActual.numUsuario,
        repostado:       modo,
      }}),
      redirect: 'follow'
    });
    const json = await resp.json();
    if (json.ok) {
      const msgEl = document.getElementById('devdir-progreso-msg');
      if (msgEl) msgEl.innerHTML = 'Sincronizando repostajes…<br>Un momento.';

      // Actualizar mapas locales al instante (no esperar a que Sheets refleje el cambio)
      const matKey = (repo.matricula || '').trim().toUpperCase();
      const repoCompletoInmediato = {
        ...repo,
        id:              repoId,
        hora_devolucion: hora,
        gasoil_despues:  gasoilDespues,
        adblue_despues:  adblueDespues,
        ticket_ref:      ticketRef,
        ticket_importe:  ticketImporte,
        resp_recibe:     usuarioActual.nombre || usuarioActual.numUsuario,
      };
      if (matKey) {
        delete _repostajesPendientesMat[matKey];
        _repostajesFechaMat[matKey] = repoCompletoInmediato;
      }
      renderTabla();

      await sincronizarRepostajesPendientes();
      await sincronizarRepostajesFecha();
      if (msgEl) msgEl.innerHTML = 'Actualizando cuadrante…';
      renderTabla();
      document.body.removeChild(modalProgreso);
      registrarAccion('REPOSTAJE', esEfectivo(repo.num_tarjeta) ? 'Completar repostaje en efectivo' : 'Completar repostaje (devolución tarjeta)', `${repo.matricula} · ${tarjetaTxt(repo.num_tarjeta)}`);
      mostrarToast(esEfectivo(repo.num_tarjeta) ? `✓ Repostaje en efectivo de ${repo.matricula} completado — ${hora}` : `✓ Tarjeta GASOIL de ${repo.matricula} devuelta — ${hora}`, 'success');

      // Preguntar si se quiere imprimir el informe de repostaje
      const repoCompleto = repoCompletoInmediato;
      preguntarImprimirInformeRepostaje(repoCompleto);
    } else {
      document.body.removeChild(modalProgreso);
      mostrarToast('⚠️ No se pudo confirmar la devolución: ' + (json.error||'error'), 'error');
    }
  } catch (e) {
    if (document.body.contains(modalProgreso)) document.body.removeChild(modalProgreso);
    mostrarToast('⚠️ Error de conexión al confirmar la devolución', 'error');
  }
}

// ════════════════════════════════════════════════════════════════════════════
// DEVOLVER TARJETA SIN REPOSTAR
// La devolución queda como COMPLETADA pero marcada con sin_repostar y su motivo.
// No lleva ticket ni importe y los niveles se quedan como estaban al entregar.
// ════════════════════════════════════════════════════════════════════════════
const MOTIVOS_SIN_REPOSTAR = ['NO HACÍA FALTA', 'SIN TIEMPO', 'GASOLINERA CERRADA', 'TARJETA NO FUNCIONA'];

// Pregunta el motivo (obligatorio). Devuelve Promise<string|null> (null = cancelado)
function preguntarMotivoSinRepostar(repo) {
  return new Promise((resolve) => {
    let overlay = document.getElementById('motivo-sin-repostar-overlay');
    if (overlay) overlay.remove();

    const chipCss = 'padding:8px 12px;background:white;color:#334;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:all .15s;';
    const chips = [...MOTIVOS_SIN_REPOSTAR.filter(m => !esEfectivo(repo.num_tarjeta) || m !== 'TARJETA NO FUNCIONA'), 'OTRO']
      .map(m => `<button type="button" class="msr-chip" data-motivo="${esc(m)}" style="${chipCss}">${esc(m === 'OTRO' ? 'Otro…' : m)}</button>`)
      .join('');

    overlay = document.createElement('div');
    overlay.id = 'motivo-sin-repostar-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5600;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = `
      <div style="background:white;border-radius:16px;padding:28px 30px;width:420px;max-width:94vw;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
        <div style="text-align:center;">
          <div style="font-size:40px;margin-bottom:10px;">🚫</div>
          <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">${esEfectivo(repo.num_tarjeta) ? '¿Ha vuelto sin repostar?' : '¿Devolver la tarjeta sin repostar?'}</div>
          <div style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:16px;">
            ${esEfectivo(repo.num_tarjeta) ? 'Repostaje en <strong style="color:#1a1a2e">EFECTIVO</strong>' : `Tarjeta <strong style="color:#1a1a2e">${esc(repo.num_tarjeta || 'GASOIL')}</strong>`} de
            <strong style="color:#1a1a2e">${esc(repo.matricula || '')}</strong>. No se pedirá ticket ni importe
            y los depósitos se quedan como estaban.
          </div>
        </div>
        <div style="background:#fffbeb;border-left:4px solid #f59e0b;border-radius:0;padding:12px 14px;margin-bottom:6px;">
          <div style="font-size:10px;font-weight:800;color:#b45309;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:8px;">Motivo <span style="color:#e84545">*</span></div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">${chips}</div>
          <input type="text" id="msr-otro" placeholder="ESCRIBE EL MOTIVO" maxlength="120"
            style="display:none;margin-top:10px;width:100%;box-sizing:border-box;padding:9px 12px;border:1.5px solid #dde1e8;border-radius:8px;font-family:Barlow,sans-serif;font-size:13px;font-weight:700;color:#1a1a2e;outline:none;text-transform:uppercase;">
        </div>
        <div id="msr-error" style="display:none;font-size:12px;font-weight:700;color:#e84545;margin:4px 0 0;">Elige un motivo</div>
        <div style="display:flex;justify-content:center;gap:10px;margin-top:20px;">
          <button id="msr-cancelar"
            style="padding:10px 22px;background:#f4f5f8;color:#556;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;">Cancelar</button>
          <button id="msr-confirmar"
            style="padding:10px 24px;background:#f59e0b;color:white;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:900;cursor:pointer;letter-spacing:0.5px;box-shadow:0 4px 14px rgba(245,158,11,0.35);transition:background .15s;"
            onmouseover="this.style.background='#d97706'" onmouseout="this.style.background='#f59e0b'">${esEfectivo(repo.num_tarjeta) ? 'Sí, sin repostar' : 'Sí, devolver sin repostar'}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    let elegido = '';
    const inpOtro = overlay.querySelector('#msr-otro');
    const errEl   = overlay.querySelector('#msr-error');
    const ocultarError = () => { errEl.style.display = 'none'; };

    overlay.querySelectorAll('.msr-chip').forEach(b => {
      b.onclick = () => {
        elegido = b.dataset.motivo;
        overlay.querySelectorAll('.msr-chip').forEach(o => {
          const sel = o === b;
          o.style.background  = sel ? '#fef3c7' : 'white';
          o.style.borderColor = sel ? '#f59e0b' : '#dde1e8';
          o.style.color       = sel ? '#92400e' : '#334';
        });
        inpOtro.style.display = elegido === 'OTRO' ? 'block' : 'none';
        if (elegido === 'OTRO') setTimeout(() => inpOtro.focus(), 50);
        ocultarError();
      };
    });
    inpOtro.oninput = () => { inpOtro.value = inpOtro.value.toUpperCase(); ocultarError(); };
    inpOtro.onfocus = () => { inpOtro.style.borderColor = '#e8a23d'; };
    inpOtro.onblur  = () => { inpOtro.style.borderColor = '#dde1e8'; };

    // Solo se cierra con sus botones (no al pulsar fuera)
    overlay.querySelector('#msr-cancelar').onclick = () => { overlay.remove(); resolve(null); };
    overlay.querySelector('#msr-confirmar').onclick = () => {
      let motivo = elegido;
      if (elegido === 'OTRO') motivo = inpOtro.value.trim().toUpperCase();
      if (!motivo) {
        errEl.textContent = elegido === 'OTRO' ? 'Escribe el motivo' : 'Elige un motivo';
        errEl.style.display = 'block';
        if (elegido === 'OTRO') inpOtro.focus();
        return;
      }
      overlay.remove();
      resolve(motivo);
    };
  });
}

// Botón «Devolver sin repostar» de la ventana «Devolver tarjeta GASOIL»
async function devolverSinRepostarDirecta() {
  if (!usuarioActual || !_devDirRepostaje) return;
  const repo = { ..._devDirRepostaje };
  await devolverSinRepostar(repo, () => cerrarDevolucionDirecta());
}

// Botón «Sin repostar» de la lista de tarjetas pendientes
async function devolverSinRepostarFila(id) {
  if (!usuarioActual) return;
  const rowEl = document.getElementById(`rp-row-${id}`);
  const repo = {
    id,
    matricula:    rowEl ? rowEl.dataset.matricula : '',
    num_tarjeta:  rowEl ? rowEl.dataset.tarjeta : '',
    gasoil_antes: rowEl ? rowEl.dataset.gasoilAntes : '',
    adblue_antes: rowEl ? rowEl.dataset.adblueAntes : '',
  };
  const matKey = (repo.matricula || '').trim().toUpperCase();
  const previo = _repostajesPendientesMat[matKey];
  if (previo && previo.id === id) Object.assign(repo, { ...previo, ...repo });
  await devolverSinRepostar(repo, () => cerrarModalRepostajesPendientes());
}

async function devolverSinRepostar(repo, alConfirmar) {
  const motivo = await preguntarMotivoSinRepostar(repo);
  if (!motivo) return;

  const hora = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const respRecibe = usuarioActual.nombre || usuarioActual.numUsuario;
  // Los depósitos se quedan como estaban al entregar la tarjeta
  const gasoilDespues = repo.gasoil_antes !== undefined && repo.gasoil_antes !== null ? String(repo.gasoil_antes) : '';
  const adblueDespues = repo.adblue_antes !== undefined && repo.adblue_antes !== null ? String(repo.adblue_antes) : '';

  if (typeof alConfirmar === 'function') alConfirmar();

  const modalProgreso = document.createElement('div');
  modalProgreso.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  modalProgreso.innerHTML = `
    <div style="background:white;border-radius:16px;padding:36px 32px;width:360px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:44px;margin-bottom:14px;">⛽</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">Registrando devolución</div>
      <div id="sinrepo-progreso-msg" style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:22px;">Guardando en el sistema…<br>Por favor, espere un momento.</div>
      <div style="display:flex;justify-content:center;gap:7px;align-items:center;">
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.2s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.4s"></div>
      </div>
    </div>`;
  document.body.appendChild(modalProgreso);
  const msgEl = () => document.getElementById('sinrepo-progreso-msg');
  const quitarProgreso = () => { if (document.body.contains(modalProgreso)) document.body.removeChild(modalProgreso); };

  try {
    let repoId = repo.id;
    // Sin id (fallback desde la hoja Registros): buscar el pendiente real
    if (!repoId) {
      if (msgEl()) msgEl().innerHTML = 'Buscando registro activo…';
      const respBuscar = await fetch(`${API_URL}?accion=cargarRepostajesPendientes&_t=${Date.now()}`, { redirect: 'follow', cache: 'no-store' });
      const jsonBuscar = await respBuscar.json();
      const mat = (repo.matricula || '').trim().toUpperCase();
      const encontrado = jsonBuscar.ok && jsonBuscar.filas
        ? jsonBuscar.filas.find(f => (f.matricula || '').trim().toUpperCase() === mat) : null;
      if (!encontrado) {
        quitarProgreso();
        await sincronizarRepostajesPendientes();
        await sincronizarRepostajesFecha();
        renderTabla();
        mostrarToast(`ℹ️ La tarjeta de ${repo.matricula} ya fue devuelta anteriormente`, 'info');
        return;
      }
      repoId = encontrado.id;
    }

    const resp = await fetch(API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ accion: 'completarRepostaje', repostaje: {
        id:                  repoId,
        hora_devolucion:     hora,
        gasoil_despues:      gasoilDespues,
        adblue_despues:      adblueDespues,
        ticket_ref:          '',
        ticket_importe:      '',
        resp_recibe:         respRecibe,
        sin_repostar:        true,
        motivo_sin_repostar: motivo,
      }}),
      redirect: 'follow'
    });
    const json = await resp.json();
    if (!json.ok) {
      quitarProgreso();
      mostrarToast('⚠️ No se pudo registrar la devolución: ' + (json.error || 'error'), 'error');
      return;
    }

    if (msgEl()) msgEl().innerHTML = 'Sincronizando repostajes…<br>Un momento.';
    const matKey = (repo.matricula || '').trim().toUpperCase();
    if (matKey) {
      _repostajesFechaMat[matKey] = {
        ...repo,
        id:                  repoId,
        hora_devolucion:     hora,
        gasoil_despues:      gasoilDespues,
        adblue_despues:      adblueDespues,
        ticket_ref:          '',
        ticket_importe:      '',
        resp_recibe:         respRecibe,
        estado:              'COMPLETADO',
        sin_repostar:        true,
        motivo_sin_repostar: motivo,
      };
      delete _repostajesPendientesMat[matKey];
    }
    renderTabla();

    await sincronizarRepostajesPendientes();
    await sincronizarRepostajesFecha();
    if (msgEl()) msgEl().innerHTML = 'Actualizando cuadrante…';
    renderTabla();
    quitarProgreso();
    registrarAccion('REPOSTAJE', esEfectivo(repo.num_tarjeta) ? 'Repostaje en efectivo: sin repostar' : 'Devolución de tarjeta sin repostar', `${repo.matricula} · ${tarjetaTxt(repo.num_tarjeta)} · ${motivo}`);
    mostrarToast(esEfectivo(repo.num_tarjeta) ? `✓ ${repo.matricula}: sin repostar — ${hora}` : `✓ Tarjeta GASOIL de ${repo.matricula} devuelta sin repostar — ${hora}`, 'success');
  } catch (e) {
    quitarProgreso();
    mostrarToast('⚠️ Error de conexión al registrar la devolución', 'error');
  }
}

async function confirmarDevolucionRepostaje(id, matricula) {
  if (!usuarioActual) return;

  const gasoilDespues = document.getElementById(`rp-gasoil-${id}`).value;
  const adblueDespues = document.getElementById(`rp-adblue-${id}`).value;
  const ticketRef     = document.getElementById(`rp-ticket-ref-${id}`).value.trim();
  const ticketImporte = document.getElementById(`rp-ticket-importe-${id}`).value;

  if (gasoilDespues === '' || adblueDespues === '') {
    mostrarToast('Indica los depósitos después de repostar', 'error');
    return;
  }

  if (!ticketRef) {
    mostrarToast('El número de referencia del ticket es obligatorio', 'error');
    document.getElementById(`rp-ticket-ref-${id}`).focus();
    return;
  }
  if (importeTicketError(ticketImporte)) {
    mostrarToast(importeTicketError(ticketImporte), 'error');
    document.getElementById(`rp-ticket-importe-${id}`).focus();
    return;
  }

  const rowEl = document.getElementById(`rp-row-${id}`);

  // Aviso si el nivel indicado es menor al registrado al entregar la tarjeta
  const gAntesNum = rowEl ? parseFloat(rowEl.dataset.gasoilAntes) : NaN;
  const aAntesNum = rowEl ? parseFloat(rowEl.dataset.adblueAntes) : NaN;
  const gDespuesNum = parseFloat(gasoilDespues);
  const aDespuesNum = parseFloat(adblueDespues);
  const hayNivelMenor =
    (!isNaN(gAntesNum) && !isNaN(gDespuesNum) && gDespuesNum <= gAntesNum) ||
    (!isNaN(aAntesNum) && !isNaN(aDespuesNum) && aDespuesNum < aAntesNum);
  if (hayNivelMenor) {
    const continuar = await preguntarNivelMenorQueAntes({
      gasoilAntes: gAntesNum, gasoilDespues: gDespuesNum,
      adblueAntes: aDespuesNum < aAntesNum ? aAntesNum : NaN, adblueDespues: aDespuesNum
    });
    if (!continuar) return;
  }

  const ahora = new Date();
  const hora  = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  const btn   = rowEl ? rowEl.querySelector('.btn-confirmar-repo') : null;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando…'; }

  // Cerrar la lista y mostrar modal de progreso
  cerrarModalRepostajesPendientes();

  const modalProgreso = document.createElement('div');
  modalProgreso.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:5000;display:flex;align-items:center;justify-content:center;';
  modalProgreso.innerHTML = `
    <div style="background:white;border-radius:16px;padding:36px 32px;width:360px;max-width:94vw;text-align:center;box-shadow:0 32px 80px rgba(0,0,0,0.45);font-family:Barlow,sans-serif;animation:nv-in 0.25s cubic-bezier(.34,1.56,.64,1)">
      <div style="font-size:44px;margin-bottom:14px;">⛽</div>
      <div style="font-size:16px;font-weight:900;color:#1a1a2e;margin-bottom:8px;">Registrando devolución</div>
      <div id="repo-devol-progreso-msg" style="font-size:12px;color:#8899aa;line-height:1.6;margin-bottom:22px;">Guardando en el sistema…<br>Por favor, espere un momento.</div>
      <div style="display:flex;justify-content:center;gap:7px;align-items:center;">
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.2s"></div>
        <div style="width:9px;height:9px;border-radius:50%;background:#e8a23d;animation:dot-bounce 1.2s ease-in-out infinite;animation-delay:0.4s"></div>
      </div>
    </div>`;
  document.body.appendChild(modalProgreso);

  try {
    const resp = await fetch(API_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ accion: 'completarRepostaje', repostaje: {
        id,
        hora_devolucion: hora,
        gasoil_despues:  gasoilDespues,
        adblue_despues:  adblueDespues,
        ticket_ref:      ticketRef,
        ticket_importe:  ticketImporte,
        resp_recibe:     usuarioActual.nombre || usuarioActual.numUsuario,
      }}),
      redirect: 'follow'
    });
    const json = await resp.json();
    if (json.ok) {
      const msgEl = document.getElementById('repo-devol-progreso-msg');
      if (msgEl) msgEl.innerHTML = 'Sincronizando repostajes…<br>Un momento.';

      // Actualizar mapas locales al instante (no esperar a que Sheets refleje el cambio)
      const matKey = (matricula || '').trim().toUpperCase();
      if (matKey) {
        const previo = _repostajesPendientesMat[matKey] || {};
        _repostajesFechaMat[matKey] = {
          ...previo,
          id,
          matricula,
          hora_devolucion: hora,
          gasoil_despues:  gasoilDespues,
          adblue_despues:  adblueDespues,
          ticket_ref:      ticketRef,
          ticket_importe:  ticketImporte,
          resp_recibe:     usuarioActual.nombre || usuarioActual.numUsuario,
        };
        delete _repostajesPendientesMat[matKey];
      }
      renderTabla();

      await sincronizarRepostajesPendientes();
      await sincronizarRepostajesFecha();
      if (msgEl) msgEl.innerHTML = 'Actualizando cuadrante…';
      renderTabla();
      document.body.removeChild(modalProgreso);
      registrarAccion('REPOSTAJE', 'Completar repostaje (devolución tarjeta)', `${matricula}`);
      mostrarToast(rowEl && esEfectivo(rowEl.dataset.tarjeta) ? `✓ Repostaje en efectivo de ${matricula} completado — ${hora}` : `✓ Tarjeta GASOIL de ${matricula} devuelta — ${hora}`, 'success');
    } else {
      document.body.removeChild(modalProgreso);
      mostrarToast('⚠️ No se pudo confirmar la devolución: ' + (json.error||'error'), 'error');
    }
  } catch (e) {
    if (document.body.contains(modalProgreso)) document.body.removeChild(modalProgreso);
    mostrarToast('⚠️ Error de conexión al confirmar la devolución', 'error');
  }
}



// ════════════════════════════════════════════════════════════════════════════
// AYUDA DEL TICKET — botones «?» de Referencia ticket e Importe
// Enseña los dos tipos de ticket (normal y en modo factura) con el dato que
// hay que copiar resaltado. Los tickets están redibujados con datos de ejemplo.
// ════════════════════════════════════════════════════════════════════════════
function mostrarAyudaTicket(campo) {
  const k = campo === 'imp' ? 'imp' : 'ref';
  document.getElementById('ayuda-ticket-overlay')?.remove();

  const hl  = 'background:#fde68a;outline:2px solid #f59e0b;border-radius:3px;padding:0 2px;font-weight:700;';
  const hlc = 'background:#fde68a;outline:2px solid #f59e0b;outline-offset:-2px;';

  const ticketNormal = `
    <div style="background:#fff;border:1px solid #d9dce2;border-radius:4px;padding:12px 12px 14px;font-family:'Courier New',monospace;font-size:11px;line-height:1.55;color:#222;box-shadow:0 2px 8px rgba(0,0,0,.08);">
      <div style="text-align:center;font-weight:700;margin-bottom:6px;">VENTA</div>
      Fecha/Hora: 21/11/2026 09:03:40<br>ESTACIÓN DE SERVICIO EJEMPLO<br>Pol. Industrial · Málaga<br><br>
      Diesel:   71.54 L  136.57 Eur<br>AdBlue:   12.56 L   12.55 Eur<br><br>
      <span style="${k === 'imp' ? hl : ''}">Importe  149,12 Eur</span><br><br>
      Matrícula:  1234-ABC<br>Tarjeta: ************0000<br>Num.Transaccion: 2600000000<br>Cod.Autorizacion: 300000<br><br>
      <div style="text-align:center;">(Copia Cliente)</div>
      <div style="border-top:1px dashed #999;margin:6px 0;"></div>
      Recibo..: 0.1.0.37 21/11/2026<br>
      <span style="${k === 'ref' ? hl : ''}">Ref.....: 1658000036</span>
    </div>`;

  // Sin <table>: los estilos generales de las tablas del cuadrante la descolocaban
  const fila = (cols, celdas) => `<div style="display:grid;grid-template-columns:${cols};">${celdas}</div>`;
  const cab  = t => `<div style="background:#2f6fb7;color:#fff;font-weight:700;font-size:10px;padding:5px 6px;border-right:1px solid #5a8fd0;">${t}</div>`;
  const man  = (t, extra) => `<div style="border:1px solid #c9d6ea;margin:-1px 0 0 -1px;padding:4px 6px;min-height:20px;font-family:'Segoe Script','Comic Sans MS',cursive;font-size:13px;color:#33415c;${extra || ''}">${t}</div>`;
  const imp  = t => `<div style="border:1px solid #c9d6ea;margin:-1px 0 0 -1px;padding:5px 6px;font-family:Arial,sans-serif;font-size:10px;color:#1d3f7a;">${t}</div>`;
  const ticketFactura = `
    <div style="background:#fff;border:1px solid #c9d6ea;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.08);overflow:hidden;">
      ${fila('1fr .6fr 1.6fr .6fr', cab('Fecha de venta') + cab('Hora') + cab('Número de operación') + cab('Km'))}
      ${fila('1fr .6fr 1.6fr .6fr', man('28/11/26') + man('') +
        man(`<span style="font-family:Arial,sans-serif;font-size:13px;color:#6b7280;${k === 'ref' ? hl : ''}">114917</span>/9/2026`) + man('7159'))}
      ${fila('1.3fr .8fr .8fr .9fr', cab('Descripción') + cab('Cantidad') + cab('Precio') + cab('Importe €'))}
      ${fila('1.3fr .8fr .8fr .9fr', imp('Diesel') + man('72,9') + man("1'869") + man("136'36"))}
      ${fila('1.3fr .8fr .8fr .9fr', imp('AdBlue') + man('') + man('') + man(''))}
      ${fila('2.1fr .8fr .9fr', imp('Número de autorización: 2800000') + cab('Total €:') + man("136'36", k === 'imp' ? hlc : ''))}
    </div>`;

  const T = {
    ref: { titulo: '¿Dónde está la referencia del ticket?', sub: 'Según el ticket que te den en la gasolinera:',
           nota: 'En el ticket normal es el número de la línea <b>«Ref.»</b>, al final. En el de factura, solo el número que viene <b>impreso en gris</b> en «Número de operación» (114917), sin lo que se escribe a mano.' },
    imp: { titulo: '¿Dónde está el importe?', sub: 'Es el total pagado, con el gasoil y el AdBlue juntos:',
           nota: 'En el ticket normal es la línea <b>«Importe»</b>. En el de factura, la casilla <b>«Total €»</b>.' }
  }[k];

  const ov = document.createElement('div');
  ov.id = 'ayuda-ticket-overlay';
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:6000;display:flex;align-items:center;justify-content:center;padding:12px;';
  ov.innerHTML = `
    <div role="dialog" aria-modal="true" aria-label="${esc(T.titulo)}" style="background:#fff;border-radius:16px;width:720px;max-width:96vw;max-height:94vh;overflow:auto;box-shadow:0 24px 64px rgba(0,0,0,0.4);font-family:Barlow,sans-serif;animation:nv-in 0.2s ease-out;">
      <div style="background:#1a1a2e;padding:16px 20px;display:flex;align-items:center;gap:12px;">
        <div style="width:36px;height:36px;background:#f59e0b;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;">🧾</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:900;color:#fff;">${T.titulo}</div>
          <div style="font-size:12px;color:#cfd6e4;margin-top:2px;">${T.sub}</div>
        </div>
        <button type="button" data-cerrar aria-label="Cerrar"
          style="width:30px;height:30px;border-radius:8px;border:1.5px solid #3a3a5a;background:transparent;color:#9aa6b8;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;line-height:1;">✕</button>
      </div>
      <div style="padding:16px 20px 18px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;align-items:start;">
          <div><div style="font-size:11px;font-weight:800;color:#5b6576;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Ticket normal</div>${ticketNormal}</div>
          <div><div style="font-size:11px;font-weight:800;color:#5b6576;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px;">Ticket en modo factura</div>${ticketFactura}</div>
        </div>
        <div style="margin-top:14px;font-size:12.5px;color:#92600a;background:#fffbeb;border:1px solid #fde68a;border-radius:9px;padding:9px 12px;line-height:1.5;">${T.nota}</div>
        <div style="display:flex;justify-content:flex-end;margin-top:14px;">
          <button type="button" data-cerrar style="padding:10px 22px;background:#1a1a2e;color:#fff;border:none;border-radius:9px;font-family:Barlow,sans-serif;font-size:12px;font-weight:800;cursor:pointer;">Entendido</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  // Solo se cierra con la X o «Entendido» (no al pulsar fuera)
  ov.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = () => ov.remove());
}
