// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/carga-global.js — Ventana «Cargando…» (como la de SALIDAS)
// ════════════════════════════════════════════════════════════════════════════
// Es la misma ventana que la de «Cargando cuadrante» (#modal-cargando, index.html):
//  - Al cargar el cuadrante sale como siempre, con su barra (mostrarCargando, js/carga-sync.js).
//  - En cualquier otra consulta que se lance al pulsar algo (buscar en una lista, abrir
//    una ficha, guardar…) sale en pequeño, «Cargando…». Solo si tarda más de un momento
//    (CARGA_RETARDO_MS), para que lo rápido no haga parpadear la pantalla.
//  - Si a los 10 s (CARGA_LENTA_MS) sigue cargando, añade «Está tardando más de lo normal»
//    y el botón «Cancelar», que corta las consultas en marcha y cierra la ventana.
// Las consultas de fondo (refresco automático del cuadrante cada 15 s, latido de la sesión…)
// no la encienden: van marcadas como de fondo (FUNCIONES_DE_FONDO), aunque coincidan con una
// pulsación; y cualquier otra sin una pulsación reciente (CARGA_GESTO_MS) tampoco.
// El correo tiene su propia ventana («Enviando correo…») y no pasa por aquí.
// ════════════════════════════════════════════════════════════════════════════
const CARGA_RETARDO_MS = 300;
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
  m.classList.toggle('general', !_cgCuadrante);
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
  if (m) m.classList.remove('visible', 'lento', 'general');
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
function cargaCuadranteTermina() { _cgCuadrante = false; if (_cgContador) { _cgModal().classList.add('general'); } else _cgQuitar(); }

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
  if (correo || deFondo || Date.now() - _cgUltimoGesto > CARGA_GESTO_MS) return p;
  mostrarCargandoGlobal();
  return p.finally(() => { _cgFinPrimerPlano = Date.now(); ocultarCargandoGlobal(); });
}

/** «Cancelar»: corta lo que esté en marcha, cierra la ventana y avisa. */
function cancelarCargaGlobal() {
  _cgCanceladaEn = Date.now();
  const anterior = _cgAbort;
  _cgAbort = new AbortController();
  anterior.abort();
  _cgContador = 0;
  _cgCuadrante = false;
  _cgQuitar();
  if (typeof mostrarToast === 'function') mostrarToast('✕ Búsqueda cancelada');
}
