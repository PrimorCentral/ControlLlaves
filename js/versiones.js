// ════════════════════════════════════════════════════════════════════════════
// SISTEMA DE VERSIONES — Control de actualizaciones forzadas
//
// La versión SOLO se escribe en version.json. Nada más.
//
// Cómo funciona:
//   1. Al abrir la app se lee version.json: esa es la versión de esta página
//      (se guarda en window.APP_VERSION y en <meta name="app-version">).
//   2. Cada 2 minutos (y al volver a la pestaña) se vuelve a leer version.json.
//   3. Si el número publicado es mayor → aviso obligatorio de actualizar.
//
// Para publicar una versión: sube primero los archivos cambiados y, al final,
// version.json con el número nuevo. Los archivos llegan siempre frescos porque
// el service worker (sw.js) pregunta al servidor si han cambiado; ya no hace
// falta poner "?v=" en index.html.
// ════════════════════════════════════════════════════════════════════════════

(function() {
  const VERSION_JSON_URL = 'version.json';
  const CHECK_INTERVAL_MS = 2 * 60 * 1000;   // cada 2 minutos
  const ESPERA_ACTUALIZAR_S = 10;            // «Actualizar dentro de 10 segundos»

  let versionLocal = null;   // versión publicada cuando se abrió esta página
  let yaAvisado = false;     // el aviso de actualizar solo se lanza una vez

  async function leerVersionPublicada() {
    try {
      const resp = await fetch(VERSION_JSON_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!resp.ok) return null;
      const data = await resp.json();
      return data && data.version ? String(data.version).trim() : null;
    } catch (e) { return null; }
  }

  function fijarVersionLocal(v) {
    versionLocal = v;
    window.APP_VERSION = v;
    let meta = document.querySelector('meta[name="app-version"]');
    if (!meta) { meta = document.createElement('meta'); meta.name = 'app-version'; document.head.appendChild(meta); }
    meta.setAttribute('content', v);
    const badge = document.getElementById('login-version-badge');
    if (badge) badge.textContent = 'v ' + v;
    document.dispatchEvent(new CustomEvent('app-version', { detail: v }));
  }

  // ── Comparar versiones semánticas (X.Y.Z) ────────────────────────────────
  // Devuelve true si remota > local
  function esVersionMayor(remota, local) {
    const parse = v => v.replace(/[^0-9.]/g, '').split('.').map(Number);
    const [rMaj, rMin, rPat] = parse(remota);
    const [lMaj, lMin, lPat] = parse(local);
    if (rMaj !== lMaj) return rMaj > lMaj;
    if (rMin !== lMin) return rMin > lMin;
    return rPat > lPat;
  }

  // ── Ventana de actualización (la misma que en SALIDAS) ────────────────────
  // Obligatoria: no se cierra con Escape ni pulsando fuera. Solo se puede
  // actualizar ya o dentro de 10 segundos.
  function mostrarModalActualizacion(versionRemota) {
    const modal = document.getElementById('modal-nueva-version');
    if (!modal) return;
    // Si hay una ventana abierta (una incidencia, un repostaje…) no se le quita
    // de encima a quien la está rellenando: se reintenta a los 15 segundos.
    if (hayVentanaAbierta()) {
      setTimeout(() => mostrarModalActualizacion(versionRemota), 15000);
      return;
    }
    // «Acerca de» es solo informativa: si estaba abierta, se cierra.
    const acerca = document.getElementById('acercaDeModalOverlay');
    if (acerca && acerca.classList.contains('show')) document.getElementById('btnAcercaDeCerrar').click();

    document.getElementById('actVersionActual').textContent = 'v' + versionLocal;
    document.getElementById('actVersionNueva').textContent  = 'v' + versionRemota;
    document.getElementById('actChapaVersion').textContent  = 'v' + versionRemota;
    document.getElementById('actVersiones').hidden = false;
    document.getElementById('btnActualizarAhora').onclick = forzarActualizacion;
    document.getElementById('btnActualizarLuego').onclick = actualizarDentroDe;
    abrirVentana();
  }

  function abrirVentana() {
    document.getElementById('modal-nueva-version').classList.add('visible');
    document.getElementById('actCaja').focus();
    document.addEventListener('keydown', bloquearTeclado, true);
  }

  function cerrarVentana() {
    document.getElementById('modal-nueva-version').classList.remove('visible');
    document.removeEventListener('keydown', bloquearTeclado, true);
  }

  // Con la ventana abierta no se puede escribir en lo que hay detrás
  function bloquearTeclado(e) {
    const modal = document.getElementById('modal-nueva-version');
    if (modal && !modal.contains(e.target)) {
      e.stopPropagation();
      e.preventDefault();
    }
  }

  // ¿Hay alguna ventana abierta encima de la app? El Panel Admin no cuenta (se
  // puede quedar abierto todo el día), pero sí las ventanas que se abren en él.
  function hayVentanaAbierta() {
    const login = document.getElementById('pantalla-login');
    if (login && !login.classList.contains('oculto')) return false;
    const sel = '.modal-overlay.open:not(#modal-admin), #modal-ficha-vehiculo.visible, #modal-visor-doc.visible, ' +
      '#modal-cambio-clave.visible, #modal-devol-pendientes.visible, #modal-ficha-conductor, ' +
      ['body > div', '#modal-admin div'].map(d =>
        d + '[style*="position:fixed"][style*="inset:0"], ' + d + '[style*="position: fixed"][style*="inset: 0"]').join(', ');
    return [...document.querySelectorAll(sel)].some(el => {
      if (!el.getClientRects().length) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.opacity !== '0' && cs.pointerEvents !== 'none';
    });
  }

  // ── «Actualizar dentro de 10 segundos» ───────────────────────────────────
  // Se cierra la ventana para que dé tiempo a guardar y arriba sale una franja
  // con la cuenta atrás. Al llegar a 0 se actualiza.
  function actualizarDentroDe() {
    cerrarVentana();
    const fin = Date.now() + ESPERA_ACTUALIZAR_S * 1000;
    const franja = document.createElement('div');
    franja.className = 'act-cuenta-atras';
    franja.setAttribute('role', 'status');
    franja.innerHTML =
      '<span class="act-cuenta-num">' + ESPERA_ACTUALIZAR_S + '</span>' +
      '<span class="act-cuenta-txt"><b>La app se actualiza en <span data-seg>' + ESPERA_ACTUALIZAR_S + ' segundos</span></b>' +
      '<small>Guarda lo que estés haciendo</small></span>' +
      '<button type="button">Actualizar ya</button>';
    document.body.appendChild(franja);

    let hecho = false;
    const lanzar = () => {
      if (hecho) return;
      hecho = true;
      clearInterval(reloj);
      franja.remove();
      abrirVentana();
      forzarActualizacion();
    };
    const reloj = setInterval(() => {
      const quedan = Math.ceil((fin - Date.now()) / 1000);
      if (quedan <= 0) { lanzar(); return; }
      franja.querySelector('.act-cuenta-num').textContent = quedan;
      franja.querySelector('[data-seg]').textContent = quedan + (quedan === 1 ? ' segundo' : ' segundos');
    }, 250);
    franja.querySelector('button').onclick = lanzar;
  }

  // ── Comprobar si hay versión nueva ───────────────────────────────────────
  async function comprobarVersion() {
    if (yaAvisado) return;
    const versionRemota = await leerVersionPublicada();
    if (!versionRemota) return;                 // sin conexión: se reintentará
    if (!versionLocal) { fijarVersionLocal(versionRemota); return; }
    if (!yaAvisado && esVersionMayor(versionRemota, versionLocal)) {
      yaAvisado = true;
      mostrarModalActualizacion(versionRemota);
      clearInterval(checkTimer);                // ya solo queda actualizar
    }
  }

  // Al abrir: la versión publicada en este momento es la de esta página
  comprobarVersion();
  var checkTimer = setInterval(comprobarVersion, CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'visible') comprobarVersion();
  });

})();

// ── Actualizar: el perro echa a correr, se limpia la caché y se recarga ────
async function forzarActualizacion() {
  const DURACION_MINIMA_MS = 3500;   // para que se llegue a ver la animación
  const DURACION_MAXIMA_MS = 8000;   // si algo se queda colgado (red lenta), se recarga igual
  const espera = ms => new Promise(r => setTimeout(r, ms));

  const btn = document.getElementById('btnActualizarAhora');
  btn.disabled = true;
  btn.textContent = 'Actualizando…';
  document.getElementById('btnActualizarLuego').style.display = 'none';
  document.getElementById('actCaja').classList.add('actualizando');
  document.getElementById('actEscena').style.setProperty('--vel', '2.4');
  document.getElementById('actMensaje').textContent = 'Descargando la nueva versión… no cierres la aplicación.';

  await Promise.all([
    espera(DURACION_MINIMA_MS),
    Promise.race([limpiarCacheApp(), espera(DURACION_MAXIMA_MS)]),
  ]);

  window._recargaSinAviso = true; // que no salga «¿Desea salir de la aplicación?»
  window.location.href = window.location.href.split('?')[0].split('#')[0] + '?v=' + Date.now();
}

async function limpiarCacheApp() {
  try {
    // Pedir al navegador que revise también el service worker
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.update().catch(() => {})));
    }
    // Refrescar en la caché del navegador los archivos propios de la app
    const urls = [...document.querySelectorAll('script[src], link[rel="stylesheet"][href]')]
      .map(el => el.src || el.href)
      .filter(u => u && new URL(u, location.href).origin === location.origin);
    await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map(n => caches.delete(n)));
    }
  } catch (e) { /* recargamos igualmente */ }
}
