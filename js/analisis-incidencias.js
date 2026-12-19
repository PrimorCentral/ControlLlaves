// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/analisis-incidencias.js — Análisis › Incidencias
// ════════════════════════════════════════════════════════════════════════════
// Con las incidencias (tabla incidencias), sus averías (averias: taller y cuándo se
// reparó) y los bloqueos (bloqueos_historial: cuánto tiempo estuvo parado) saca:
//  · Cifras: cuántas, de qué tipo, cuántas siguen abiertas, cuánto se tarda en
//    resolverlas y cuántos días han estado parados los vehículos.
//  · Por mes (por tipo) y por nave.
//  · Por vehículo, por taller, por responsable y las que siguen abiertas.
//  · Avisos: vehículos que se repiten, averías que vuelven al poco de repararse,
//    incidencias abiertas o en el taller demasiado tiempo, vehículos parados mucho.
// Misma página que Análisis › Repostajes (css/analisis.css). No busca sola.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const $ = id => document.getElementById(id);
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const TIPOS = { averia: 'Avería', accidente: 'Accidente', revision: 'Revisión', otro: 'Otro' };
  const tipoDe = i => TIPOS[i.tipo] || 'Incidencia';             // las antiguas no tienen tipo
  const grupoTipo = i => i.tipo === 'averia' ? 'averia' : i.tipo === 'accidente' ? 'accidente' : 'otras';
  const ABIERTA_MUCHO = 7, TALLER_MUCHO = 10, PARADO_MUCHO = 15, SE_REPITE = 3, VUELVE = 30;

  let _res = null, _pestana = 'vehiculos';
  const _orden = {};

  const iso = d => d.toLocaleDateString('sv');
  const dia = s => new Date(String(s).slice(0, 10) + 'T12:00:00');
  const media = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const ent = v => v == null ? '—' : Math.round(v).toLocaleString('es-ES');
  const dias1 = v => v == null ? '—' : v < 1 ? 'Menos de 1 día' : v.toLocaleString('es-ES', { maximumFractionDigits: 1 }) + (Math.round(v * 10) === 10 ? ' día' : ' días');
  const ahora = () => Date.now();
  // «NEUMATICOS REINA - 17:00H» → «NEUMATICOS REINA»
  const tallerDe = a => String(a.taller || '').replace(/\s*-\s*\d{1,2}:\d{2}\s*H?\s*$/i, '').trim().toUpperCase();

  // ── Filtros ───────────────────────────────────────────────────────────────
  function ponerPeriodo(p) {
    const h = new Date(), d = new Date();
    if (p === 'mes') d.setMonth(d.getMonth() - 1);
    else if (p === '3m') d.setMonth(d.getMonth() - 3);
    else if (p === '6m') d.setMonth(d.getMonth() - 6);
    else if (p === 'ano') d.setMonth(0, 1);
    else return;
    $('ai-desde').value = iso(d);
    $('ai-hasta').value = iso(h);
  }
  function rellenarFiltros() {
    const grupos = gruposVisibles().filter(g => g.vehiculos.length);
    lstOpciones('ai-nave', 'Todas', grupos.map(g => g.nombre));
    const nave = $('ai-nave').value;
    lstOpciones('ai-vehiculo', 'Todos', grupos.filter(g => !nave || g.nombre === nave).flatMap(g => g.vehiculos.filter(v => !v.archivado).map(v => v.matricula)).sort());
    $('ai-vehiculo').closest('label').hidden = false;
  }
  function filtrosInicio() {
    $('ai-periodo').value = '6m';
    ponerPeriodo('6m');
    $('ai-nave').value = $('ai-vehiculo').value = $('ai-tipo').value = '';
  }

  // ── Datos ─────────────────────────────────────────────────────────────────
  async function todo(q) {
    const filas = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await q().range(i, i + 999);
      if (error) throw new Error(error.message);
      filas.push(...(data || []));
      if (!data || data.length < 1000) return filas;
    }
  }
  async function buscar() {
    const desde = $('ai-desde').value, hasta = $('ai-hasta').value;
    if (!desde || !hasta || desde > hasta) { mostrarToast('Pon bien las fechas: «Desde» no puede ser después de «Hasta».', 'error'); return; }
    $('ai-cuerpo').innerHTML = '<div class="an-aviso cargando-linea">Buscando…</div>';
    let inc, av, bl;
    try {
      [inc, av, bl] = await Promise.all([
        todo(() => sb.from('incidencias').select('id, fecha, turno, matricula, descripcion, responsable, estado, resuelto_por, fecha_resolucion, timestamp, tipo, resolucion').lte('fecha', hasta).order('fecha')),
        todo(() => sb.from('averias').select('id, matricula, fecha, estado, taller, fecha_cierre, incidencia_id, inmoviliza, descripcion').order('fecha')),
        todo(() => sb.from('bloqueos_historial').select('matricula, motivo, desde, hasta').lte('desde', hasta + 'T23:59:59').order('desde'))
      ]);
    } catch (e) {
      $('ai-cuerpo').innerHTML = `<div class="an-aviso">${consultaRecienCancelada() ? 'Búsqueda cancelada. Pulsa «Buscar» para volver a intentarlo.' : 'No se pudieron cargar las incidencias: ' + esc(e.message)}</div>`;
      return;
    }
    const nave = $('ai-nave').value, veh = $('ai-vehiculo').value, tipo = $('ai-tipo').value;
    const vale = m => puedeVerVehiculo(m) && (!nave || _registroGrupoActual(m) === nave) && (!veh || m === veh);
    _res = calcular(inc.filter(i => vale(i.matricula)), av.filter(a => vale(a.matricula)), bl.filter(b => vale(b.matricula)), desde, hasta, tipo);
    pintar();
  }

  // ── Cálculos ──────────────────────────────────────────────────────────────
  function calcular(todasInc, averias, bloqueos, desde, hasta, tipoFiltro) {
    const avDe = {};
    averias.forEach(a => { if (a.incidencia_id) avDe[a.incidencia_id] = a; });
    const enTipo = i => !tipoFiltro || grupoTipo(i) === tipoFiltro;
    const inc = todasInc.filter(i => i.fecha >= desde && enTipo(i)).map(i => {
      const a = avDe[i.id] || null, abierta = i.estado !== 'COMPLETADO';
      const ini = new Date(i.timestamp || i.fecha + 'T08:00:00').getTime();
      return { ...i, av: a, abierta, tipoTxt: tipoDe(i), grupo: grupoTipo(i), nave: _registroGrupoActual(i.matricula) || '—',
        resolver: !abierta && i.fecha_resolucion ? Math.max(0, (new Date(i.fecha_resolucion) - ini) / 864e5) : null,
        lleva: abierta ? (ahora() - ini) / 864e5 : null };
    });

    // Días parado (bloqueado) dentro del periodo
    const t0 = dia(desde).setHours(0, 0, 0, 0), t1 = Math.min(dia(hasta).setHours(23, 59, 59, 999), ahora());
    const parado = {}, bloqs = [];
    bloqueos.forEach(b => {
      const a = Math.max(new Date(b.desde).getTime(), t0), z = Math.min(b.hasta ? new Date(b.hasta).getTime() : ahora(), t1);
      if (z <= a) return;
      parado[b.matricula] = (parado[b.matricula] || 0) + (z - a) / 864e5;
      bloqs.push({ ...b, dias: (z - a) / 864e5 });
    });

    // Avisos
    const avisos = [];
    const aviso = (fecha, matricula, tipo, txt, grave, ver) => avisos.push({ fecha, matricula, tipo, txt, grave, ver });
    const porVeh = {};
    inc.forEach(i => (porVeh[i.matricula] = porVeh[i.matricula] || []).push(i));
    Object.entries(porVeh).forEach(([m, l]) => {
      if (l.length >= SE_REPITE) aviso(l[l.length - 1].fecha, m, 'Se repite', `${l.length} incidencias en este periodo (${[...new Set(l.map(i => i.tipoTxt.toLowerCase()))].join(', ')})`, l.length >= SE_REPITE + 2, { inc: l });
    });
    // Avería que vuelve al poco de repararse (con cualquier avería anterior, aunque sea de antes del periodo)
    const avVeh = {};
    averias.forEach(a => (avVeh[a.matricula] = avVeh[a.matricula] || []).push(a));
    Object.entries(avVeh).forEach(([m, l]) => l.forEach((a, k) => {
      if (a.fecha < desde || a.fecha > hasta) return;
      const ant = l.slice(0, k).filter(x => x.fecha_cierre && x.fecha_cierre <= a.fecha).pop();
      if (!ant) return;
      const d = Math.round((dia(a.fecha) - dia(ant.fecha_cierre)) / 864e5);
      if (d <= VUELVE) aviso(a.fecha, m, 'Vuelve a averiarse', `Nueva avería ${d === 0 ? 'el mismo día que se reparó' : d === 1 ? 'al día siguiente de reparar' : `a los ${d} días de reparar`} la anterior${tallerDe(ant) ? ' (' + tallerDe(ant) + ')' : ''}`, d <= 7, { av: [a, ant] });
    }));
    inc.forEach(i => {
      if (i.abierta && i.lleva > ABIERTA_MUCHO && !(i.av && i.av.estado === 'en_taller')) aviso(i.fecha, i.matricula, 'Mucho tiempo abierta', `${i.tipoTxt} sin resolver desde hace ${Math.floor(i.lleva)} días: ${i.descripcion || ''}`, i.lleva > ABIERTA_MUCHO * 2, { inc: [i] });
    });
    averias.forEach(a => {
      if (a.estado !== 'en_taller') return;
      const d = Math.floor((ahora() - dia(a.fecha)) / 864e5);
      if (d > TALLER_MUCHO) aviso(a.fecha, a.matricula, 'Mucho tiempo en el taller', `En ${tallerDe(a) || 'el taller'} desde hace ${d} días`, d > TALLER_MUCHO * 2, { av: [a] });
    });
    Object.entries(parado).forEach(([m, d]) => { if (d > PARADO_MUCHO) aviso(hasta, m, 'Mucho tiempo parado', `${Math.round(d)} días bloqueado en este periodo`, d > PARADO_MUCHO * 2, { bl: bloqs.filter(b => b.matricula === m) }); });
    avisos.sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.grave ? 1 : 0) - (a.grave ? 1 : 0));

    // Agrupar
    const cuenta = l => ({
      n: l.length, averia: l.filter(i => i.grupo === 'averia').length, accidente: l.filter(i => i.grupo === 'accidente').length,
      otras: l.filter(i => i.grupo === 'otras').length, abiertas: l.filter(i => i.abierta).length,
      resolver: media(l.filter(i => i.resolver != null).map(i => i.resolver)), ultima: l.map(i => i.fecha).sort().pop()
    });
    const agrupar = clave => {
      const g = {};
      inc.forEach(i => { const k = clave(i); if (k) (g[k] = g[k] || []).push(i); });
      return Object.entries(g).map(([k, l]) => ({ k, l, ...cuenta(l) }));
    };
    const vehiculos = agrupar(i => i.matricula);
    Object.keys(parado).forEach(m => { if (!vehiculos.some(v => v.k === m) && !tipoFiltro) vehiculos.push({ k: m, l: [], ...cuenta([]) }); });
    vehiculos.forEach(v => {
      v.nave = _registroGrupoActual(v.k) || '—';
      v.parado = parado[v.k] || 0;
      v.avisos = avisos.filter(a => a.matricula === v.k).length;
    });
    const responsables = agrupar(i => String(i.responsable || '').trim().toUpperCase());
    responsables.forEach(r => { r.resueltasL = inc.filter(i => !i.abierta && String(i.resuelto_por || '').trim().toUpperCase() === r.k); r.resueltas = r.resueltasL.length; });
    // Talleres: averías del periodo que pasaron por un taller
    const tall = {};
    averias.filter(a => a.fecha >= desde && a.fecha <= hasta && tallerDe(a) && (!tipoFiltro || tipoFiltro === 'averia')).forEach(a => (tall[tallerDe(a)] = tall[tallerDe(a)] || []).push(a));
    const talleres = Object.entries(tall).map(([k, l]) => {
      const hechas = l.filter(a => a.estado === 'reparada' && a.fecha_cierre);
      return { k, l, hechas, n: l.length, vehiculos: new Set(l.map(a => a.matricula)).size, reparadas: hechas.length, ahora: l.filter(a => a.estado === 'en_taller').length,
        dias: media(hechas.map(a => Math.max(0, (dia(a.fecha_cierre) - dia(a.fecha)) / 864e5))), ultima: l.map(a => a.fecha).sort().pop() };
    });

    const meses = {}, naves = {};
    inc.forEach(i => {
      const m = i.fecha.slice(0, 7);
      meses[m] = meses[m] || { averia: 0, accidente: 0, otras: 0 };
      meses[m][i.grupo]++;
      naves[i.nave] = (naves[i.nave] || 0) + 1;
    });
    const abiertas = inc.filter(i => i.abierta);
    return { desde, hasta, inc, bloqs, total: cuenta(inc), vehiculos, responsables, talleres, abiertas, avisos, meses, naves,
      diasParado: Object.values(parado).reduce((s, d) => s + d, 0), paradosN: Object.keys(parado).length,
      masAntigua: abiertas.length ? Math.max(...abiertas.map(i => i.lleva)) : null };
  }

  // ── Pintar ────────────────────────────────────────────────────────────────
  const PESTANAS = [['vehiculos', 'Por vehículo'], ['talleres', 'Por taller'], ['responsables', 'Por responsable'], ['abiertas', 'Abiertas'], ['avisos', 'Avisos']];
  function pintar() {
    const r = _res, t = r.total;
    if (!t.n && !r.paradosN) { $('ai-cuerpo').innerHTML = '<div class="an-aviso">No hay incidencias con estos filtros.</div>'; return; }
    const tile = (lbl, val, sub, cls, det) => `<${det ? `button type="button" data-kpi="${det}"` : 'div'} class="an-kpi${cls ? ' ' + cls : ''}"><span>${lbl}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</${det ? 'button' : 'div'}>`;
    const cuenta = (pest, n) => n && (pest === 'abiertas' || pest === 'avisos') ? `<em>${n}</em>` : '';
    $('ai-cuerpo').innerHTML = `
      <div class="an-kpis">
        ${tile('Incidencias', ent(t.n), `${r.vehiculos.filter(v => v.n).length} vehículos`, '', t.n && 'todas')}
        ${tile('Averías', ent(t.averia), t.n ? Math.round(t.averia / t.n * 100) + ' % del total' : '', '', t.averia && 'averia')}
        ${tile('Accidentes', ent(t.accidente), t.n ? Math.round(t.accidente / t.n * 100) + ' % del total' : '', '', t.accidente && 'accidente')}
        ${tile('Otras', ent(t.otras), 'Incidencias, revisiones…', '', t.otras && 'otras')}
        ${tile('Siguen abiertas', ent(t.abiertas), r.masAntigua != null ? `La más antigua, hace ${Math.floor(r.masAntigua)} días` : 'Ninguna', t.abiertas ? 'aviso' : '', t.abiertas && 'abiertas')}
        ${tile('Tiempo en resolver', dias1(t.resolver), 'De media, desde que se apunta', '', t.resolver != null && 'resueltas')}
        ${tile('Días parados', ent(r.diasParado), `${r.paradosN} vehículo${r.paradosN === 1 ? '' : 's'} bloqueado${r.paradosN === 1 ? '' : 's'}`, '', r.paradosN && 'parados')}
        ${tile('Avisos', ent(r.avisos.length), 'Cosas que mirar', r.avisos.length ? 'mal' : '', r.avisos.length && 'avisos')}
      </div>
      <div class="an-graficas">
        <section class="an-caja"><h3>Por mes <span class="ai-leyenda"><i class="ai-c-averia"></i>Averías <i class="ai-c-accidente"></i>Accidentes <i class="ai-c-otras"></i>Otras</span></h3>${graficaMeses(r)}</section>
        <section class="an-caja"><h3>Por nave</h3>${graficaNaves(r)}</section>
      </div>
      <div class="an-tablas">
        <div class="an-tabs" role="tablist">${PESTANAS.map(([id, txt]) => `<button type="button" role="tab" data-pest="${id}" aria-selected="${id === _pestana}"${cuenta(id, r[id].length) ? ' class="hay"' : ''}>${txt}${cuenta(id, r[id].length)}</button>`).join('')}</div>
        <section class="an-caja an-lista">
          <div class="lst-barra">
            <h2>${PESTANAS.find(p => p[0] === _pestana)[1]}</h2>
            <span class="lst-hueco"></span>
            <button type="button" class="lst-acc" data-csv>CSV</button>
            <input type="search" class="lst-q" id="ai-q" placeholder="Buscar en la lista…" aria-label="Buscar en la lista" autocomplete="off">
            <span class="lst-total" role="status" id="ai-total"></span>
          </div>
          <div class="an-tabla" id="ai-tabla"></div>
        </section>
      </div>`;
    pintarTabla();
  }

  function graficaMeses(r) {
    const d1 = dia(r.desde), d2 = dia(r.hasta), lista = [];
    for (let d = new Date(d1.getFullYear(), d1.getMonth(), 1); d <= d2; d.setMonth(d.getMonth() + 1)) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, x = r.meses[k] || { averia: 0, accidente: 0, otras: 0 };
      lista.push({ k, txt: MESES[d.getMonth()] + (d.getMonth() === 0 || !lista.length ? ' ' + String(d.getFullYear()).slice(2) : ''), ...x, n: x.averia + x.accidente + x.otras });
    }
    const max = Math.max(...lista.map(x => x.n), 1);
    return `<div class="an-barras" style="--n:${lista.length}">${lista.map(x => `
      <button type="button" class="an-barra" data-mes="${x.k}" title="${x.txt}: ${x.averia} averías, ${x.accidente} accidentes, ${x.otras} otras. Pulsa para verlas"${x.n ? '' : ' disabled'}>
        <b>${x.n || ''}</b><i class="ai-pila" style="height:${x.n / max * 100}%">${['otras', 'accidente', 'averia'].map(g => x[g] ? `<u class="ai-c-${g}" style="flex:${x[g]}"></u>` : '').join('')}</i><span>${x.txt}</span>
      </button>`).join('')}</div>`;
  }
  function graficaNaves(r) {
    const l = Object.entries(r.naves).sort((a, b) => b[1] - a[1]), max = Math.max(...l.map(x => x[1]), 1);
    return l.length ? `<div class="an-horiz">${l.map(([n, c]) => `<button type="button" data-nave="${esc(n)}" title="Ver las de ${esc(n)}"><span>${esc(n)}</span><i><em style="width:${c / max * 100}%"></em></i><b>${c}</b></button>`).join('')}</div>` : '<div class="an-horiz"><span>—</span></div>';
  }

  function columnas() {
    const link = (ir, txt) => ir ? `<button type="button" class="lst-link" data-ir>${esc(txt)}</button>` : esc(txt);
    const avisos = n => n ? `<span class="lst-mal">${n}</span>` : '<span class="an-cero">0</span>';
    // 5.º: lo que se ve al pulsar el número
    const num = (t, f, det) => [t, f, x => ent(f(x)), 'lst-num', det];
    const de = g => x => verInc(x.k, g ? TIPO_PLURAL[g] : 'Incidencias', x.l.filter(i => !g || (g === 'abiertas' ? i.abierta : i.grupo === g)));
    if (_pestana === 'vehiculos') return [
      ['Vehículo', x => x.k, x => link(irAVehiculo(x.k), x.k)], ['Nave', x => x.nave, x => esc(x.nave)],
      num('Total', x => x.n, de()), num('Averías', x => x.averia, de('averia')), num('Accidentes', x => x.accidente, de('accidente')), num('Otras', x => x.otras, de('otras')),
      ['Abiertas', x => x.abiertas, x => x.abiertas ? `<span class="lst-falta">${x.abiertas}</span>` : '<span class="an-cero">0</span>', 'lst-num', de('abiertas')],
      ['Días parado', x => x.parado, x => x.parado ? ent(x.parado) : '<span class="an-cero">0</span>', 'lst-num', x => verBloqueos(x.k, _res.bloqs.filter(b => b.matricula === x.k))],
      ['Tiempo en resolver', x => x.resolver, x => dias1(x.resolver), 'lst-num', x => verInc(x.k, 'Resueltas', x.l.filter(i => !i.abierta))],
      ['Última', x => x.ultima || '', x => lstFecha(x.ultima)],
      ['Avisos', x => x.avisos, x => avisos(x.avisos), 'lst-num', x => verAvisos(x.k, _res.avisos.filter(a => a.matricula === x.k))]
    ];
    if (_pestana === 'talleres') return [
      ['Taller', x => x.k, x => esc(x.k), 'lst-nom'], num('Averías', x => x.n, x => verAverias(x.k, 'Averías', x.l)), num('Vehículos', x => x.vehiculos, x => verAverias(x.k, 'Averías', x.l)),
      num('Reparadas', x => x.reparadas, x => verAverias(x.k, 'Reparadas', x.hechas)),
      ['Ahora en el taller', x => x.ahora, x => x.ahora ? `<span class="lst-falta">${x.ahora}</span>` : '<span class="an-cero">0</span>', 'lst-num', x => verAverias(x.k, 'Ahora en el taller', x.l.filter(a => a.estado === 'en_taller'))],
      ['Tiempo hasta reparar', x => x.dias, x => dias1(x.dias), 'lst-num', x => verAverias(x.k, 'Reparadas', x.hechas)], ['Última', x => x.ultima || '', x => lstFecha(x.ultima)]
    ];
    if (_pestana === 'responsables') return [
      ['Responsable', x => x.k, x => esc(x.k), 'lst-nom'], num('Apuntadas', x => x.n, de()), num('Averías', x => x.averia, de('averia')), num('Accidentes', x => x.accidente, de('accidente')), num('Otras', x => x.otras, de('otras')),
      num('Resueltas por él', x => x.resueltas, x => verInc(x.k, 'Resueltas por él', x.resueltasL)), ['Última', x => x.ultima || '', x => lstFecha(x.ultima)]
    ];
    if (_pestana === 'abiertas') return [
      ['Fecha', i => i.fecha, i => lstFecha(i.fecha)], ['Vehículo', i => i.matricula, i => link(irAVehiculo(i.matricula), i.matricula)], ['Nave', i => i.nave, i => esc(i.nave)],
      ['Tipo', i => i.tipoTxt, i => esc(i.tipoTxt)], ['Descripción', i => i.descripcion || '', i => esc(i.descripcion || ''), 'lst-texto'],
      ['Lleva', i => i.lleva, i => `<span class="${i.lleva > ABIERTA_MUCHO ? 'lst-mal' : ''}">${dias1(i.lleva)}</span>`, 'lst-num'],
      ['Ahora', i => i.av ? i.av.estado : '', i => !i.av ? lstPunto('aviso', 'Sin gestionar') : i.av.estado === 'en_taller' ? lstPunto('ok', 'En taller' + (tallerDe(i.av) ? ' · ' + tallerDe(i.av) : '')) : lstPunto('aviso', 'Avería abierta')]
    ];
    return [
      ['Fecha', a => a.fecha, a => lstFecha(a.fecha)], ['Vehículo', a => a.matricula, a => link(irAVehiculo(a.matricula), a.matricula)],
      ['Aviso', a => a.tipo, a => lstPunto(a.grave ? 'mal' : 'aviso', a.tipo)], ['Detalle', a => a.txt, a => esc(a.txt), 'lst-texto'],
      ['', () => 1, () => 'Ver', 'lst-num', a => a.ver.inc ? verInc(a.matricula, a.tipo, a.ver.inc) : a.ver.av ? verAverias(a.matricula, a.tipo, a.ver.av) : verBloqueos(a.matricula, a.ver.bl)]
    ];
  }
  const filasPestana = () => _res[_pestana];
  const ordenInicial = { vehiculos: [2, -1], talleres: [1, -1], responsables: [1, -1], abiertas: [5, -1], avisos: [0, -1] };

  function filasOrdenadas(cols) {
    const [c, dir] = _orden[_pestana] || ordenInicial[_pestana], val = cols[c][1];
    return [...filasPestana()].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })) * dir;
    });
  }
  function filtrarTexto(cols, filas) {
    const q = ($('ai-q') || {}).value || '';
    if (!q.trim()) return filas;
    const d = document.createElement('div');
    return filas.filter(f => lstContiene(q, cols.map(c => { d.innerHTML = String(c[2](f)); return d.textContent; })));
  }
  function pintarTabla() {
    const cols = columnas(), todas = filasOrdenadas(cols), filas = filtrarTexto(cols, todas), [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
    $('ai-total').innerHTML = filas.length === todas.length ? `Total <b>${todas.length}</b>` : `<b>${filas.length}</b> de ${todas.length}`;
    $('ai-tabla').innerHTML = `<div class="lst-tabla"><table><thead><tr>${cols.map(([t, , , cls], i) =>
      `<th class="${cls || ''}" aria-sort="${i === c ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-ord="${i}">${t}${i === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${filas.length ? filas.map((f, i) => `<tr data-i="${i}">${cols.map(([, v, h, cls, det], c) => `<td class="${cls || ''}">${det && (typeof v(f) !== 'number' || v(f) > 0) ? `<button type="button" class="an-num" data-det="${c}">${h(f)}</button>` : h(f)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cols.length}" class="lst-vacio">${todas.length ? 'Nada de la lista coincide con lo que has escrito.' : _pestana === 'avisos' ? 'Nada que mirar en este periodo.' : _pestana === 'abiertas' ? 'No queda ninguna abierta.' : 'Nada en este periodo.'}</td></tr>`}</tbody></table></div>`;
    $('ai-tabla')._filas = filas;
  }
  function csv() {
    const todas = columnas(), filas = filtrarTexto(todas, filasOrdenadas(todas)), cols = todas.filter(c => c[0]);
    const txt = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
    const linea = a => a.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [linea(cols.map(c => c[0])), ...filas.map(f => linea(cols.map(c => txt(String(c[2](f))))))].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `Analisis incidencias ${_pestana} ${_res.desde} a ${_res.hasta}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ── Eventos ───────────────────────────────────────────────────────────────
  const blanco = () => '<div class="an-aviso">Elige el periodo y pulsa «Buscar».</div>';
  function enganchar() {
    const p = $('tab-panel-anincidencias');
    if (!p) return;
    $('ai-buscar').onclick = buscar;
    $('ai-limpiar').onclick = () => { filtrosInicio(); rellenarFiltros(); _res = null; $('ai-cuerpo').innerHTML = blanco(); };
    $('ai-periodo').onchange = e => ponerPeriodo(e.target.value);
    ['ai-desde', 'ai-hasta'].forEach(id => $(id).addEventListener('input', () => { $('ai-periodo').value = 'otro'; }));
    $('ai-nave').onchange = () => { $('ai-vehiculo').value = ''; rellenarFiltros(); };
    p.querySelector('.lst-filtros').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); buscar(); } });
    $('ai-cuerpo').addEventListener('input', e => { if (e.target.id === 'ai-q') pintarTabla(); });
    $('ai-cuerpo').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !_res) return;
      if (b.dataset.pest) { _pestana = b.dataset.pest; pintar(); $('ai-cuerpo').querySelector(`[data-pest="${_pestana}"]`).focus(); return; }
      if ('csv' in b.dataset) { csv(); return; }
      if (b.dataset.ord) {
        const i = +b.dataset.ord, [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
        _orden[_pestana] = [i, i === c ? -dir : (typeof columnas()[i][1](filasPestana()[0] || {}) === 'number' ? -1 : 1)];
        pintarTabla();
        $('ai-tabla').querySelector(`[data-ord="${i}"]`).focus();
        return;
      }
      if (b.dataset.det) { const f = $('ai-tabla')._filas[+b.closest('tr').dataset.i]; columnas()[+b.dataset.det][4](f); return; }
      if (b.dataset.kpi) {
        const k = b.dataset.kpi;
        if (k === 'abiertas' || k === 'avisos') { _pestana = k; pintar(); return; }
        if (k === 'parados') { verBloqueos('Todo el periodo', _res.bloqs); return; }
        if (k === 'resueltas') { verInc('Todo el periodo', 'Resueltas', _res.inc.filter(i => !i.abierta)); return; }
        verInc('Todo el periodo', k === 'todas' ? 'Incidencias' : TIPO_PLURAL[k], _res.inc.filter(i => k === 'todas' || i.grupo === k));
        return;
      }
      if (b.dataset.mes) { verInc(b.querySelector('span').textContent, 'Incidencias del mes', _res.inc.filter(i => i.fecha.startsWith(b.dataset.mes))); return; }
      if (b.dataset.nave) { verInc(b.dataset.nave, 'Incidencias de la nave', _res.inc.filter(i => i.nave === b.dataset.nave)); return; }
      if ('ir' in b.dataset) {
        const f = $('ai-tabla')._filas[+b.closest('tr').dataset.i], ir = irAVehiculo(f.k || f.matricula);
        if (ir) ir();
      }
    });
  }

  // ── Ventana «Detalle» (abrirDetalle, js/listas.js) ─────────────────────────
  const TIPO_PLURAL = { averia: 'Averías', accidente: 'Accidentes', otras: 'Otras', abiertas: 'Abiertas' };
  const periodo = () => `${lstFecha(_res.desde)} a ${lstFecha(_res.hasta)}`;
  const enlaceVeh = m => irAVehiculo(m) ? `<button type="button" class="lst-link" data-veh="${esc(m)}">${esc(m)}</button>` : esc(m);
  const fechaHora = v => v ? new Date(v).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  function detalleClics(ov) {
    ov.addEventListener('click', e => { const b = e.target.closest('[data-veh]'); if (b) { const ir = irAVehiculo(b.dataset.veh); if (ir) ir(); } });
  }
  function verInc(quien, que, l) {
    detalleClics(abrirDetalle(`${que} · ${periodo()}`, quien, [
      ['Fecha', i => lstFecha(i.fecha) + (i.turno ? ` <small class="an-cero">${esc(i.turno === 'MANANA' ? 'mañana' : i.turno.toLowerCase())}</small>` : '')],
      ['Vehículo', i => enlaceVeh(i.matricula)], ['Tipo', i => esc(i.tipoTxt)],
      ['Descripción', i => esc(i.descripcion || ''), 'lst-texto'],
      ['Apuntó', i => esc(i.responsable || '—'), 'lst-nom'],
      ['Estado', i => i.abierta ? lstPunto('aviso', 'Abierta · lleva ' + dias1(i.lleva).toLowerCase()) : lstPunto('ok', 'Resuelta ' + fechaHora(i.fecha_resolucion))],
      ['Resolvió', i => esc(i.abierta ? '—' : (i.resuelto_por || '—') + (i.resolucion ? ' · ' + i.resolucion : '')), 'lst-nom'],
      ['Taller', i => i.av && tallerDe(i.av) ? esc(tallerDe(i.av)) : '—', 'lst-nom']
    ], [...l].sort((a, b) => b.fecha.localeCompare(a.fecha))));
  }
  function verAverias(quien, que, l) {
    const est = { abierta: ['aviso', 'Abierta'], en_taller: ['aviso', 'En taller'], reparada: ['ok', 'Reparada'] };
    detalleClics(abrirDetalle(`${que} · ${periodo()}`, quien, [
      ['Fecha', a => lstFecha(a.fecha)], ['Vehículo', a => enlaceVeh(a.matricula)], ['Avería', a => esc(a.descripcion || ''), 'lst-texto'],
      ['Taller', a => esc(tallerDe(a) || '—'), 'lst-nom'], ['Estado', a => lstPunto(...(est[a.estado] || ['gris', a.estado || '—']))],
      ['Reparada', a => lstFecha(a.fecha_cierre) || '—'],
      ['Días', a => a.fecha_cierre ? ent((dia(a.fecha_cierre) - dia(a.fecha)) / 864e5) : ent((ahora() - dia(a.fecha)) / 864e5) + ' (sigue)', 'lst-num']
    ], [...l].sort((a, b) => b.fecha.localeCompare(a.fecha))));
  }
  function verBloqueos(quien, l) {
    detalleClics(abrirDetalle(`Días parados · ${periodo()}`, quien, [
      ['Vehículo', b => enlaceVeh(b.matricula)], ['Bloqueado', b => fechaHora(b.desde)], ['Desbloqueado', b => b.hasta ? fechaHora(b.hasta) : lstPunto('mal', 'Sigue bloqueado')],
      ['Motivo', b => esc(b.motivo || '—'), 'lst-texto'], ['Días en el periodo', b => dias1(b.dias), 'lst-num']
    ], [...l].sort((a, b) => String(b.desde).localeCompare(String(a.desde)))));
  }
  function verAvisos(quien, l) {
    detalleClics(abrirDetalle(`Avisos · ${periodo()}`, quien, [
      ['Fecha', a => lstFecha(a.fecha)], ['Vehículo', a => enlaceVeh(a.matricula)], ['Aviso', a => lstPunto(a.grave ? 'mal' : 'aviso', a.tipo)], ['Detalle', a => esc(a.txt), 'lst-texto']
    ], l));
  }

  window.analisisIncidenciasAbrir = function () {
    if (!$('ai-desde').value) filtrosInicio();
    rellenarFiltros();
    if (_res) pintar(); else $('ai-cuerpo').innerHTML = blanco();
  };
  window.analisisIncidenciasNave = function () { if (!$('ai-desde')) return; rellenarFiltros(); if (_res) buscar(); };
  window.analisisIncidenciasOlvidar = function () { _res = null; if ($('ai-cuerpo')) { $('ai-desde').value = ''; $('ai-cuerpo').innerHTML = ''; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar); else enganchar();
})();
