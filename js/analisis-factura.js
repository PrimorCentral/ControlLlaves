// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/analisis-factura.js — Análisis › Factura del gasoil
// ════════════════════════════════════════════════════════════════════════════
// Se sube el PDF de la factura mensual de Moeve (con su extracto) y se compara,
// cobro a cobro, con los repostajes apuntados en la app. Como «Importar cobros»
// de GIDT: el PDF se lee en el navegador (pdf.js, js/pdfjs-loader.js), no se
// sube ni se guarda en ningún sitio, y no se cambia nada.
//
// · Cada línea del extracto es un cobro: tarjeta (PAN), fecha y hora, producto,
//   litros e «IMPORTE OPERACIÓN» (lo que pone el ticket, sin el descuento, que es
//   lo que se apunta en la app). Si se echa gasoil y AdBlue es UN ticket en la app,
//   pero en la factura son dos líneas: las líneas de la misma tarjeta y la misma
//   hora se suman y cuentan como un solo repostaje.
// · La tarjeta se reconoce por su número (Tarjetas gasoil). Si una no está dada de
//   alta, se deduce por los repostajes que cuadran y se ofrece guardar su número.
// · Cruce: mismo día y mismo importe → «Cuadra». Mismo día, misma tarjeta y a menos
//   de 3 horas, pero otro importe → «Importe distinto». Si no, «Cobrado y no apuntado».
//   Lo apuntado en la app en esas fechas que no sale en la factura → «Apuntado y no cobrado».
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const $ = id => document.getElementById(id);
  const TOLERANCIA = 0.02, MARGEN_MIN = 180;
  let _res = null, _factura = null, _filas = [], _pestana = 'raro', _estado = null;   // _estado: solo ese tipo (al pinchar una cifra)
  const _orden = {};

  const eur = (v, d = 2) => v == null || isNaN(v) ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }) + ' €';
  const num = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.'));
  const esNum = s => /^-?[\d.]+,\d+$|^-?\d+$/.test(s);
  const minutos = h => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const fin4 = pan => '…' + String(pan || '').slice(-4);
  const iso = f => f.split('-').reverse().join('-');      // 03-11-2026 → 2026-11-03

  // ── Leer el PDF ───────────────────────────────────────────────────────────
  async function pdfjs() {
    for (let i = 0; i < 50 && !window._pdfjs; i++) await new Promise(r => setTimeout(r, 200));
    if (!window._pdfjs) throw new Error('no se pudo cargar el lector de PDF. Comprueba la conexión.');
    return window._pdfjs;
  }
  /** Líneas de texto, en orden, juntando los trozos que están a la misma altura. */
  async function lineasDelPdf(archivo) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const tc = await (await doc.getPage(p)).getTextContent();
      const filas = [];
      tc.items.forEach(it => {
        if (!it.str || !it.str.trim()) return;
        const y = it.transform[5], x = it.transform[4];
        let f = filas.find(f => Math.abs(f.y - y) < 2.5);
        if (!f) filas.push(f = { y, items: [] });
        f.items.push({ x, s: it.str.trim() });
      });
      filas.sort((a, b) => b.y - a.y).forEach(f => out.push(f.items.sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ')));
    }
    return out;
  }
  /** De las líneas, la cabecera de la factura y los cobros del extracto. */
  function leerFactura(lineas) {
    const sin = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
    const cab = { numero: '', fecha: '', hasta: '', total: null, descuento: null, subtotal: null };
    const cobros = [];
    let pan = null;
    lineas.forEach(l => {
      const s = sin(l);
      let m;
      if (!cab.numero && (m = /\b(BA\d{10,})\s+(\d{2}-\d{2}-\d{4})/.exec(s))) { cab.numero = m[1]; cab.fecha = m[2]; }
      if (!cab.hasta && (m = /(?:RECIBIDAS|EXTRACTO) HASTA:?\s*(\d{2}-\d{2}-\d{4})/i.exec(s))) cab.hasta = m[1];
      if (cab.subtotal == null && (m = /^SUBTOTAL\s+([\d.]+,\d{2})$/.exec(s))) cab.subtotal = num(m[1]);
      if (cab.total == null && (m = /TOTAL DOCUMENTO\s+EUR\s+([\d.]+,\d{2})/.exec(s))) cab.total = num(m[1]);
      if (cab.descuento == null && (m = /^DESCUENTO\s+[\d,]+\s+(-[\d.]+,\d{2})/.exec(s))) cab.descuento = num(m[1]);
      if (/^TOTAL\b/.test(s)) return;
      if ((m = /PAN:\s*(\d{12,19})/.exec(s))) { pan = m[1]; return; }
      m = /^(.*?)\s(\d{2}-\d{2}-\d{4})\s(\d{2}:\d{2})\s(.+)$/.exec(s);
      if (!m || !pan) return;
      const t = m[4].split(' ');
      const i = t.findIndex(esNum);
      if (i < 1) return;
      const concepto = t.slice(0, i).join(' '), n = t.slice(i);
      const k = n.findIndex(x => /EUR\/L/i.test(x));
      // [km] litros pvp importe_operación pvp_aplicado importe_aplicado [dto. oferta] dto_monolito importe_total iva …
      let antes = k >= 0 ? n.slice(0, k) : n.slice(0, -3), despues = k >= 0 ? n.slice(k + 1) : n.slice(-3);
      antes = antes.filter(esNum);
      let km = null;
      if (antes.length === 6) km = num(antes.shift());
      if (antes.length < 5) return;
      const totalLinea = despues.filter(esNum)[1];
      // Anulación (devolución): la gasolinera la pone con el mismo importe en positivo, pero el
      // descuento en positivo y el total en negativo
      const anulacion = totalLinea != null && num(totalLinea) < 0;
      cobros.push({ anulacion, pan, establecimiento: m[1].trim(), fecha: iso(m[2]), hora: m[3], concepto, km, litros: num(antes[0]),
        importe: num(antes[2]), total: totalLinea != null ? num(totalLinea) : null });
    });
    return { cab, cobros };
  }

  // ── Cruzar con la app ─────────────────────────────────────────────────────
  async function datosApp(desde, hasta) {
    const [rep, tar] = await Promise.all([
      (async () => {
        const filas = [];
        for (let i = 0; ; i += 1000) {
          const { data, error } = await sb.from('repostajes')
            .select('id, fecha, matricula, usuario_chofer, kilometraje, num_tarjeta, hora_entrega, hora_devolucion, ticket_ref, ticket_importe, sin_repostar, estado, resp_entrega, resp_recibe')
            .gte('fecha', desde).lte('fecha', hasta).order('fecha').range(i, i + 999);
          if (error) throw new Error(error.message);
          filas.push(...(data || []));
          if (!data || data.length < 1000) return filas;
        }
      })(),
      sb.from('tarjetas_gasoil').select('id, codigo, numero, ubicacion, activa').then(r => { if (r.error) throw new Error(r.error.message); return r.data || []; })
    ]);
    return { rep, tar };
  }

  function cruzar(factura, app) {
    const fechas = factura.cobros.map(c => c.fecha).sort();
    const desde = fechas[0], hasta = fechas[fechas.length - 1];
    // Las anulaciones se quitan junto con el cobro que anulan (misma tarjeta, día, litros e importe)
    const anuladas = [];
    const cobros = factura.cobros.filter(c => !c.anulacion);
    factura.cobros.filter(c => c.anulacion).forEach(a => {
      const i = cobros.map((c, j) => [c, j]).filter(([c]) => c.pan === a.pan && c.fecha === a.fecha && c.litros === a.litros && Math.abs(c.importe - a.importe) < 0.005 && c.hora <= a.hora).map(([, j]) => j).pop();
      if (i != null) anuladas.push({ cobro: cobros.splice(i, 1)[0], anulacion: a });
      else cobros.push({ ...a, importe: -a.importe, concepto: a.concepto + ' (ANULACIÓN)' });
    });
    // Un repostaje = las líneas de la misma tarjeta a la misma hora
    const ops = [];
    cobros.forEach(c => {
      let o = ops.find(o => o.pan === c.pan && o.fecha === c.fecha && o.hora === c.hora);
      if (!o) ops.push(o = { pan: c.pan, fecha: c.fecha, hora: c.hora, lineas: [], km: null });
      o.lineas.push(c);
      if (c.km) o.km = c.km;
    });
    ops.forEach(o => {
      o.importe = Math.round(o.lineas.reduce((s, c) => s + c.importe, 0) * 100) / 100;
      o.total = o.lineas.reduce((s, c) => s + (c.total || 0), 0);
      o.litros = o.lineas.reduce((s, c) => s + (c.litros || 0), 0);
      o.adblue = o.lineas.filter(c => /BLUE/i.test(c.concepto)).reduce((s, c) => s + c.importe, 0);
      o.concepto = [...new Set(o.lineas.map(c => c.concepto))].sort((a, b) => /BLUE/i.test(a) - /BLUE/i.test(b)).join(' + ');
    });

    // Lo pagado en efectivo no sale en la factura de las tarjetas: no se cruza
    const hechos = app.rep.filter(r => r.estado === 'COMPLETADO' && !r.sin_repostar);
    const reps = hechos.filter(r => !esEfectivo(r.num_tarjeta));
    const imp = r => parseFloat(r.ticket_importe);
    const tarjetaDe = {};
    app.tar.forEach(t => { if (t.numero) tarjetaDe[t.numero] = t.codigo; });

    // Pasada 1: mismo día y mismo importe (da igual la tarjeta; así se deduce la de las que no están dadas de alta)
    const usados = new Set();
    ops.forEach(o => {
      const c = reps.filter(r => !usados.has(r.id) && r.fecha === o.fecha && Math.abs(imp(r) - o.importe) <= TOLERANCIA);
      if (!c.length) return;
      const conocida = tarjetaDe[o.pan];
      const r = c.sort((a, b) => ((a.num_tarjeta !== conocida) - (b.num_tarjeta !== conocida)) || Math.abs(minutos(a.hora_entrega) - minutos(o.hora)) - Math.abs(minutos(b.hora_entrega) - minutos(o.hora)))[0];
      usados.add(r.id);
      o.r = r;
    });
    // Tarjetas: las dadas de alta y, las que no, por lo que dicen los repostajes que cuadran
    const pans = [...new Set(ops.map(o => o.pan))];
    const tarjetas = pans.map(pan => {
      const votos = {};
      ops.filter(o => o.pan === pan && o.r).forEach(o => { votos[o.r.num_tarjeta] = (votos[o.r.num_tarjeta] || 0) + 1; });
      const [mas, n] = Object.entries(votos).sort((a, b) => b[1] - a[1])[0] || [];
      const alta = tarjetaDe[pan] || null;
      const t = { pan, codigo: alta || mas || null, alta: !!alta, deducida: !alta && !!mas, votos: n || 0, total: ops.filter(o => o.pan === pan).length };
      if (t.deducida) { const x = app.tar.find(z => z.codigo === mas); t.tarjeta = x || null; t.otroNumero = x && x.numero && x.numero !== pan ? x.numero : null; }
      return t;
    }).sort((a, b) => String(a.codigo || 'z').localeCompare(String(b.codigo || 'z'), 'es', { numeric: true }));
    const codigo = pan => (tarjetas.find(t => t.pan === pan) || {}).codigo;
    ops.forEach(o => {
      o.tarjeta = codigo(o.pan);
      if (o.r) o.estado = o.r.num_tarjeta === o.tarjeta || !o.tarjeta ? 'ok' : 'tarjeta';
    });
    // Pasada 1b: varios cobros que son un mismo ticket en la app (p. ej. el AdBlue pagado aparte,
    // a otra hora, y sumado al ticket con «Vincular a un ticket»): misma tarjeta, mismo día, y la
    // suma de 2 o 3 cobros da el importe apuntado
    reps.filter(r => !usados.has(r.id)).forEach(r => {
      const libres = ops.filter(o => !o.r && o.fecha === r.fecha && o.tarjeta && o.tarjeta === r.num_tarjeta);
      if (libres.length < 2 || libres.length > 12) return;
      let combo = null;
      for (let i = 0; i < libres.length && !combo; i++) for (let j = i + 1; j < libres.length && !combo; j++) {
        if (Math.abs(libres[i].importe + libres[j].importe - imp(r)) <= TOLERANCIA) combo = [libres[i], libres[j]];
        for (let k = j + 1; k < libres.length && !combo; k++)
          if (Math.abs(libres[i].importe + libres[j].importe + libres[k].importe - imp(r)) <= TOLERANCIA) combo = [libres[i], libres[j], libres[k]];
      }
      if (!combo) return;
      usados.add(r.id);
      combo.forEach(o => { o.r = r; o.estado = 'ok'; o.juntos = combo.filter(x => x !== o); });
    });
    // Pasada 2: mismo día, misma tarjeta y cerca en la hora, pero otro importe
    ops.filter(o => !o.r && o.tarjeta).forEach(o => {
      const c = reps.filter(r => !usados.has(r.id) && r.fecha === o.fecha && r.num_tarjeta === o.tarjeta && Math.abs(minutos(r.hora_entrega) - minutos(o.hora)) <= MARGEN_MIN);
      if (!c.length) return;
      const r = c.sort((a, b) => Math.abs(minutos(a.hora_entrega) - minutos(o.hora)) - Math.abs(minutos(b.hora_entrega) - minutos(o.hora)))[0];
      usados.add(r.id);
      o.r = r;
      o.estado = 'importe';
    });
    ops.forEach(o => {
      if (!o.r) o.estado = 'sinapp';
      o.notas = [];
      o.info = (o.juntos || []).map(x => `Mismo ticket que el cobro de las ${x.hora} (${eur(x.importe)}): suman ${eur(parseFloat(o.r.ticket_importe))}`);
      o.info.push(...anuladas.filter(x => x.anulacion.pan === o.pan && x.anulacion.fecha === o.fecha && x.anulacion.hora === o.hora)
        .map(x => `La gasolinera anuló un cobro de ${eur(x.cobro.importe)} de las ${x.cobro.hora} y cobró de nuevo`));
      if (o.estado === 'importe') {
        const d = o.importe - imp(o.r);
        if (o.adblue && Math.abs(imp(o.r) - (o.importe - o.adblue)) <= TOLERANCIA) o.notas.push(`El ticket es gasoil ${eur(o.importe - o.adblue)} + AdBlue ${eur(o.adblue)} = ${eur(o.importe)}; en la app se apuntó solo lo del gasoil`);
        else o.notas.push(`La factura cobra ${eur(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que el ticket apuntado`);
      }
      if (o.estado === 'tarjeta') o.notas.push(`En la app pone la tarjeta ${o.r.num_tarjeta}; se cobró con la ${o.tarjeta}`);
      if (o.r && o.km && Math.abs(Number(o.r.kilometraje) - o.km) > 5) o.notas.push(`Km en la gasolinera ${o.km.toLocaleString('es-ES')}; en la app ${Number(o.r.kilometraje).toLocaleString('es-ES')}`);
      if (o.estado === 'sinapp') {
        const otro = ops.find(x => x !== o && x.pan === o.pan && x.fecha === o.fecha && Math.abs(minutos(x.hora) - minutos(o.hora)) <= 30);
        if (otro) o.notas.push(`Otro cobro con la misma tarjeta a las ${otro.hora} (${eur(otro.importe)})`);
        if (o.adblue && o.adblue === o.importe) o.notas.push('Solo AdBlue');
        const ef = hechos.find(r => esEfectivo(r.num_tarjeta) && r.fecha === o.fecha && Math.abs(imp(r) - o.importe) <= TOLERANCIA);
        if (ef) o.notas.push(`Ese día hay un repostaje de ${ef.matricula} con el mismo importe apuntado como EFECTIVO: mira si se pagó con tarjeta`);
      }
    });
    // Lo apuntado que no se ha cobrado (de las tarjetas de la factura, en sus fechas)
    const codigos = new Set(tarjetas.map(t => t.codigo).filter(Boolean));
    const ultimo = factura.cab.hasta ? iso(factura.cab.hasta) : hasta;
    const sinCobrar = reps.filter(r => !usados.has(r.id) && codigos.has(r.num_tarjeta)).map(r => {
      const dias = (new Date(ultimo) - new Date(r.fecha)) / 864e5;
      return { r, nota: dias <= 2 ? 'De los últimos días: puede que salga en la factura siguiente' : '' };
    });

    const sumaFactura = ops.reduce((s, o) => s + o.importe, 0);
    const sumaApp = reps.filter(r => codigos.has(r.num_tarjeta)).reduce((s, r) => s + (imp(r) || 0), 0);
    return { cab: factura.cab, desde, hasta, ops, tarjetas, sinCobrar, sumaFactura, sumaApp, anuladas,
      leidaMal: factura.cab.subtotal != null && Math.abs(sumaFactura - factura.cab.subtotal) > 0.05,
      totalLineas: factura.cobros.reduce((s, c) => s + (c.total || 0), 0) };
  }

  // ── Pintar ────────────────────────────────────────────────────────────────
  const ESTADO = { ok: ['ok', 'Cuadra'], tarjeta: ['aviso', 'Otra tarjeta'], importe: ['mal', 'Importe distinto'], sinapp: ['mal', 'Cobrado y no apuntado'], sincobrar: ['aviso', 'Apuntado y no cobrado'] };
  const PESTANAS = [['raro', 'Lo que no cuadra'], ['ok', 'Cuadra'], ['tarjetas', 'Por tarjeta'], ['todo', 'Todo']];
  function filasDe(p) {
    const filas = filasPestana(p);
    return _estado && p !== 'tarjetas' && p === _pestana ? filas.filter(f => f.estado === _estado) : filas;
  }
  function filasPestana(p) {
    const r = _res;
    const comoFila = o => ({ ...o, tipo: 'op' });
    const sinCobrar = r.sinCobrar.map(x => ({ tipo: 'app', estado: 'sincobrar', r: x.r, fecha: x.r.fecha, hora: '', notas: x.nota ? [x.nota] : [] }));
    if (p === 'raro') return [...r.ops.filter(o => o.estado !== 'ok' || o.notas.length).map(comoFila), ...sinCobrar];
    if (p === 'ok') return r.ops.filter(o => o.estado === 'ok').map(comoFila);
    if (p === 'todo') return [...r.ops.map(comoFila), ...sinCobrar];
    return r.tarjetas;
  }

  function pintar() {
    const r = _res, c = r.cab, n = e => r.ops.filter(o => o.estado === e).length;
    const raro = filasPestana('raro').length, dif = r.sumaFactura - r.sumaApp;
    // ir = 'pestaña' o 'pestaña:estado' (la lista sale solo con ese tipo)
    const tile = (lbl, val, sub, cls, ir) => {
      const [pest, est] = String(ir || '').split(':');
      const marcada = ir && pest === _pestana && (est || null) === _estado;
      return `<${ir ? `button type="button" data-ir-pest="${pest}" data-ir-estado="${est || ''}" aria-pressed="${!!marcada}" title="Ver en la lista"` : 'div'} class="an-kpi${cls ? ' ' + cls : ''}${marcada ? ' af-marcada' : ''}"><span>${lbl}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</${ir ? 'button' : 'div'}>`;
    };
    const sinAlta = r.tarjetas.filter(t => !t.alta);
    $('af-cuerpo').innerHTML = `
      <div class="af-cab">
        <div><span>Factura</span><b>${esc(c.numero || '—')}</b></div>
        <div><span>Fecha</span><b>${esc(c.fecha || '—')}</b></div>
        <div><span>Cobros</span><b>${lstFecha(r.desde)} a ${lstFecha(r.hasta)}</b></div>
        <div><span>Total a pagar</span><b>${eur(c.total)}</b></div>
        ${c.descuento != null ? `<div><span>Descuento</span><b>${eur(c.descuento)}</b></div>` : ''}
        <div class="af-veredicto ${raro ? 'mal' : 'ok'}">${raro ? `⚠ Hay ${raro} cosa${raro === 1 ? '' : 's'} que mirar` : '✓ Todo cuadra con la app'}</div>
      </div>
      ${r.leidaMal ? `<div class="af-nota af-mal">Ojo: la suma de los cobros leídos (${eur(r.sumaFactura)}) no coincide con el subtotal de la factura (${eur(c.subtotal)}). Puede que el PDF no se haya leído bien.</div>` : ''}
      ${sinAlta.map(t => `<div class="af-nota">${t.deducida
        ? `La tarjeta que acaba en <b>${fin4(t.pan)}</b> no tiene su número en Tarjetas gasoil. Por los repostajes es la <b>Tarjeta ${esc(t.codigo)}</b> (${t.votos} de ${t.total} cobros cuadran)${t.otroNumero ? `, que ahora tiene guardado otro número (acaba en ${fin4(t.otroNumero)})` : ''}.
           ${tienePermiso('panel_tarjetas') && t.tarjeta ? `<button type="button" class="lst-btn" data-guardar-pan="${esc(t.pan)}">Guardar este número en la Tarjeta ${esc(t.codigo)}</button>` : ''}`
        : `La tarjeta que acaba en <b>${fin4(t.pan)}</b> no está en Tarjetas gasoil y ningún cobro suyo cuadra con la app.`}</div>`).join('')}
      <div class="an-kpis">
        ${tile('Repostajes cobrados', r.ops.length, `${r.tarjetas.length} tarjeta${r.tarjetas.length === 1 ? '' : 's'}`, '', 'todo')}
        ${tile('Cuadran', n('ok'), 'Mismo día e importe', 'ok', 'ok')}
        ${tile('Importe distinto', n('importe'), 'Cobrado ≠ ticket', n('importe') ? 'mal' : '', n('importe') && 'raro:importe')}
        ${tile('Cobrado y no apuntado', n('sinapp'), 'Está en la factura, no en la app', n('sinapp') ? 'mal' : '', n('sinapp') && 'raro:sinapp')}
        ${tile('Apuntado y no cobrado', r.sinCobrar.length, 'Está en la app, no en la factura', r.sinCobrar.length ? 'aviso' : '', r.sinCobrar.length && 'raro:sincobrar')}
        ${tile('Otra tarjeta', n('tarjeta'), 'Apuntada con otra tarjeta', n('tarjeta') ? 'aviso' : '', n('tarjeta') && 'raro:tarjeta')}
        ${tile('Factura (sin descuento)', eur(r.sumaFactura, 0), 'Suma de los tickets')}
        ${tile('En la app', eur(r.sumaApp, 0), `Diferencia ${dif >= 0 ? '+' : ''}${eur(dif)}`, Math.abs(dif) > 1 ? 'aviso' : '')}
      </div>
      <div class="an-tablas">
        <div class="an-tabs" role="tablist">${PESTANAS.map(([id, txt]) => `<button type="button" role="tab" data-pest="${id}" aria-selected="${id === _pestana}"${id === 'raro' && raro ? ' class="hay"' : ''}>${txt}${id === 'raro' && raro ? `<em>${raro}</em>` : ''}</button>`).join('')}</div>
        <section class="an-caja an-lista">
          <div class="lst-barra">
            <h2>${PESTANAS.find(p => p[0] === _pestana)[1]}</h2>
            ${_estado && _pestana !== 'tarjetas' ? `<span class="af-filtro">Solo: ${ESTADO[_estado][1]}<button type="button" data-quitar-estado title="Ver todo" aria-label="Quitar el filtro">✕</button></span>` : ''}
            <span class="lst-hueco"></span>
            <button type="button" class="lst-acc" data-csv>CSV</button>
            <button type="button" class="lst-acc" data-pdf>PDF</button>
            <input type="search" class="lst-q" id="af-q" placeholder="Buscar en la lista…" aria-label="Buscar en la lista" autocomplete="off">
            <span class="lst-total" role="status" id="af-total"></span>
          </div>
          <div class="an-tabla" id="af-tabla"></div>
        </section>
      </div>`;
    pintarTabla();
  }

  function columnas() {
    const veh = m => irAVehiculo(m) ? `<button type="button" class="lst-link" data-veh="${esc(m)}">${esc(m)}</button>` : esc(m || '—');
    if (_pestana === 'tarjetas') return [
      ['Tarjeta', t => t.codigo || '', t => t.codigo ? 'Tarjeta ' + esc(t.codigo) : '<span class="lst-falta">Sin identificar</span>'],
      ['Número', t => t.pan, t => fin4(t.pan) + (t.alta ? '' : ' <span class="lst-falta">(no está dado de alta)</span>')],
      ['Repostajes', t => t.total, t => t.total, 'lst-num'],
      ['Cuadran', t => _res.ops.filter(o => o.pan === t.pan && o.estado === 'ok').length, t => _res.ops.filter(o => o.pan === t.pan && o.estado === 'ok').length, 'lst-num'],
      ['No cuadran', t => _res.ops.filter(o => o.pan === t.pan && o.estado !== 'ok').length, t => { const n = _res.ops.filter(o => o.pan === t.pan && o.estado !== 'ok').length; return n ? `<span class="lst-mal">${n}</span>` : '<span class="an-cero">0</span>'; }, 'lst-num'],
      ['Litros', t => _res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.litros, 0), t => _res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.litros, 0).toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' }), 'lst-num'],
      ['Factura (sin dto.)', t => _res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.importe, 0), t => eur(_res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.importe, 0)), 'lst-num'],
      ['A pagar (con dto.)', t => _res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.total, 0), t => eur(_res.ops.filter(o => o.pan === t.pan).reduce((s, o) => s + o.total, 0)), 'lst-num']
    ];
    return [
      ['Fecha', f => f.fecha + ' ' + (f.hora || '99:99'), f => lstFecha(f.fecha)],
      ['Hora cobro', f => f.hora || '', f => f.tipo === 'op' ? esc(f.hora) : '—'],
      ['Tarjeta', f => f.tipo === 'op' ? f.tarjeta || '' : f.r.num_tarjeta, f => esc(f.tipo === 'op' ? (f.tarjeta ? 'Tarjeta ' + f.tarjeta : fin4(f.pan)) : 'Tarjeta ' + f.r.num_tarjeta)],
      ['Producto', f => f.concepto || '', f => f.tipo === 'op' ? esc(f.concepto) + ` <small class="an-cero">${f.litros.toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' })} l</small>` : '—', 'lst-nom'],
      ['Factura', f => f.tipo === 'op' ? f.importe : null, f => f.tipo === 'op' ? eur(f.importe) : '—', 'lst-num'],
      ['App', f => f.r ? parseFloat(f.r.ticket_importe) : null, f => f.r ? eur(parseFloat(f.r.ticket_importe)) : '—', 'lst-num'],
      ['Vehículo', f => f.r ? f.r.matricula : '', f => f.r ? veh(f.r.matricula) : '—'],
      ['Chofer', f => f.r ? f.r.usuario_chofer || '' : '', f => esc(f.r ? f.r.usuario_chofer || '—' : '—'), 'lst-nom'],
      ['Entrega en la app', f => f.r ? f.r.hora_entrega || '' : '', f => f.r ? [lstHora(f.r.hora_entrega), lstHora(f.r.hora_devolucion)].filter(Boolean).join(' – ') : '—'],
      ['Nº ticket', f => f.r ? f.r.ticket_ref || '' : '', f => esc(f.r ? f.r.ticket_ref || '—' : '—')],
      ['Qué pasa', f => f.estado, f => lstPunto(...ESTADO[f.estado]) + ([...f.notas, ...(f.info || [])].length ? `<div class="af-notas">${[...f.notas, ...(f.info || [])].map(esc).join('<br>')}</div>` : ''), 'lst-texto']
    ];
  }
  const ordenInicial = { raro: [0, 1], ok: [0, 1], todo: [0, 1], tarjetas: [0, 1] };
  function filtrarTexto(cols, filas) {
    const q = ($('af-q') || {}).value || '';
    if (!q.trim()) return filas;
    const d = document.createElement('div');
    return filas.filter(f => lstContiene(q, cols.map(c => { d.innerHTML = String(c[2](f)); return d.textContent; })));
  }
  function ordenadas(cols) {
    const [c, dir] = _orden[_pestana] || ordenInicial[_pestana], val = cols[c][1];
    return [...filasDe(_pestana)].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })) * dir;
    });
  }
  function pintarTabla() {
    const cols = columnas(), todas = ordenadas(cols), filas = filtrarTexto(cols, todas), [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
    $('af-total').innerHTML = filas.length === todas.length ? `Total <b>${todas.length}</b>` : `<b>${filas.length}</b> de ${todas.length}`;
    const conMenu = _pestana !== 'tarjetas';
    _filas = filas;
    $('af-tabla').innerHTML = `<div class="lst-tabla"><table><thead><tr>${conMenu ? '<th class="lst-m"></th>' : ''}${cols.map(([t, , , cls], i) =>
      `<th class="${cls || ''}" aria-sort="${i === c ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-ord="${i}">${t}${i === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${filas.length ? filas.map((f, i) => `<tr data-i="${i}">${conMenu ? '<td class="lst-m"><button type="button" class="lst-menu" aria-label="Menú de la fila" aria-haspopup="menu"><i></i><i></i><i></i></button></td>' : ''}${cols.map(([, , h, cls]) => `<td class="${cls || ''}">${h(f)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cols.length + (conMenu ? 1 : 0)}" class="lst-vacio">${todas.length ? 'Nada de la lista coincide con lo que has escrito.' : _pestana === 'raro' ? 'Todo cuadra: cada cobro de la factura está apuntado en la app con el mismo importe.' : 'Nada.'}</td></tr>`}</tbody></table></div>`;
  }
  function csv() {
    const cols = columnas(), filas = filtrarTexto(cols, ordenadas(cols));
    const txt = h => { const d = document.createElement('div'); d.innerHTML = String(h).replace(/<br>/g, ' · '); return d.textContent.trim(); };
    const linea = a => a.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [linea(cols.map(c => c[0])), ...filas.map(f => linea(cols.map(c => txt(c[2](f)))))].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `Factura gasoil ${_res.cab.numero || ''} ${_pestana}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ── Menú de cada fila (☰) ──────────────────────────────────────────────────
  function opcionesFila(f) {
    if (!f) return [];
    const r = f.r, ops = [];
    if (f.estado === 'importe' && tienePermiso('gasoil_manual'))
      ops.push({ txt: `Corregir el importe (en la factura: ${eur(f.importe)})`, hacer: () => abrirCorregir(f) });
    if (f.estado === 'sinapp' && tienePermiso('gasoil_manual')) {
      ops.push({ txt: 'Vincular a un ticket ya apuntado (sumar a su importe)', hacer: () => abrirVincular(f) });
      ops.push({ txt: 'Registrar el repostaje (como ticket antiguo)', hacer: () => registrarDesdeFactura(f) });
    }
    if (r) ops.push({ txt: 'Ver el repostaje (justificante PDF)', hacer: () => verJustificante(r) });
    if (r) { const ir = irAVehiculo(r.matricula); if (ir) ops.push({ txt: 'Ver la ficha del vehículo', hacer: ir }); }
    if (f.tipo === 'op') ops.push({ txt: 'Ver los cobros de la factura de ese día con esa tarjeta', hacer: () => verCobrosDelDia(f) });
    if (r && r.ticket_ref) ops.push({ txt: 'Copiar el nº de ticket', hacer: () => copiar(r.ticket_ref) });
    return ops;
  }
  async function verJustificante(r) {
    const { data, error } = await sb.from('repostajes').select('*').eq('id', r.id).maybeSingle();
    if (error || !data) { mostrarToast('No se pudo cargar el repostaje' + (error ? ': ' + error.message : ''), 'error'); return; }
    generarPDFRepostajeDirecto(data);
  }
  function verCobrosDelDia(f) {
    const lineas = (_factura ? _factura.cobros : []).filter(c => c.pan === f.pan && c.fecha === f.fecha);
    // Para cada línea, qué repostaje de la app le corresponde (o que no está apuntado)
    const enApp = c => {
      if (c.anulacion) return '<span class="an-cero">Anulación de la gasolinera</span>';
      const o = _res.ops.find(o => o.pan === c.pan && o.fecha === c.fecha && o.hora === c.hora);
      if (!o) return '<span class="an-cero">Anulado</span>';
      if (!o.r) return lstPunto('mal', 'No está apuntado');
      return `${esc(o.r.matricula)} · ${esc(o.r.usuario_chofer || '—')} · ${lstHora(o.r.hora_entrega)}–${lstHora(o.r.hora_devolucion)} · ${eur(parseFloat(o.r.ticket_importe))}`;
    };
    abrirDetalle(`Factura ${_res.cab.numero || ''} · ${lstFecha(f.fecha)} · lo que cobró la gasolinera`, `Cobros con la tarjeta ${f.tarjeta || fin4(f.pan)}`, [
      ['Hora', c => esc(c.hora)], ['Gasolinera', c => esc(c.establecimiento)], ['Producto', c => esc(c.concepto) + (c.anulacion ? ' <b class="lst-mal">(ANULACIÓN)</b>' : '')],
      ['Km', c => c.km ? c.km.toLocaleString('es-ES', { useGrouping: 'always' }) : '—', 'lst-num'],
      ['Litros', c => c.litros.toLocaleString('es-ES', { maximumFractionDigits: 2 }), 'lst-num'],
      ['Importe ticket', c => eur(c.importe), 'lst-num'], ['A pagar (con dto.)', c => eur(c.total), 'lst-num'],
      ['En la app', enApp]
    ], lineas);
  }
  function copiar(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => mostrarToast('✓ Copiado: ' + t, 'success'), () => mostrarToast(t, 'info'));
  }
  /** Vuelve a cruzar la factura con lo que haya ahora en la app (tras corregir o registrar). */
  async function recomprobar() {
    if (!_factura) return;
    const fechas = _factura.cobros.map(c => c.fecha).sort();
    try {
      const app = await datosApp(fechas[0], fechas[fechas.length - 1]);
      _res = cruzar(_factura, app);
      if (_estado && !filasDe(_pestana).length) _estado = null;
      if ($('tab-panel-anfactura').classList.contains('active') || $('af-cuerpo').childElementCount) pintar();
    } catch (e) { mostrarToast('No se pudo volver a comprobar: ' + e.message, 'error'); }
  }

  // Corregir el importe: una ventanita con el importe de la factura ya puesto
  let _corrigiendo = null;
  function cerrarCorregir() { const m = $('af-corregir'); if (m) m.remove(); _corrigiendo = null; }
  function abrirCorregir(f) {
    cerrarCorregir();
    _corrigiendo = f;
    const r = f.r, ant = parseFloat(r.ticket_importe);
    const m = document.createElement('div');
    m.id = 'af-corregir';
    m.className = 'af-modal';
    m.innerHTML = `<div class="af-modal-caja" role="dialog" aria-modal="true" aria-labelledby="af-corregir-t">
      <h3 id="af-corregir-t">Corregir el importe del ticket</h3>
      <dl class="af-modal-datos">
        <dt>Vehículo</dt><dd>${esc(r.matricula)}</dd>
        <dt>Fecha</dt><dd>${lstFecha(r.fecha)} · entrega ${lstHora(r.hora_entrega) || '—'}</dd>
        <dt>Chofer</dt><dd>${esc(r.usuario_chofer || '—')}</dd>
        <dt>Nº ticket</dt><dd>${esc(r.ticket_ref || '—')}</dd>
        <dt>Apuntado</dt><dd>${eur(ant)}</dd>
        <dt>En la factura</dt><dd><b>${eur(f.importe)}</b>${f.adblue ? ` <small>(gasoil ${eur(f.importe - f.adblue)} + AdBlue ${eur(f.adblue)})</small>` : ''}</dd>
      </dl>
      <label class="af-modal-campo">Importe correcto (€)<input type="number" id="af-corregir-importe" step="0.01" min="0" inputmode="decimal" value="${f.importe.toFixed(2)}"></label>
      <p class="af-modal-error" id="af-corregir-error" role="alert"></p>
      <div class="af-modal-pie">
        <button type="button" class="lst-btn" data-cancelar>Cancelar</button>
        <button type="button" class="lst-btn pri" data-guardar>Guardar</button>
      </div></div>`;
    document.body.appendChild(m);
    const inp = $('af-corregir-importe');
    inp.focus(); inp.select();
    m.querySelector('[data-cancelar]').onclick = cerrarCorregir;
    m.querySelector('[data-guardar]').onclick = guardarCorregir;
    m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarCorregir(); } if (e.key === 'Enter' && e.target === inp) guardarCorregir(); });
  }
  async function guardarCorregir() {
    const f = _corrigiendo;
    if (!f) return;
    const v = parseFloat(String($('af-corregir-importe').value).replace(',', '.'));
    const err = importeTicketError(v, true);
    if (err) { $('af-corregir-error').textContent = err; $('af-corregir-importe').focus(); return; }
    const r = f.r, ant = parseFloat(r.ticket_importe);
    if (Math.abs(v - ant) < 0.005) { cerrarCorregir(); return; }
    const b = $('af-corregir').querySelector('[data-guardar]');
    b.disabled = true; b.textContent = 'Guardando…';
    const { error } = await sb.from('repostajes').update({ ticket_importe: Math.round(v * 100) / 100 }).eq('id', r.id);
    if (error) { b.disabled = false; b.textContent = 'Guardar'; $('af-corregir-error').textContent = 'No se pudo guardar: ' + error.message; return; }
    registrarAccion('REPOSTAJE', 'Corregir importe del ticket', `${r.matricula} · ${r.fecha} · ticket ${r.ticket_ref || '—'} · ${eur(ant)} → ${eur(v)} (factura ${_res.cab.numero || ''})`);
    cerrarCorregir();
    mostrarToast(`✓ Importe corregido: ${eur(v)}`, 'success');
    await recomprobar();
  }

  // Vincular un cobro suelto a un ticket ya apuntado: p. ej. el AdBlue pagado aparte y que no se
  // sumó al ticket. Se suma su importe al del repostaje elegido
  async function abrirVincular(f) {
    cerrarCorregir();
    let reps;
    try {
      const { data, error } = await sb.from('repostajes')
        .select('id, fecha, matricula, usuario_chofer, num_tarjeta, hora_entrega, hora_devolucion, ticket_ref, ticket_importe, sin_repostar, estado')
        .eq('fecha', f.fecha);
      if (error) throw new Error(error.message);
      reps = (data || []).filter(r => r.estado === 'COMPLETADO' && !r.sin_repostar && !esEfectivo(r.num_tarjeta));
    } catch (e) { mostrarToast('No se pudieron cargar los tickets de ese día: ' + e.message, 'error'); return; }
    if (!reps.length) { mostrarToast(`No hay ningún repostaje apuntado el ${lstFecha(f.fecha)}. Usa «Registrar el repostaje».`, 'info'); return; }
    const dist = r => Math.abs((minutos(r.hora_entrega) ?? 0) - minutos(f.hora));
    reps.sort((a, b) => ((a.num_tarjeta !== f.tarjeta) - (b.num_tarjeta !== f.tarjeta)) || dist(a) - dist(b));
    const conQue = r => _res.ops.filter(o => o.r && o.r.id === r.id);
    // Diferencia entre la hora del cobro y el rato que la tarjeta estuvo fuera según la app
    const durTxt = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
    const diferencia = r => {
      const c = minutos(f.hora), e = minutos(r.hora_entrega), d = minutos(r.hora_devolucion) ?? e;
      if (e == null) return ['', 'Sin hora de entrega'];
      if (c >= e && c <= Math.max(d, e)) return ['ok', 'Cobrado mientras tenía la tarjeta'];
      if (c < e) return [e - c <= 15 ? 'aviso' : 'mal', `Cobrado ${durTxt(e - c)} antes de entregar la tarjeta`];
      return [c - d <= 15 ? 'aviso' : 'mal', `Cobrado ${durTxt(c - Math.max(d, e))} después de devolver la tarjeta`];
    };
    _corrigiendo = { vincular: f, reps };
    const m = document.createElement('div');
    m.id = 'af-corregir';
    m.className = 'af-modal';
    m.innerHTML = `<div class="af-modal-caja af-ancha" role="dialog" aria-modal="true" aria-labelledby="af-vinc-t">
      <h3 id="af-vinc-t">Vincular a un ticket</h3>
      <p class="af-modal-txt">Cobro de la factura: <b>${lstFecha(f.fecha)} a las ${esc(f.hora)}</b> · Tarjeta ${esc(f.tarjeta || fin4(f.pan))} · ${esc(f.concepto)} · <b>${eur(f.importe)}</b><br>
      Elige el repostaje al que pertenece. Su importe pasará a ser el apuntado más este cobro.</p>
      <div class="af-vinc-lista" role="radiogroup" aria-label="Repostajes de ese día">
        ${reps.map((r, i) => {
          const otra = r.num_tarjeta !== f.tarjeta, ya = conQue(r);
          return `<label class="af-vinc-op${otra ? ' otra' : ''}"><input type="radio" name="af-vinc" value="${i}"${i === 0 && !otra ? ' checked' : ''}>
            <span class="af-vinc-h">${lstHora(r.hora_entrega) || '—'}–${lstHora(r.hora_devolucion) || '—'}</span>
            <span class="af-vinc-m"><b>${esc(r.matricula)}</b> · ${esc(r.usuario_chofer || '—')}${(([k, t]) => t ? `<em class="af-dif ${k}">${t}</em>` : '')(diferencia(r))}<small>Tarjeta ${esc(r.num_tarjeta || '—')}${otra ? ' (otra tarjeta)' : ''} · ticket ${esc(r.ticket_ref || '—')}${ya.length ? ` · ya cuadra con el cobro de las ${ya.map(o => o.hora).join(', ')}` : ''}</small></span>
            <span class="af-vinc-i">${eur(parseFloat(r.ticket_importe))}<small>→ ${eur(parseFloat(r.ticket_importe) + f.importe)}</small></span></label>`;
        }).join('')}
      </div>
      <p class="af-modal-error" id="af-corregir-error" role="alert"></p>
      <div class="af-modal-pie">
        <button type="button" class="lst-btn" data-cancelar>Cancelar</button>
        <button type="button" class="lst-btn pri" data-guardar>Vincular</button>
      </div></div>`;
    document.body.appendChild(m);
    const prim = m.querySelector('input:checked') || m.querySelector('input');
    prim.focus();
    m.querySelector('[data-cancelar]').onclick = cerrarCorregir;
    m.querySelector('[data-guardar]').onclick = guardarVincular;
    m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarCorregir(); } });
  }
  async function guardarVincular() {
    const c = _corrigiendo;
    if (!c || !c.vincular) return;
    const sel = document.querySelector('#af-corregir input[name="af-vinc"]:checked');
    if (!sel) { $('af-corregir-error').textContent = 'Elige un repostaje de la lista.'; return; }
    const f = c.vincular, r = c.reps[+sel.value], ant = parseFloat(r.ticket_importe), nuevo = Math.round((ant + f.importe) * 100) / 100;
    const err = importeTicketError(nuevo, true);
    if (err) { $('af-corregir-error').textContent = err; return; }
    const b = $('af-corregir').querySelector('[data-guardar]');
    b.disabled = true; b.textContent = 'Guardando…';
    const { error } = await sb.from('repostajes').update({ ticket_importe: nuevo }).eq('id', r.id);
    if (error) { b.disabled = false; b.textContent = 'Vincular'; $('af-corregir-error').textContent = 'No se pudo guardar: ' + error.message; return; }
    registrarAccion('REPOSTAJE', 'Vincular cobro de la factura a un ticket', `${r.matricula} · ${r.fecha} · ticket ${r.ticket_ref || '—'} · ${eur(ant)} + ${eur(f.importe)} (${f.concepto} de las ${f.hora}) = ${eur(nuevo)} (factura ${_res.cab.numero || ''})`);
    cerrarCorregir();
    mostrarToast(`✓ Vinculado al ticket ${r.ticket_ref || ''} de ${r.matricula}: ahora ${eur(nuevo)}`, 'success');
    await recomprobar();
  }

  // Registrar un cobro que no está en la app: el formulario de «ticket antiguo» con lo que dice la factura
  let _registrando = null;
  async function registrarDesdeFactura(f) {
    _registrando = f;
    await abrirModalRegistroManual();
    if (!document.getElementById('modal-registro-manual').classList.contains('open')) { _registrando = null; return; }
    const poner = (id, v) => { const el = document.getElementById(id); if (el && v != null && v !== '') { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
    poner('manual-repo-fecha', f.fecha);
    poner('manual-repo-tarjeta', f.tarjeta || '');
    poner('manual-repo-importe', f.importe.toFixed(2));
    poner('manual-hora-entrega', f.hora);
    poner('manual-hora-devolucion', f.hora);
    if (f.km) poner('manual-repo-km', String(Math.round(f.km)));
    mostrarToast('Datos de la factura puestos. Completa el vehículo, el chofer y quién entrega.', 'info');
    setTimeout(() => { const m = document.getElementById('manual-repo-matricula'); if (m) m.focus(); }, 150);
  }
  // Al guardar el ticket antiguo (o cerrarlo), se vuelve a comprobar la factura
  addEventListener('load', () => {
    const guardar = window.guardarRegistroManual;
    if (typeof guardar !== 'function') return;
    window.guardarRegistroManual = async function (...a) {
      const r = await guardar.apply(this, a);
      const m = document.getElementById('modal-registro-manual');
      if (_registrando && m && !m.classList.contains('open')) { _registrando = null; await recomprobar(); }
      return r;
    };
  });

  // ── Resumen en PDF (jsPDF, como el resto de PDF de la app) ─────────────────
  function pdf() {
    if (!window.jspdf) { mostrarToast('No se pudo cargar el generador de PDF. Comprueba la conexión.', 'error'); return; }
    const r = _res, c = r.cab;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297, H = 210, M = 12, AN = W - M * 2;
    const TINTA = [26, 26, 46], GRIS = [91, 101, 119], LINEA = [210, 216, 226];
    const ROJO = [192, 39, 29], NARANJA = [180, 83, 9], VERDE = [21, 115, 71];
    const pdfTxt = v => String(v == null ? '' : v).replace(/≠/g, '<>').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\u00A0-\u00FF€…]/g, '');
    const n = e => r.ops.filter(o => o.estado === e).length;
    let y = 0;

    function cabecera() {
      doc.setFillColor(...TINTA); doc.rect(0, 0, W, 16, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
      doc.text('COMPROBACIÓN DE LA FACTURA DEL GASOIL', M, 10.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
      doc.text(pdfTxt(`Factura ${c.numero || '-'}  ·  ${c.fecha || ''}`), W - M, 10.5, { align: 'right' });
      y = 24;
    }
    function nuevaPagina() { doc.addPage(); cabecera(); }
    function cabe(alto) { if (y + alto > H - 12) { nuevaPagina(); return false; } return true; }
    function titulo(t) {
      cabe(14);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...TINTA);
      doc.text(pdfTxt(t), M, y); y += 3;
    }
    /** Tabla: cols = [[título, ancho, fila=>texto, 'r' si a la derecha, fila=>color]] */
    function tabla(cols, filas) {
      const total = cols.reduce((a, x) => a + x[1], 0), k = AN / total;
      const cab = () => {
        doc.setFillColor(...TINTA); doc.rect(M, y, AN, 7, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(255, 255, 255);
        let x = M;
        cols.forEach(([t, w, , al]) => { doc.text(pdfTxt(t), al === 'r' ? x + w * k - 2 : x + 2, y + 4.8, al === 'r' ? { align: 'right' } : undefined); x += w * k; });
        y += 7;
      };
      cabe(16); cab();
      filas.forEach((f, i) => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        const lineas = cols.map(([, w, v]) => doc.splitTextToSize(pdfTxt(v(f)), w * k - 4));
        const alto = Math.max(...lineas.map(l => l.length)) * 3.6 + 3;
        if (y + alto > H - 12) { nuevaPagina(); cab(); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); }
        if (i % 2) { doc.setFillColor(246, 248, 251); doc.rect(M, y, AN, alto, 'F'); }
        let x = M;
        cols.forEach(([, w, , al, color], j) => {
          doc.setTextColor(...(color && color(f) || TINTA));
          doc.text(lineas[j], al === 'r' ? x + w * k - 2 : x + 2, y + 4.4, al === 'r' ? { align: 'right' } : undefined);
          x += w * k;
        });
        y += alto;
        doc.setDrawColor(...LINEA); doc.setLineWidth(0.2); doc.line(M, y, M + AN, y);
      });
      y += 7;
    }

    cabecera();
    // Datos de la factura y veredicto
    const raro = filasPestana('raro').length;
    const datos = [['Factura', c.numero || '-'], ['Fecha', c.fecha || '-'], ['Cobros', `${lstFecha(r.desde)} a ${lstFecha(r.hasta)}`], ['Total a pagar', eur(c.total)], ['Descuento', eur(c.descuento)]];
    let x = M;
    datos.forEach(([l, v]) => {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(...GRIS); doc.text(l.toUpperCase(), x, y);
      doc.setFontSize(11); doc.setTextColor(...TINTA); doc.text(pdfTxt(v), x, y + 5.5);
      x += Math.max(36, doc.getTextWidth(pdfTxt(v)) + 10);
    });
    doc.setFillColor(...(raro ? [253, 236, 234] : [227, 244, 234])); doc.roundedRect(W - M - 70, y - 4, 70, 11, 2, 2, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...(raro ? ROJO : VERDE));
    doc.text(raro ? `Hay ${raro} cosa${raro === 1 ? '' : 's'} que mirar` : 'Todo cuadra con la app', W - M - 35, y + 2.8, { align: 'center' });
    y += 14;

    // Cifras
    const dif = r.sumaFactura - r.sumaApp;
    const cifras = [
      ['Repostajes cobrados', r.ops.length, TINTA], ['Cuadran', n('ok'), VERDE], ['Importe distinto', n('importe'), n('importe') ? ROJO : TINTA],
      ['Cobrado y no apuntado', n('sinapp'), n('sinapp') ? ROJO : TINTA], ['Apuntado y no cobrado', r.sinCobrar.length, r.sinCobrar.length ? NARANJA : TINTA],
      ['Otra tarjeta', n('tarjeta'), n('tarjeta') ? NARANJA : TINTA], ['Factura (sin dto.)', eur(r.sumaFactura), TINTA], ['En la app', eur(r.sumaApp), TINTA],
      ['Diferencia', (dif >= 0 ? '+' : '') + eur(dif), Math.abs(dif) > 1 ? NARANJA : TINTA]
    ];
    const cw = AN / cifras.length;
    cifras.forEach(([l, v, col], i) => {
      const cx = M + i * cw;
      doc.setDrawColor(...LINEA); doc.setLineWidth(0.3); doc.roundedRect(cx + 0.8, y, cw - 1.6, 19, 1.5, 1.5);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...GRIS); doc.text(doc.splitTextToSize(pdfTxt(l), cw - 6), cx + 3, y + 4.5);
      doc.setFontSize(12); doc.setTextColor(...col); doc.text(pdfTxt(v), cx + 3, y + 15.5);
    });
    y += 26;

    // Tarjetas sin número en la app
    r.tarjetas.filter(t => !t.alta).forEach(t => {
      cabe(8);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(92, 68, 0);
      const txt = t.deducida ? `La tarjeta que acaba en ${fin4(t.pan)} no tiene su número en Tarjetas gasoil. Por los repostajes es la Tarjeta ${t.codigo} (${t.votos} de ${t.total} cobros cuadran)${t.otroNumero ? `, que tiene guardado otro número (acaba en ${fin4(t.otroNumero)})` : ''}.`
        : `La tarjeta que acaba en ${fin4(t.pan)} no está en Tarjetas gasoil y ningún cobro suyo cuadra con la app.`;
      doc.text(pdfTxt('• ' + txt), M, y); y += 5;
    });
    if (r.tarjetas.some(t => !t.alta)) y += 3;

    // Por tarjeta
    const de = t => _res.ops.filter(o => o.pan === t.pan);
    titulo('Por tarjeta');
    tabla([
      ['Tarjeta', 16, t => t.codigo ? 'Tarjeta ' + t.codigo : 'Sin identificar'],
      ['Número', 16, t => fin4(t.pan)],
      ['Repostajes', 12, t => de(t).length, 'r'],
      ['Cuadran', 12, t => de(t).filter(o => o.estado === 'ok').length, 'r'],
      ['No cuadran', 12, t => de(t).filter(o => o.estado !== 'ok').length, 'r', t => de(t).some(o => o.estado !== 'ok') ? ROJO : null],
      ['Litros', 14, t => de(t).reduce((a, o) => a + o.litros, 0).toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' }), 'r'],
      ['Factura (sin dto.)', 18, t => eur(de(t).reduce((a, o) => a + o.importe, 0)), 'r'],
      ['A pagar (con dto.)', 18, t => eur(de(t).reduce((a, o) => a + o.total, 0)), 'r']
    ], r.tarjetas);

    // Lo que no cuadra
    const lista = filasPestana('raro').sort((a, b) => (a.fecha + (a.hora || '99')).localeCompare(b.fecha + (b.hora || '99')));
    titulo(lista.length ? `Lo que no cuadra (${lista.length})` : 'Lo que no cuadra');
    if (!lista.length) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...VERDE);
      doc.text('Todo cuadra: cada cobro de la factura está apuntado en la app con el mismo importe.', M, y + 4);
    } else tabla([
      ['Fecha', 15, f => lstFecha(f.fecha)],
      ['Hora', 9, f => f.tipo === 'op' ? f.hora : '-'],
      ['Tarjeta', 13, f => f.tipo === 'op' ? (f.tarjeta ? 'Tarjeta ' + f.tarjeta : fin4(f.pan)) : 'Tarjeta ' + f.r.num_tarjeta],
      ['Producto', 25, f => f.tipo === 'op' ? f.concepto : '-'],
      ['Factura', 14, f => f.tipo === 'op' ? eur(f.importe) : '-', 'r'],
      ['App', 14, f => f.r ? eur(parseFloat(f.r.ticket_importe)) : '-', 'r'],
      ['Vehículo', 20, f => f.r ? f.r.matricula : '-'],
      ['Chofer', 30, f => f.r ? f.r.usuario_chofer || '-' : '-'],
      ['Nº ticket', 16, f => f.r ? f.r.ticket_ref || '-' : '-'],
      ['Qué pasa', 60, f => ESTADO[f.estado][1] + ([...f.notas, ...(f.info || [])].length ? '. ' + [...f.notas, ...(f.info || [])].join('. ') : ''), null, f => ESTADO[f.estado][0] === 'mal' ? ROJO : NARANJA]
    ], lista);

    // Pie en todas las páginas
    const paginas = doc.getNumberOfPages(), ahora = new Date();
    for (let i = 1; i <= paginas; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
      doc.text(pdfTxt(`Flota Primor · Generado el ${ahora.toLocaleDateString('es-ES')} a las ${ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}${usuarioActual ? ' por ' + (usuarioActual.nombre || '') : ''}`), M, H - 6);
      doc.text(`Página ${i} de ${paginas}`, W - M, H - 6, { align: 'right' });
    }
    doc.save(`Comprobación factura gasoil ${c.numero || ''}.pdf`);
  }

  // ── Subir y comprobar ─────────────────────────────────────────────────────
  const blanco = () => `<label class="af-subir" for="af-archivo">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
      <b>Sube la factura del gasoil (PDF de Moeve)</b>
      <span>Pulsa aquí o arrastra el archivo. Se lee en tu ordenador: no se guarda en ningún sitio.</span>
    </label>`;
  async function comprobar(archivo) {
    if (!archivo) return;
    if (!/\.pdf$/i.test(archivo.name) && archivo.type !== 'application/pdf') { mostrarToast('Tiene que ser el PDF de la factura.', 'error'); return; }
    $('af-nombre').textContent = archivo.name;
    $('af-cuerpo').innerHTML = '<div class="an-aviso">Leyendo la factura…</div>';
    try {
      const factura = await conCargaGlobal(async () => leerFactura(await lineasDelPdf(archivo)));
      if (!factura.cobros.length) { $('af-cuerpo').innerHTML = '<div class="an-aviso">No encuentro los cobros en este PDF. ¿Es la factura de Moeve con su extracto?</div>' + blanco(); return; }
      const fechas = factura.cobros.map(c => c.fecha).sort();
      const app = await datosApp(fechas[0], fechas[fechas.length - 1]);
      _factura = factura;
      _res = cruzar(factura, app);
      _pestana = 'raro'; _estado = null;
      pintar();
    } catch (e) {
      $('af-cuerpo').innerHTML = `<div class="an-aviso">${consultaRecienCancelada() ? 'Cancelado.' : 'No se pudo leer: ' + esc(e.message)}</div>` + blanco();
    }
  }
  async function guardarPan(pan, b) {
    const t = _res.tarjetas.find(x => x.pan === pan);
    if (!t || !t.tarjeta) return;
    // Dos pulsaciones: la primera pregunta, la segunda guarda
    if (!b.classList.contains('af-seguro')) {
      b.classList.add('af-seguro');
      b.textContent = t.otroNumero ? `Sustituir el número que acaba en ${fin4(t.otroNumero)}: pulsa otra vez` : 'Pulsa otra vez para guardarlo';
      return;
    }
    b.disabled = true;
    const { error } = await sb.from('tarjetas_gasoil').update({ numero: pan }).eq('id', t.tarjeta.id);
    if (error) { mostrarToast('No se pudo guardar: ' + error.message, 'error'); return; }
    registrarAccion('ADMIN', 'Editar tarjeta gasoil', `Tarjeta ${t.codigo} · número acabado en ${pan.slice(-4)} (desde la factura)`);
    mostrarToast(`✓ Número guardado en la Tarjeta ${t.codigo}`, 'success');
    t.alta = true; t.deducida = false;
    pintar();
  }

  function enganchar() {
    const p = $('tab-panel-anfactura');
    if (!p) return;
    const inp = $('af-archivo');
    inp.onchange = () => { comprobar(inp.files[0]); inp.value = ''; };
    $('af-limpiar').onclick = () => { _res = null; _factura = null; _estado = null; $('af-nombre').textContent = 'Ninguna'; $('af-cuerpo').innerHTML = blanco(); };
    $('af-cuerpo').addEventListener('dragover', e => { e.preventDefault(); $('af-cuerpo').classList.add('af-encima'); });
    $('af-cuerpo').addEventListener('dragleave', () => $('af-cuerpo').classList.remove('af-encima'));
    $('af-cuerpo').addEventListener('drop', e => { e.preventDefault(); $('af-cuerpo').classList.remove('af-encima'); comprobar(e.dataTransfer.files[0]); });
    $('af-cuerpo').addEventListener('input', e => { if (e.target.id === 'af-q') pintarTabla(); });
    $('af-cuerpo').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !_res) return;
      if (b.classList.contains('lst-menu')) { const tr = b.closest('tr'); abrirMenu(b, tr, opcionesFila(_filas[+tr.dataset.i])); return; }
      if ('quitarEstado' in b.dataset) { _estado = null; pintar(); return; }
      if (b.dataset.pest || b.dataset.irPest) {
        const misma = b.dataset.irPest && b.dataset.irPest === _pestana && (b.dataset.irEstado || null) === _estado;
        _pestana = b.dataset.pest || b.dataset.irPest;
        _estado = b.dataset.pest ? null : misma ? null : (b.dataset.irEstado || null);   // otra pulsación en la misma cifra: quita el filtro
        pintar();
        if (b.dataset.irPest) { const t = $('af-tabla'); if (t) t.scrollIntoView({ block: 'nearest' }); return; } const t = $('af-cuerpo').querySelector(`[data-pest="${_pestana}"]`); if (t) t.focus(); return; }
      if ('csv' in b.dataset) { csv(); return; }
      if ('pdf' in b.dataset) { pdf(); return; }
      if (b.dataset.guardarPan) { guardarPan(b.dataset.guardarPan, b); return; }
      if (b.dataset.veh) { const ir = irAVehiculo(b.dataset.veh); if (ir) ir(); return; }
      if (b.dataset.ord) {
        const i = +b.dataset.ord, [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
        _orden[_pestana] = [i, i === c ? -dir : 1];
        pintarTabla();
        $('af-tabla').querySelector(`[data-ord="${i}"]`).focus();
      }
    });
  }

  window.analisisFacturaAbrir = function () { if (_res) pintar(); else $('af-cuerpo').innerHTML = blanco(); };
  window.analisisFacturaOlvidar = function () { _res = null; _factura = null; _estado = null; cerrarCorregir(); if ($('af-cuerpo')) { $('af-cuerpo').innerHTML = ''; $('af-nombre').textContent = 'Ninguna'; } };
  // Para las pruebas: leer el texto ya sacado del PDF
  window._afLeerFactura = leerFactura;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar); else enganchar();
})();
