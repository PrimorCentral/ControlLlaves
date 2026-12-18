// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/analisis-acciones.js — Análisis › Historial de acciones
// ════════════════════════════════════════════════════════════════════════════
// Todo lo que hacen los usuarios (tabla log_acciones, la escribe registrarAccion en
// js/config-login.js): entrar y salir, asignar, recibir, partes, averías, bloqueos,
// repostajes, cambios en fichas, usuarios y permisos…
// Lista como las de Registros (js/listas.js): no busca hasta pulsar «Buscar».
// Permiso: analisis_acciones. Eliminar una fila: registros_eliminar.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const $ = id => document.getElementById(id);
  const MAX = 20000;
  let _filas = [];

  const CATEGORIAS = {
    SESION: 'Sesión', CUADRANTE: 'Cuadrante', INCIDENCIA: 'Incidencias', VEHICULO: 'Vehículos',
    MANTENIMIENTO: 'Mantenimiento', REPOSTAJE: 'Repostajes', ADMIN: 'Administración'
  };
  const PUNTO = { SESION: 'gris', CUADRANTE: 'ok', INCIDENCIA: 'mal', VEHICULO: 'aviso', MANTENIMIENTO: 'aviso', REPOSTAJE: 'aviso', ADMIN: 'gris' };
  const catTxt = c => CATEGORIAS[c] || (c ? c.charAt(0) + c.slice(1).toLowerCase() : '');

  /** La matrícula con la que empieza el detalle («IVECO 0248 KTK · …»), si es un vehículo de la flota o lo parece. */
  function matriculaDe(f) {
    const m = /^([A-ZÁÉÍÓÚÑ]+ \d{4} [A-Z]{3}|\d{4}[ -]?[A-Z]{3})\b/.exec(String(f.detalle || '').trim());
    return m ? m[1] : '';
  }
  function fechaHora(f) {
    const t = f.timestamp ? new Date(f.timestamp) : null;
    return t && !isNaN(t) ? t : null;
  }

  async function cargar() {
    const desde = $('ac-desde').value, hasta = $('ac-hasta').value;
    const usu = $('ac-usuario').value.trim(), cat = $('ac-categoria').value, veh = $('ac-vehiculo').value.trim(), que = $('ac-que').value.trim();
    if (desde && hasta && desde > hasta) { listaAviso('anacciones', 'La fecha inicio es posterior a la final.'); return; }
    listaAviso('anacciones', 'Buscando…');
    try {
      const filas = [];
      for (let i = 0; i < MAX; i += 1000) {
        let q = sb.from('log_acciones').select('timestamp, fecha, hora, num_usuario, nombre, categoria, accion, detalle').order('timestamp', { ascending: false });
        if (desde) q = q.gte('fecha', desde);
        if (hasta) q = q.lte('fecha', hasta);
        if (cat) q = q.eq('categoria', cat);
        if (veh) q = q.ilike('detalle', `%${veh.replace(/[%_]/g, '')}%`);
        const { data, error } = await q.range(i, i + 999);
        if (error) throw new Error(error.message);
        filas.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const palabras = s => _lstNorm(s).split(/\s+/).filter(Boolean);
      const pu = palabras(usu), pq = palabras(que);
      _filas = filas.filter(f => {
        if (pu.length) { const t = _lstNorm(`${f.nombre} ${f.num_usuario}`); if (!pu.every(p => t.includes(p))) return false; }
        if (pq.length) { const t = _lstNorm(`${f.accion} ${f.detalle}`); if (!pq.every(p => t.includes(p))) return false; }
        const m = matriculaDe(f);
        return !m || puedeVerVehiculo(m);
      });
      listaPintar('anacciones');
      if (filas.length >= MAX) mostrarToast(`Solo se muestran las ${MAX.toLocaleString('es-ES')} acciones más recientes. Acorta las fechas para ver el resto.`, 'info');
    } catch (e) {
      listaAviso('anacciones', consultaRecienCancelada() ? 'Búsqueda cancelada.' : 'No se pudo cargar: ' + e.message);
    }
  }

  /** Repite la búsqueda con un filtro cambiado (el resto, como esté). */
  function filtrarPor(id, valor) {
    $(id).value = valor;
    LISTAS.anacciones.q.value = '';
    listaBuscar('anacciones');
  }

  async function eliminar(f) {
    if (!f) return;
    const ok = await new Promise(res => {
      const ov = document.createElement('div');
      ov.className = 'af-modal';
      ov.innerHTML = `<div class="af-modal-caja" role="dialog" aria-modal="true" aria-labelledby="ac-del-t">
        <h3 id="ac-del-t">¿Eliminar esta acción del historial?</h3>
        <dl class="af-modal-datos"><dt>Cuándo</dt><dd>${esc(lstFechaHora(f.timestamp))}</dd><dt>Usuario</dt><dd>${esc(f.nombre || '—')}</dd>
          <dt>Acción</dt><dd>${esc(f.accion || '—')}</dd><dt>Detalle</dt><dd>${esc(f.detalle || '—')}</dd></dl>
        <p class="af-modal-error">No se puede deshacer.</p>
        <div class="af-modal-pie"><button type="button" class="lst-btn" data-no>Cancelar</button><button type="button" class="lst-btn pri ac-borrar" data-si>Eliminar</button></div></div>`;
      document.body.appendChild(ov);
      const fin = v => { ov.remove(); res(v); };
      ov.querySelector('[data-no]').onclick = () => fin(false);
      ov.querySelector('[data-si]').onclick = () => fin(true);
      ov.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fin(false); } });
      ov.querySelector('[data-no]').focus();
    });
    if (!ok) return;
    const { error } = await sb.from('log_acciones').delete().eq('timestamp', f.timestamp).eq('accion', f.accion);
    if (error) { mostrarToast('No se pudo eliminar: ' + error.message, 'error'); return; }
    _filas = _filas.filter(x => x !== f);
    listaPintar('anacciones');
    mostrarToast('✓ Acción eliminada del historial', 'success');
  }

  function filasVistas() {
    const d = LISTAS.anacciones, pal = _lstNorm(d.q.value).split(/\s+/).filter(Boolean);
    if (!pal.length) return _filas;
    return _filas.filter(f => { const t = _lstNorm(d.cols.map(c => c.v(f) ?? '').join(' ')); return pal.every(p => t.includes(p)); });
  }
  function csv() {
    const filas = filasVistas();
    if (!filas.length) { mostrarToast('Sin datos para exportar', 'info'); return; }
    const l = a => a.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';');
    const txt = [l(['Fecha', 'Hora', 'Nº usuario', 'Usuario', 'Categoría', 'Acción', 'Detalle']),
      ...filas.map(f => { const t = fechaHora(f); return l([t ? t.toLocaleDateString('es-ES') : f.fecha, t ? t.toLocaleTimeString('es-ES') : f.hora, f.num_usuario, f.nombre, catTxt(f.categoria), f.accion, f.detalle]); })].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }));
    a.download = `Historial de acciones ${$('ac-desde').value || ''} ${$('ac-hasta').value || ''}.csv`.replace(/\s+\.csv$/, '.csv');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function pdf() {
    const filas = filasVistas();
    if (!filas.length) { mostrarToast('Sin datos para exportar', 'info'); return; }
    if (!window.jspdf) { mostrarToast('No se pudo cargar el generador de PDF. Comprueba la conexión.', 'error'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297, H = 210, M = 10, cols = [['Fecha y hora', 30], ['Usuario', 45], ['Categoría', 24], ['Acción', 55], ['Detalle', 123]];
    const limpio = v => String(v ?? '').replace(/[–—]/g, '-').replace(/→/g, '->').replace(/[^\x20-\x7E\u00A0-\u00FF€…]/g, '');
    const filtros = [$('ac-desde').value && 'desde ' + lstFecha($('ac-desde').value), $('ac-hasta').value && 'hasta ' + lstFecha($('ac-hasta').value),
      $('ac-usuario').value && 'usuario ' + $('ac-usuario').value, $('ac-categoria').value && catTxt($('ac-categoria').value),
      $('ac-vehiculo').value && 'vehículo ' + $('ac-vehiculo').value, $('ac-que').value && '«' + $('ac-que').value + '»'].filter(Boolean).join(' · ');
    let y = 0;
    const cab = () => {
      doc.setFillColor(26, 26, 46); doc.rect(0, 0, W, 14, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(255, 255, 255);
      doc.text('HISTORIAL DE ACCIONES', M, 9.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(limpio(filtros), W - M, 9.5, { align: 'right' });
      y = 20;
      doc.setFillColor(26, 26, 46); doc.rect(M, y, W - 2 * M, 6.5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); let x = M;
      cols.forEach(([t, w]) => { doc.text(t, x + 2, y + 4.5); x += w; });
      y += 6.5;
    };
    cab();
    filas.forEach((f, i) => {
      const t = fechaHora(f);
      const v = [t ? t.toLocaleDateString('es-ES') + ' ' + t.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : `${lstFecha(f.fecha)} ${f.hora || ''}`,
        f.nombre || '', catTxt(f.categoria), f.accion || '', f.detalle || ''];
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
      const lin = v.map((x, k) => doc.splitTextToSize(limpio(x), cols[k][1] - 4));
      const alto = Math.max(...lin.map(l => l.length)) * 3.3 + 2.6;
      if (y + alto > H - 10) { doc.addPage(); cab(); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); }
      if (i % 2) { doc.setFillColor(246, 248, 251); doc.rect(M, y, W - 2 * M, alto, 'F'); }
      doc.setTextColor(26, 26, 46);
      let x = M;
      lin.forEach((l, k) => { doc.text(l, x + 2, y + 4); x += cols[k][1]; });
      y += alto;
    });
    const n = doc.getNumberOfPages(), ahora = new Date();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(91, 101, 119);
      doc.text(limpio(`Flota Primor · ${filas.length} acciones · generado el ${ahora.toLocaleDateString('es-ES')} a las ${ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`), M, H - 5);
      doc.text(`Página ${i} de ${n}`, W - M, H - 5, { align: 'right' });
    }
    doc.save('Historial de acciones.pdf');
  }

  function definir() {
    if (!$('tab-panel-anacciones')) return;
    listaDefinir('anacciones', {
      cols: [
        { t: 'Fecha y hora', v: f => { const t = fechaHora(f); return t ? t.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + t.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : `${lstFecha(f.fecha)} ${f.hora || ''}`; } },
        { t: 'Usuario', v: f => f.nombre || '', cls: 'lst-nom' },
        { t: 'Nº', v: f => f.num_usuario || '' },
        { t: 'Categoría', v: f => catTxt(f.categoria), h: f => lstPunto(PUNTO[f.categoria] || 'gris', catTxt(f.categoria) || '—') },
        { t: 'Acción', v: f => f.accion || '', cls: 'lst-nom' },
        { t: 'Detalle', v: f => f.detalle || '', cls: 'lst-largo', tit: 1 }
      ],
      datos: () => _filas,
      buscar: () => cargar(),
      vaciar: () => { _filas = []; },
      // Al pulsar «Limpiar»: la última semana
      defecto: { get 'ac-desde'() { const d = new Date(); d.setDate(d.getDate() - 7); return d.toLocaleDateString('sv'); },
                 get 'ac-hasta'() { return new Date().toLocaleDateString('sv'); } },
      vacio: 'No hay acciones con estos filtros.',
      menu: f => {
        const m = matriculaDe(f), ir = m && irAVehiculo(m);
        return [
          f.nombre && { txt: `Ver solo las acciones de ${f.nombre}`, ico: 'persona', hacer: () => filtrarPor('ac-usuario', f.nombre) },
          m && { txt: `Ver solo las acciones de ${m}`, ico: 'coche', hacer: () => filtrarPor('ac-vehiculo', m) },
          f.categoria && { txt: `Ver solo la categoría «${catTxt(f.categoria)}»`, ico: 'lista', hacer: () => filtrarPor('ac-categoria', f.categoria) },
          ir && { txt: 'Ver la ficha del vehículo', hacer: ir },
          tienePermiso('registros_eliminar') && { txt: 'Eliminar del historial', peligro: 1, hacer: () => eliminar(f) }
        ];
      }
    });
    const p = $('tab-panel-anacciones');
    p.querySelector('[data-csv]').onclick = csv;
    p.querySelector('[data-pdf]').onclick = pdf;
  }
  /** Al abrir la sección: si no hay fechas, la última semana. */
  window.analisisAccionesAbrir = function () {
    if (!$('ac-desde').value && !$('ac-hasta').value && !LISTAS.anacciones.buscado) {
      const h = new Date(), d = new Date(); d.setDate(d.getDate() - 7);
      $('ac-hasta').value = h.toLocaleDateString('sv'); $('ac-desde').value = d.toLocaleDateString('sv');
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', definir); else definir();
})();
