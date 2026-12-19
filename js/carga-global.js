// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/carga-global.js — Ventana «Cargando…» (como la de SALIDAS)
// ════════════════════════════════════════════════════════════════════════════
// Una sola ventana para todo (#modal-cargando, index.html), igual que la de SALIDAS:
// tarjeta blanca, ruedita naranja y «Cargando…».
//  - Al cargar el cuadrante sale al momento (mostrarCargando, js/carga-sync.js).
//  - En cualquier otra consulta que se lance al pulsar algo (buscar en una lista, abrir
//    una ficha, guardar…) sale si tarda más de un momento (CARGA_RETARDO_MS), para que
//    lo rápido no haga parpadear la pantalla.
//  - Vigía: mientras haya en pantalla un «Cargando…/Buscando…» de los de cada pantalla
//    (clase .cargando-linea), la ventana cuenta como una carga más. Esos textos siguen
//    en su sitio guardando el hueco, pero no se ven.
//  - Si a los 10 s (CARGA_LENTA_MS) sigue cargando, añade «Está tardando más de lo normal»
//    y el botón «Cancelar», que corta las consultas en marcha y cierra la ventana.
// Las consultas de fondo (refresco automático del cuadrante cada 15 s, latido de la sesión…)
// no la encienden: van marcadas como de fondo (FUNCIONES_DE_FONDO), aunque coincidan con una
// pulsación; y cualquier otra sin una pulsación reciente (CARGA_GESTO_MS) tampoco.
// El correo tiene su propia ventana («Enviando correo…») y no pasa por aquí.
// ════════════════════════════════════════════════════════════════════════════
const CARGA_RETARDO_MS = 250;
const CARGA_LENTA_MS   = 10000;
const CARGA_GESTO_MS   = 2500;

let _cgContador = 0;          // consultas «de primer plano» en marcha
let _cgCuadrante = false;     // está la carga del cuadrante (mostrarCargando)
let _cgTMostrar = null, _cgTOcultar = null, _cgTLenta = null;
let _cgUltimoGesto = 0;
let _cgCanceladaEn = 0;
let _cgAbort = new AbortController();
let _cgFondo = 0;            // tareas automáticas en marcha
let _cgEnPulsacion = false;  // se está atendiendo una pulsación (hasta que acaba ese turno)
let _cgFinPrimerPlano = 0;   // cuándo acabó la última consulta de primer plano

/** Ejecuta una tarea automática sin que sus consultas enciendan la ventana. */
async function enSegundoPlano(tarea) {
  _cgFondo++;
  try { return await tarea(); } finally { _cgFondo--; }
}
const FUNCIONES_DE_FONDO = ['syncSilencioso', 'enviarHeartbeat', 'mantCargarResumen', 'sincronizarOrdenesImpresas'];
addEventListener('load', () => FUNCIONES_DE_FONDO.forEach(n => {
  const f = window[n];
  if (typeof f === 'function' && !f._deFondo) { window[n] = function (...a) { return enSegundoPlano(() => f.apply(this, a)); }; window[n]._deFondo = true; }
}));

['pointerdown', 'keydown', 'change', 'submit'].forEach(t => addEventListener(t, e => {
  // Pulsar «Cancelar» no cuenta: lo que se lance al cancelar no debe volver a abrirla
  if (e.isTrusted && !(e.target && e.target.closest && e.target.closest('#modal-cargando'))) {
    _cgUltimoGesto = Date.now();
    _cgEnPulsacion = true;
    setTimeout(() => { _cgEnPulsacion = false; }, 0);
  }
}, true));

/** Durante 5 s después de cancelar, los errores que provoque el corte no se enseñan. */
function consultaRecienCancelada() { return Date.now() - _cgCanceladaEn < 5000; }

const _cgModal = () => document.getElementById('modal-cargando');

function _cgPintar() {
  const m = _cgModal();
  if (!m) return;
  if (!m.classList.contains('visible')) {
    m.classList.remove('lento');
    m.classList.add('visible');
    clearTimeout(_cgTLenta);
    _cgTLenta = setTimeout(() => { if (_cgContador || _cgCuadrante) m.classList.add('lento'); }, CARGA_LENTA_MS - (_cgCuadrante ? 0 : CARGA_RETARDO_MS));
  }
}
function _cgQuitar() {
  clearTimeout(_cgTMostrar); clearTimeout(_cgTLenta); clearTimeout(_cgTOcultar);
  _cgTMostrar = _cgTLenta = _cgTOcultar = null;
  const m = _cgModal();
  if (m) m.classList.remove('visible', 'lento');
}

function mostrarCargandoGlobal() {
  _cgContador++;
  clearTimeout(_cgTOcultar); _cgTOcultar = null;
  if (_cgCuadrante || _cgTMostrar || (_cgModal() && _cgModal().classList.contains('visible'))) return;
  _cgTMostrar = setTimeout(() => { _cgTMostrar = null; if (_cgContador) _cgPintar(); }, CARGA_RETARDO_MS);
}
function ocultarCargandoGlobal() {
  _cgContador = Math.max(0, _cgContador - 1);
  if (_cgContador || _cgCuadrante) return;
  // Un momento de margen: si enseguida empieza otra consulta (guardar y luego recargar), no parpadea
  clearTimeout(_cgTOcultar);
  _cgTOcultar = setTimeout(() => { if (!_cgContador && !_cgCuadrante) _cgQuitar(); }, 150);
}

/** La carga del cuadrante (js/carga-sync.js): sale al momento, con su barra. */
function cargaCuadranteEmpieza() { _cgCuadrante = true; clearTimeout(_cgTMostrar); _cgTMostrar = null; _cgPintar(); }
function cargaCuadranteTermina() { _cgCuadrante = false; if (!_cgContador) _cgQuitar(); }

/** Envuelve una carga (función que devuelve una promesa) con la ventana, aunque no venga de una pulsación. */
async function conCargaGlobal(carga) {
  mostrarCargandoGlobal();
  try { return await (typeof carga === 'function' ? carga() : carga); }
  finally { ocultarCargandoGlobal(); }
}

/** fetch del cliente de Supabase (js/config-supabase.js): se puede cortar y, si viene de una pulsación, enciende la ventana. */
function fetchCancelable(url, opciones) {
  opciones = opciones || {};
  const corte = _cgAbort.signal;
  let signal = corte;
  if (opciones.signal) {
    if (typeof AbortSignal.any === 'function') signal = AbortSignal.any([opciones.signal, corte]);
    else {
      const c = new AbortController(), cortar = () => c.abort();
      if (opciones.signal.aborted || corte.aborted) c.abort();
      opciones.signal.addEventListener('abort', cortar, { once: true });
      corte.addEventListener('abort', cortar, { once: true });
      signal = c.signal;
    }
  }
  const p = fetch(url, Object.assign({}, opciones, { signal }));
  const correo = /\/functions\/v1\//.test(String(url));   // tiene su propia ventana
  // Con una tarea automática en marcha no basta con que haya un clic reciente (sus consultas van
  // seguidas y alguna coincidiría con el clic): solo cuenta lo que sale del propio clic, o lo que
  // va justo detrás de otra consulta de primer plano (guardar y luego recargar)
  const deFondo = _cgFondo > 0 && !_cgEnPulsacion && !_cgContador && Date.now() - _cgFinPrimerPlano > 200;
  // Encadenada: va justo detrás (o a la vez) de otra de primer plano, aunque el clic quede lejos
  // (una carga con varios pasos seguidos no debe apagar la ventana a mitad)
  const encadenada = !deFondo && (_cgContador > 0 || Date.now() - _cgFinPrimerPlano < 300);
  if (correo || deFondo || (!encadenada && Date.now() - _cgUltimoGesto > CARGA_GESTO_MS)) return p;
  mostrarCargandoGlobal();
  return p.finally(() => { _cgFinPrimerPlano = Date.now(); ocultarCargandoGlobal(); });
}

/** «Cancelar»: corta lo que esté en marcha, cierra la ventana y avisa. */
function cancelarCargaGlobal() {
  _cgCanceladaEn = Date.now();
  const anterior = _cgAbort;
  _cgAbort = new AbortController();
  anterior.abort();
  // Los «Cargando…» que haya ahora en pantalla ya no vuelven a encender la ventana
  _cgCargasVisibles().forEach(el => _CG_DESCARTADAS.add(el));
  _cgVigiaActiva = false;
  _cgContador = 0;
  _cgCuadrante = false;
  _cgQuitar();
  if (typeof mostrarToast === 'function') mostrarToast('✕ Consulta cancelada');
}

// ── Vigía (como en SALIDAS) ──────────────────────────────────────────────────
// Cualquier «Cargando…/Buscando…» de una pantalla lleva la clase .cargando-linea
// (o es la capa «Comprobando órdenes…»). Mientras haya uno visible, la ventana sale.
const _CG_SELECTOR = '.cargando-linea, #carga-orden-overlay.visible';
const _CG_DESCARTADAS = new WeakSet();
let _cgVigiaActiva = false, _cgVigiaPendiente = false;

function _cgCargasVisibles() {
  return Array.prototype.filter.call(document.querySelectorAll(_CG_SELECTOR),
    el => el.isConnected && el.getClientRects().length > 0);
}
function _cgRevisarVigia() {
  _cgVigiaPendiente = false;
  const hay = _cgCargasVisibles().some(el => !_CG_DESCARTADAS.has(el));
  if (hay && !_cgVigiaActiva) { _cgVigiaActiva = true; mostrarCargandoGlobal(); }
  else if (!hay && _cgVigiaActiva) { _cgVigiaActiva = false; ocultarCargandoGlobal(); }
}
function _cgProgramarVigia() {
  if (_cgVigiaPendiente) return;
  _cgVigiaPendiente = true;
  (window.requestAnimationFrame || setTimeout)(_cgRevisarVigia);
}

/** Marca como «cargando» los avisos de texto que empiezan por Cargando/Buscando/Comprobando/Calculando. */
const _CG_TXT_CARGA = /^\s*(⏳\s*)?(Cargando|Buscando|Comprobando|Calculando)\b/i;
function esTextoCarga(txt) { return _CG_TXT_CARGA.test(String(txt || '')); }

(function _cgArrancarVigia() {
  function enganchar() {
    new MutationObserver(_cgProgramarVigia).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden']
    });
    _cgProgramarVigia();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar);
  else enganchar();
})();
