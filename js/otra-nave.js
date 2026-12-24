// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/otra-nave.js — VEHÍCULO DE OTRA NAVE
//
// Quien tiene limitadas las «Naves que ve» (js/permisos.js) no ve en su cuadrante los
// vehículos de las demás. Pero un camión de Cartama puede venir a repostar a Gaite, o
// averiarse allí. Desde esta ventana se busca por matrícula o chofer y se puede:
//   · dar la tarjeta de repostaje (solo si tiene chofer en este turno, como en el cuadrante)
//   · recoger la tarjeta
//   · registrar una incidencia, avería o accidente
// Nada más: ni asignarlo ni recibir sus llaves. Cada botón sale si tiene ese permiso.
// Se abre desde la barra de iconos (js/menu.js) y, en el móvil, desde el menú lateral.
// ════════════════════════════════════════════════════════════════════════════

// De qué nave es cada tarjeta: la cuenta de «sin devolver» es solo de las de su nave.
// Si se da de alta una tarjeta nueva, se añade aquí (mientras no esté, la ven todas las naves).
const TARJETAS_NAVE = { 1: 'GAITE', 2: 'GAITE', 3: 'GAITE', 4: 'GAITE', 5: 'PTA', 6: 'PTA' };

function puedeOtraNave() {
  return !!usuarioActual && !!navesVisibles() && tienePermiso('gasoil_entregar', 'gasoil_devolver', 'inc_registrar');
}

/** Vehículos de las naves que no ve: [{ v, nave }] */
function _otraNaveVehiculos() {
  return GRUPOS.filter(g => !puedeVerNave(g.nombre))
    .flatMap(g => (g.vehiculos || []).filter(v => !v.archivado).map(v => ({ v, nave: g.nombre })));
}
const _otraNaveTarjeta = mat => _repostajesPendientesMat[String(mat).trim().toUpperCase()];

/** Los de otras naves que tienen sin devolver una tarjeta de la suya. */
function otraNavePendientes() {
  if (!puedeOtraNave() || !tienePermiso('gasoil_entregar', 'gasoil_devolver')) return [];
  const suya = String(usuarioActual.rol || '').toUpperCase();
  return _otraNaveVehiculos().filter(({ v }) => {
    const r = _otraNaveTarjeta(v.matricula);
    if (!r) return false;
    if (esEfectivo(r.num_tarjeta)) return r.resp_entrega === usuarioActual.nombre;   // sin tarjeta que recoger
    const nave = TARJETAS_NAVE[String(r.num_tarjeta || '').trim()];
    return !nave || nave === suya || puedeVerNave(nave) || r.resp_entrega === usuarioActual.nombre;
  });
}

(function () {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.id = 'modal-otra-nave';
  ov.innerHTML = `
    <div class="on-caja" role="dialog" aria-modal="true" aria-labelledby="on-tit">
      <div class="on-cab">
        <div><h2 id="on-tit">Vehículo de otra nave</h2><p>Para dar o recoger la tarjeta de repostaje, o registrar una incidencia</p></div>
        <button type="button" class="mant-anadir-x" data-on="cerrar" aria-label="Cerrar">✕</button>
      </div>
      <div class="on-cuerpo">
        <input type="search" id="on-buscar" placeholder="Escribe la matrícula o el nombre del chofer…" aria-label="Matrícula o nombre del chofer" autocomplete="off">
        <div id="on-lista" aria-live="polite"></div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const input = ov.querySelector('#on-buscar'), lista = ov.querySelector('#on-lista');
  const limpio = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const MAX = 8;

  function fila({ v, nave }) {
    const mat = v.matricula, d = getDato(mat), chofer = String(d.operario || '').trim();
    const pend = _otraNaveTarjeta(mat);
    const delDia = _repostajesFechaMat[String(mat).trim().toUpperCase()];
    // Mismas reglas que la columna «Nº tarjeta» del cuadrante
    const yaReposto = !pend && (delDia ? !delDia.sin_repostar && delDia.num_tarjeta : String(d.num_tarjeta || '').trim());
    const turno = turnoActual === 'MANANA' ? 'turno de mañana' : 'turno de tarde';
    let txt, gris = false, boton = '';
    if (pend) {
      const hora = String(pend.hora_entrega || '').slice(0, 5);
      const dia = pend.fecha && String(pend.fecha).slice(0, 10) !== _registroHoyISO() ? ' del ' + String(pend.fecha).slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '';
      txt = `${pend.usuario_chofer || chofer || 'Sin chofer'} · ${tarjetaTxt(pend.num_tarjeta)}${hora ? ` desde las ${hora}${dia}` : dia}`;
      if (tienePermiso('gasoil_devolver')) boton = '<button type="button" class="dev" data-on="devolver">↩ ' + (esEfectivo(pend.num_tarjeta) ? 'Completar repostaje' : 'Devolver tarjeta') + '</button>';
    } else if (!esFechaHoy()) {
      txt = 'Estás viendo otro día: pon la fecha de hoy para repostar'; gris = true;
    } else if (!chofer) {
      txt = v.bloqueado ? 'No disponible: está bloqueado' : `Sin chofer en el ${turno}: lo tiene que asignar ${nave}`; gris = true;
    } else {
      txt = `${chofer} · ${turno}` + (yaReposto ? ` · ya repostó ${esEfectivo(yaReposto) ? 'en efectivo' : 'con la tarjeta ' + yaReposto}` : '');
      if (!yaReposto && tienePermiso('gasoil_entregar')) boton = '<button type="button" class="repo" data-on="repostar">⛽ Repostaje</button>';
    }
    return `<div class="on-fila${pend ? ' pend' : ''}" data-mat="${esc(mat)}">
      <div class="on-datos">
        <div><b>${esc(mat)}</b><span>NAVE ${esc(nave)}</span><em>${esc(v.tipo || '')}</em></div>
        <p${gris ? ' class="gris"' : ''}>${esc(txt)}</p>
      </div>
      <div class="on-bots">${boton}${tienePermiso('inc_registrar') ? '<button type="button" data-on="incidencia">⚠️ Incidencia</button>' : ''}</div>
    </div>`;
  }

  function pintar() {
    const q = limpio(input.value).trim(), pegado = q.replace(/[\s-]/g, '');
    const tit = t => `<h3>${t}</h3>`, nota = t => `<p class="on-nota">${t}</p>`;
    if (!q) {
      const p = otraNavePendientes();
      lista.innerHTML = p.length ? tit('Con la tarjeta sin devolver') + p.map(fila).join('') : nota('Escribe arriba para buscar en las demás naves.');
      return;
    }
    const casa = v => limpio(v.matricula).replace(/[\s-]/g, '').includes(pegado) || limpio(getDato(v.matricula).operario).includes(q)
      || limpio((_otraNaveTarjeta(v.matricula) || {}).usuario_chofer).includes(q);
    const r = _otraNaveVehiculos().filter(x => casa(x.v));
    const enLaSuya = gruposVisibles().some(g => g.vehiculos.some(v => !v.archivado && casa(v)));
    lista.innerHTML = (r.length
      ? tit(`${r.length} vehículo${r.length === 1 ? '' : 's'} encontrado${r.length === 1 ? '' : 's'}`) + r.slice(0, MAX).map(fila).join('') +
        (r.length > MAX ? nota(`Y ${r.length - MAX} más: escribe algo más para afinar.`) : '')
      : enLaSuya ? '' : nota('No hay ningún vehículo con esa matrícula ni con ese chofer en este turno.')) +
      (enLaSuya ? nota(r.length ? 'También hay en tu cuadrante.' : 'Ese lo tienes en tu cuadrante.') : '');
  }

  window.abrirOtraNave = async function () {
    if (!puedeOtraNave()) { avisoSinPermiso(); return; }
    input.value = '';
    pintar();
    ov.classList.add('open');
    input.focus();
    // Por si otra persona acaba de dar o recoger una tarjeta
    await Promise.all([sincronizarRepostajesPendientes(), sincronizarRepostajesFecha()]);
    if (ov.classList.contains('open')) pintar();
  };
  window.cerrarOtraNave = function () { ov.classList.remove('open'); };

  input.addEventListener('input', pintar);
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-on]');
    if (!b) return;   // un clic fuera NO cierra la ventana, como en las demás
    const f = b.closest('.on-fila'), mat = f && f.dataset.mat;
    cerrarOtraNave();
    switch (b.dataset.on) {
      case 'repostar':   abrirModalRepostajeConMat(mat); break;
      case 'devolver':   abrirDevolucionDirecta(_otraNaveTarjeta(mat)); break;
      case 'incidencia': mantMenuAnadir(null, mat); break;
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) cerrarOtraNave(); });

  // En el móvil, en el menú lateral, debajo de las incidencias
  const bm = document.createElement('button');
  bm.className = 'btn-action btn-secondary';
  bm.id = 'btn-otra-nave';
  bm.type = 'button';
  bm.onclick = () => { if (window._mobToggle && document.querySelector('.sidebar.mob-abierto')) window._mobToggle(); abrirOtraNave(); };
  document.getElementById('btn-incidencias-pendientes').after(bm);

  function pintarBotonMovil() {
    const n = otraNavePendientes().length, txt = `⛽ Otra nave${n ? ` · ${n} sin devolver` : ''}`;
    if (bm.textContent !== txt) bm.textContent = txt;
    bm.style.display = puedeOtraNave() ? '' : 'none';
  }
  const aplicar = window.aplicarPermisosUI;
  window.aplicarPermisosUI = function () {
    aplicar();
    pintarBotonMovil();
    if (!puedeOtraNave()) cerrarOtraNave();
  };
  const sincronizar = window.sincronizarRepostajesPendientes;
  window.sincronizarRepostajesPendientes = async function () { await sincronizar(); pintarBotonMovil(); };
  pintarBotonMovil();
})();
