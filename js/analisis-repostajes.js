// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/analisis-repostajes.js — Análisis › Repostajes
// ════════════════════════════════════════════════════════════════════════════
// Con los repostajes ya apuntados (tabla repostajes) saca:
//  · Cifras del periodo: gasto, ticket medio, km, coste por 100 km, cada cuántos días…
//  · Gasto por mes y por día de la semana.
//  · Por vehículo, por chofer y por tarjeta (tablas que se ordenan pulsando la cabecera).
//  · Avisos: cosas que no cuadran (km hacia atrás, importes raros, repostar con el
//    depósito medio lleno, pocos o demasiados km desde el anterior, tarjeta mucho rato fuera…).
// Los intervalos (días y km desde el anterior) se calculan con el repostaje anterior del
// mismo vehículo, aunque sea de antes del periodo: por eso se piden 90 días más.
// No hay litros, así que el consumo se da en euros: coste por 100 km.
// Lo que no se puede saber bien (importe absurdo, km hacia atrás) no cuenta en las cuentas.
// No busca solo: hay que pulsar «Buscar», como las listas.
// ════════════════════════════════════════════════════════════════════════════
(function () {
  const $ = id => document.getElementById(id);
  const IMPORTE_MAX = 1200;          // más que esto en un ticket es un error al escribirlo (igual que al apuntarlo: js/llaves-repostaje.js)
  const TARJETA_MUCHO = 180;         // minutos con la tarjeta fuera (3 h)
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  let _res = null;                   // resultado de la última búsqueda
  let _pestana = 'vehiculos';
  const _orden = {};                 // { pestaña: [columna, 1 | -1] }

  // ── Utilidades ────────────────────────────────────────────────────────────
  const iso = d => d.toLocaleDateString('sv');
  const dia = s => new Date(s + 'T12:00:00');
  const difDias = (a, b) => Math.round((dia(a) - dia(b)) / 864e5);
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : null; };
  const media = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const mediana = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const eur = (v, dec = 0) => v == null ? '—' : v.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' €';
  const ent = v => v == null ? '—' : Math.round(v).toLocaleString('es-ES');
  const dec1 = v => v == null ? '—' : v.toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const mins = v => v == null ? '—' : v < 60 ? Math.round(v) + ' min' : Math.floor(v / 60) + ' h ' + String(Math.round(v % 60)).padStart(2, '0');
  const minutosEntre = (a, b) => { const x = /^(\d+):(\d+)/.exec(a || ''), y = /^(\d+):(\d+)/.exec(b || ''); if (!x || !y) return null; const m = (+y[1] * 60 + +y[2]) - (+x[1] * 60 + +x[2]); return m >= 0 ? m : null; };

  // ── Filtros ───────────────────────────────────────────────────────────────
  function ponerPeriodo(p) {
    const h = new Date(), d = new Date();
    if (p === 'mes') d.setMonth(d.getMonth() - 1);
    else if (p === '3m') d.setMonth(d.getMonth() - 3);
    else if (p === '6m') d.setMonth(d.getMonth() - 6);
    else if (p === 'ano') d.setMonth(0, 1);
    else return;
    $('an-desde').value = iso(d);
    $('an-hasta').value = iso(h);
  }
  function rellenarFiltros() {
    const grupos = gruposVisibles().filter(g => g.vehiculos.length);
    lstOpciones('an-nave', 'Todas', grupos.map(g => g.nombre));
    const nave = $('an-nave').value;
    lstOpciones('an-vehiculo', 'Todos', grupos.filter(g => !nave || g.nombre === nave).flatMap(g => g.vehiculos.filter(v => !v.archivado).map(v => v.matricula)).sort());
    $('an-vehiculo').closest('label').hidden = false;
  }
  function filtrosInicio() {
    $('an-periodo').value = '3m';
    ponerPeriodo('3m');
    $('an-nave').value = '';
    $('an-vehiculo').value = '';
  }

  // ── Datos ─────────────────────────────────────────────────────────────────
  async function pedir(desde, hasta) {
    const filas = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from('repostajes')
        .select('id, fecha, matricula, usuario_chofer, kilometraje, num_tarjeta, hora_entrega, hora_devolucion, gasoil_antes, adblue_antes, ticket_importe, ticket_ref, resp_recibe, sin_repostar, motivo_sin_repostar, estado')
        .gte('fecha', desde).lte('fecha', hasta).order('fecha').order('hora_entrega').range(i, i + 999);
      if (error) throw new Error(error.message);
      filas.push(...(data || []));
      if (!data || data.length < 1000) return filas;
    }
  }

  async function buscar() {
    const desde = $('an-desde').value, hasta = $('an-hasta').value;
    if (!desde || !hasta || desde > hasta) { mostrarToast('Pon bien las fechas: «Desde» no puede ser después de «Hasta».', 'error'); return; }
    const antes = new Date(dia(desde)); antes.setDate(antes.getDate() - 90);
    $('an-cuerpo').innerHTML = '<div class="an-aviso cargando-linea">Buscando…</div>';
    let filas;
    try { filas = await pedir(iso(antes), hasta); }
    catch (e) {
      $('an-cuerpo').innerHTML = `<div class="an-aviso">${consultaRecienCancelada() ? 'Búsqueda cancelada. Pulsa «Buscar» para volver a intentarlo.' : 'No se pudieron cargar los repostajes: ' + esc(e.message)}</div>`;
      return;
    }
    const nave = $('an-nave').value, veh = $('an-vehiculo').value;
    const vale = m => puedeVerVehiculo(m) && (!nave || _registroGrupoActual(m) === nave) && (!veh || m === veh);
    _res = calcular(filas.filter(r => r.estado === 'COMPLETADO' && vale(r.matricula)), desde, hasta);
    pintar();
  }

  // ── Cálculos ──────────────────────────────────────────────────────────────
  function calcular(todas, desde, hasta) {
    const porVeh = {};
    todas.forEach(r => (porVeh[r.matricula] = porVeh[r.matricula] || []).push(r));
    const reps = [], avisos = [];
    Object.values(porVeh).forEach(lista => {
      let ant = null;
      lista.forEach(r => {
        const e = { ...r, km: num(r.kilometraje), imp: num(r.ticket_importe), dep: num(r.gasoil_antes), fuera: minutosEntre(r.hora_entrega, r.hora_devolucion), nave: _registroGrupoActual(r.matricula) || '—' };
        if (r.sin_repostar) { e.sinRep = true; if (r.fecha >= desde) reps.push(e); return; }
        e.impMal = e.imp != null && (e.imp < 5 || e.imp > IMPORTE_MAX);
        if (ant) {
          e.dias = difDias(r.fecha, ant.fecha);
          if (e.km != null && ant.km != null) {
            e.kmAtras = e.km < ant.km;
            if (!e.kmAtras) e.kmDesde = e.km - ant.km;
          }
        }
        ant = e;
        if (r.fecha >= desde) reps.push(e);
      });
    });

    // Lo normal de cada vehículo, para saber qué se sale
    const normal = {};
    reps.filter(e => !e.sinRep).forEach(e => (normal[e.matricula] = normal[e.matricula] || []).push(e));
    Object.entries(normal).forEach(([m, l]) => {
      normal[m] = {
        km: mediana(l.filter(e => e.kmDesde > 0).map(e => e.kmDesde)),
        imp: mediana(l.filter(e => e.imp != null && !e.impMal).map(e => e.imp)),
        cien: mediana(l.filter(e => e.kmDesde >= 50 && e.imp != null && !e.impMal).map(e => e.imp / e.kmDesde * 100))
      };
    });
    const aviso = (e, tipo, txt, grave) => avisos.push({ e, tipo, txt, grave });
    reps.forEach(e => {
      if (e.sinRep) return;
      const n = normal[e.matricula] || {};
      if (e.kmAtras) aviso(e, 'Km hacia atrás', `Pone ${ent(e.km)} km, menos que en el repostaje anterior`, 1);
      if (e.impMal) aviso(e, 'Importe que no cuadra', `Ticket de ${eur(e.imp, 2)}. No cuenta en el gasto`, 1);
      else if (e.imp != null && n.imp && e.imp > n.imp * 1.8) aviso(e, 'Importe alto', `${eur(e.imp, 2)}; lo normal en este vehículo es ${eur(n.imp, 2)}`);
      if (e.dep != null && e.dep >= 50) aviso(e, 'Depósito medio lleno', `Llegó con el depósito al ${e.dep} %`);
      if (e.kmDesde != null && e.kmDesde < 100) aviso(e, 'Pocos km', `Solo ${ent(e.kmDesde)} km desde el repostaje anterior (${e.dias === 0 ? 'el mismo día' : 'hace ' + e.dias + ' día' + (e.dias === 1 ? '' : 's')})`);
      if (e.kmDesde != null && n.km && e.kmDesde > n.km * 2.2 && e.kmDesde > 600) aviso(e, 'Demasiados km', `${ent(e.kmDesde)} km desde el anterior; lo normal son ${ent(n.km)}. ¿Falta algún repostaje por apuntar?`);
      if (e.kmDesde >= 50 && e.imp != null && !e.impMal && n.cien && e.imp / e.kmDesde * 100 > n.cien * 1.8) aviso(e, 'Gasto alto para los km', `${eur(e.imp / e.kmDesde * 100, 2)} por 100 km; lo normal en este vehículo es ${eur(n.cien, 2)}`);
      if (e.fuera != null && e.fuera > TARJETA_MUCHO) aviso(e, 'Tarjeta mucho rato fuera', `${mins(e.fuera)} desde que se dio hasta que se devolvió`);
    });
    avisos.sort((a, b) => b.e.fecha.localeCompare(a.e.fecha) || (b.grave ? 1 : 0) - (a.grave ? 1 : 0));
    reps.forEach(e => { e.avisosL = avisos.filter(a => a.e === e); e.avisos = e.avisosL.length; });

    // Agrupar
    const llenos = reps.filter(e => !e.sinRep);
    const cuentaImp = e => e.imp != null && !e.impMal;
    const resumen = l => {
      const ok = l.filter(e => !e.sinRep), conImp = ok.filter(cuentaImp), conKm = ok.filter(e => e.kmDesde > 0);
      const par = conKm.filter(cuentaImp);   // con km y con importe: para el coste por km
      const kmPar = par.reduce((s, e) => s + e.kmDesde, 0);
      return {
        n: ok.length, sinRep: l.length - ok.length,
        gasto: conImp.reduce((s, e) => s + e.imp, 0), ticket: media(conImp.map(e => e.imp)),
        km: conKm.reduce((s, e) => s + e.kmDesde, 0), kmEntre: media(conKm.map(e => e.kmDesde)),
        dias: media(ok.filter(e => e.dias != null).map(e => e.dias)),
        cien: kmPar ? par.reduce((s, e) => s + e.imp, 0) / kmPar * 100 : null,
        dep: media(ok.filter(e => e.dep != null).map(e => e.dep)),
        fuera: media(l.filter(e => e.fuera != null).map(e => e.fuera)),
        avisos: l.reduce((s, e) => s + (e.avisos || 0), 0),
        ultimo: l.map(e => e.fecha).sort().pop()
      };
    };
    const agrupar = clave => {
      const g = {};
      reps.forEach(e => { const k = clave(e); if (k) (g[k] = g[k] || []).push(e); });
      return Object.entries(g).map(([k, l]) => ({ k, l, ...resumen(l) }));
    };
    const vehiculos = agrupar(e => e.matricula);
    const hoy = iso(new Date()), dPeriodo = difDias(hasta, desde) + 1;
    const enFlota = m => { for (const g of GRUPOS) { const x = g.vehiculos.find(v => v.matricula === m); if (x) return x; } return null; };
    vehiculos.forEach(v => {
      v.nave = v.l[0].nave;
      const f = enFlota(v.k);
      v.baja = !f ? 'Ya no está en la flota' : f.archivado ? 'Dado de baja' : '';
      v.kmDia = v.km ? v.km / dPeriodo : null;
      const ult = v.l.filter(e => !e.sinRep).map(e => e.fecha).sort().pop();
      v.ultimoLleno = ult;
      if (ult && v.dias && !v.baja) {
        const proximo = new Date(dia(ult)); proximo.setDate(proximo.getDate() + Math.round(v.dias));
        v.falta = difDias(iso(proximo), hoy);
      }
    });
    const choferes = agrupar(e => String(e.usuario_chofer || '').trim().toUpperCase());
    const tarjetas = agrupar(e => e.num_tarjeta ? String(e.num_tarjeta).trim() : '');
    const meses = {}, semana = DIAS.map(() => ({ n: 0, gasto: 0 }));
    llenos.forEach(e => {
      const m = e.fecha.slice(0, 7);
      meses[m] = meses[m] || { n: 0, gasto: 0 };
      meses[m].n++;
      const d = semana[(dia(e.fecha).getDay() + 6) % 7];
      d.n++;
      if (cuentaImp(e)) { meses[m].gasto += e.imp; d.gasto += e.imp; }
    });
    return { desde, hasta, reps, total: resumen(reps), vehiculos, choferes, tarjetas, avisos, meses, semana, malos: reps.filter(e => e.impMal || e.kmAtras).length };
  }

  // ── Pintar ────────────────────────────────────────────────────────────────
  function pintar() {
    const r = _res, t = r.total;
    if (!t.n && !t.sinRep) { $('an-cuerpo').innerHTML = '<div class="an-aviso">No hay repostajes con estos filtros.</div>'; return; }
    const tile = (lbl, val, sub, cls, det) => `<${det ? `button type="button" data-kpi="${det}"` : 'div'} class="an-kpi${cls ? ' ' + cls : ''}"><span>${lbl}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</${det ? 'button' : 'div'}>`;
    const html = `
      <div class="an-kpis">
        ${tile('Repostajes', ent(t.n), `${r.vehiculos.length} vehículos`, '', 'todos')}
        ${t.sinRep ? tile('Sin repostar', ent(t.sinRep), 'Devolvieron la tarjeta sin repostar', 'aviso', 'sinrep') : tile('Gasto', eur(t.gasto), `Ticket medio ${eur(t.ticket, 2)}`, '', 'todos')}
        ${t.sinRep ? tile('Gasto', eur(t.gasto), `Ticket medio ${eur(t.ticket, 2)} · ${ent(t.km)} km`, '', 'todos') : tile('Km recorridos', ent(t.km), `${ent(t.kmEntre)} km entre repostajes`, '', 'todos')}
        ${tile('Coste por 100 km', eur(t.cien, 2), 'Gasoil, según tickets')}
        ${tile('Cada cuántos días', t.dias == null ? '—' : dec1(t.dias) + ' días', 'Por vehículo, de media')}
        ${tile('Tarjeta fuera', mins(t.fuera), 'De media, por repostaje')}
        ${tile('Llegan con', t.dep == null ? '—' : Math.round(t.dep) + ' %', 'De depósito, de media')}
        ${tile('Avisos', ent(r.avisos.length), r.malos ? `${r.malos} con datos mal apuntados` : 'Cosas que no cuadran', r.avisos.length ? 'mal' : '', r.avisos.length ? 'avisos' : '')}
      </div>
      <div class="an-graficas">
        <section class="an-caja"><h3>Gasto por mes</h3>${graficaMeses(r)}</section>
        <section class="an-caja"><h3>Por día de la semana</h3>${graficaSemana(r)}</section>
      </div>
      <div class="an-tablas">
        <div class="an-tabs" role="tablist">
          ${PESTANAS.map(([id, txt]) => `<button type="button" role="tab" data-pest="${id}" aria-selected="${id === _pestana}"${id === 'avisos' && r.avisos.length ? ' class="hay"' : ''}>${txt}${id === 'avisos' && r.avisos.length ? `<em>${r.avisos.length}</em>` : ''}</button>`).join('')}
        </div>
        <section class="an-caja an-lista">
          <div class="lst-barra">
            <h2>${PESTANAS.find(p => p[0] === _pestana)[1]}</h2>
            <span class="lst-hueco"></span>
            <button type="button" class="lst-acc" data-csv>CSV</button>
            <input type="search" class="lst-q" id="an-q" placeholder="Buscar en la lista…" aria-label="Buscar en la lista" autocomplete="off">
            <span class="lst-total" role="status" id="an-total"></span>
          </div>
          <div class="an-tabla" id="an-tabla"></div>
        </section>
      </div>`;
    $('an-cuerpo').innerHTML = html;
    pintarTabla();
  }

  function graficaMeses(r) {
    const d1 = dia(r.desde), d2 = dia(r.hasta), lista = [];
    for (let d = new Date(d1.getFullYear(), d1.getMonth(), 1); d <= d2; d.setMonth(d.getMonth() + 1)) {
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      lista.push({ k, txt: MESES[d.getMonth()] + (d.getMonth() === 0 || !lista.length ? ' ' + String(d.getFullYear()).slice(2) : ''), ...(r.meses[k] || { n: 0, gasto: 0 }) });
    }
    const max = Math.max(...lista.map(x => x.gasto), 1);
    return `<div class="an-barras" style="--n:${lista.length}">${lista.map(x => `
      <button type="button" class="an-barra" data-mes="${x.k}" title="${x.txt}: ${eur(x.gasto)} en ${x.n} repostajes. Pulsa para verlos"${x.n ? '' : ' disabled'}>
        <b>${x.gasto ? eur(x.gasto) : ''}</b><i style="height:${Math.max(x.gasto / max * 100, x.gasto ? 2 : 0)}%"></i><span>${x.txt}</span><small>${x.n} rep.</small>
      </button>`).join('')}</div>`;
  }
  function graficaSemana(r) {
    const max = Math.max(...r.semana.map(x => x.n), 1);
    return `<div class="an-horiz">${r.semana.map((x, i) => `
      <button type="button" data-dia="${i}" title="Ver los repostajes de los ${DIAS[i].toLowerCase().replace(/([^s])$/, '$1s')}"${x.n ? '' : ' disabled'}><span>${DIAS[i]}</span><i><em style="width:${x.n / max * 100}%"></em></i><b>${x.n}</b></button>`).join('')}</div>`;
  }

  // Columnas de cada pestaña: [título, valor para ordenar, html, clase]
  function columnas() {
    const avisosCelda = n => n ? `<span class="lst-mal">${n}</span>` : '<span class="an-cero">0</span>';
    const link = (ir, txt) => ir ? `<button type="button" class="lst-link" data-ir>${esc(txt)}</button>` : esc(txt);
    const proximo = v => v.baja ? lstPunto('gris', v.baja) : v.falta == null ? '—' : v.falta < -2 ? `<span class="lst-mal">Hace ${-v.falta} días que tocaba</span>`
      : v.falta <= 0 ? '<span class="lst-falta">Toca ya</span>' : `En ${v.falta} día${v.falta === 1 ? '' : 's'}`;
    // 5.º: lo que se ve al pulsar el número
    const nombre = x => _pestana === 'tarjetas' ? tarjNom(x.k) : x.k;
    const llenos = x => verReps(nombre(x), 'Repostajes', x.l.filter(e => !e.sinRep));
    const comunes = [
      ['Repostajes', x => x.n, x => ent(x.n), 'lst-num', llenos],
      ['Gasto', x => x.gasto, x => eur(x.gasto), 'lst-num', llenos],
      ['Ticket medio', x => x.ticket, x => eur(x.ticket, 2), 'lst-num', llenos]
    ];
    const avisosDe = x => verAvisos(nombre(x), _res.avisos.filter(a => x.l.includes(a.e)));
    if (_pestana === 'vehiculos') return [
      ['Vehículo', x => x.k, x => link(irAVehiculo(x.k), x.k)], ['Nave', x => x.nave, x => esc(x.nave)],
      ...comunes,
      ['Cada cuántos días', x => x.dias, x => x.dias == null ? '—' : dec1(x.dias), 'lst-num', llenos],
      ['Km entre repostajes', x => x.kmEntre, x => ent(x.kmEntre), 'lst-num', llenos],
      ['Km al día', x => x.kmDia, x => ent(x.kmDia), 'lst-num', llenos],
      ['Coste por 100 km', x => x.cien, x => eur(x.cien, 2), 'lst-num', llenos],
      ['Llega con', x => x.dep, x => x.dep == null ? '—' : Math.round(x.dep) + ' %', 'lst-num', llenos],
      ['Último', x => x.ultimoLleno || '', x => lstFecha(x.ultimoLleno)],
      ['Próximo (previsto)', x => x.baja ? 1e6 : x.falta ?? 999, proximo],
      ['Avisos', x => x.avisos, x => avisosCelda(x.avisos), 'lst-num', avisosDe]
    ];
    if (_pestana === 'choferes') return [
      ['Chofer', x => x.k, x => link(irAConductor(x.k), x.k)],
      ...comunes,
      ['Vehículos', x => new Set(x.l.map(e => e.matricula)).size, x => new Set(x.l.map(e => e.matricula)).size, 'lst-num', x => verReps(nombre(x), 'Repostajes', x.l)],
      ['Tarjeta fuera (media)', x => x.fuera, x => mins(x.fuera), 'lst-num', x => verReps(nombre(x), 'Repostajes', x.l)],
      ['Llega con', x => x.dep, x => x.dep == null ? '—' : Math.round(x.dep) + ' %', 'lst-num', llenos],
      ['Sin repostar', x => x.sinRep, x => ent(x.sinRep), 'lst-num', x => verReps(nombre(x), 'Sin repostar', x.l.filter(e => e.sinRep))],
      ['Último', x => x.ultimo || '', x => lstFecha(x.ultimo)],
      ['Avisos', x => x.avisos, x => avisosCelda(x.avisos), 'lst-num', avisosDe]
    ];
    if (_pestana === 'tarjetas') return [
      ['Tarjeta', x => +x.k || x.k, x => link(irATarjeta(x.k), tarjNom(x.k))],
      ...comunes,
      ['Vehículos', x => new Set(x.l.map(e => e.matricula)).size, x => new Set(x.l.map(e => e.matricula)).size, 'lst-num', x => verReps(nombre(x), 'Repostajes', x.l)],
      ['Tarjeta fuera (media)', x => x.fuera, x => mins(x.fuera), 'lst-num', x => verReps(nombre(x), 'Repostajes', x.l)],
      ['Último uso', x => x.ultimo || '', x => lstFecha(x.ultimo)]
    ];
    return [
      ['Fecha', a => a.e.fecha + (a.e.hora_entrega || ''), a => lstFecha(a.e.fecha)],
      ['Vehículo', a => a.e.matricula, a => link(irAVehiculo(a.e.matricula), a.e.matricula)],
      ['Chofer', a => a.e.usuario_chofer || '', a => esc(a.e.usuario_chofer || '—'), 'lst-nom'],
      ['Aviso', a => a.tipo, a => lstPunto(a.grave ? 'mal' : 'aviso', a.tipo)],
      ['Detalle', a => a.txt, a => esc(a.txt), 'lst-texto'],
      ['', () => 1, () => 'Ver el repostaje', 'lst-num', a => verReps(a.e.matricula, a.tipo, [a.e])]
    ];
  }
  const PESTANAS = [['vehiculos', 'Por vehículo'], ['choferes', 'Por chofer'], ['tarjetas', 'Por tarjeta'], ['avisos', 'Avisos']];
  const filasPestana = () => _pestana === 'avisos' ? _res.avisos : _res[_pestana];
  const ordenInicial = { vehiculos: [2, -1], choferes: [1, -1], tarjetas: [0, 1], avisos: [0, -1] };

  function filasOrdenadas(cols) {
    const [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
    const val = cols[c][1];
    return [...filasPestana()].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true })) * dir;
    });
  }

  /** Lo que se escribe en «Buscar en la lista»: todas las palabras, en cualquier columna. */
  function filtrarTexto(cols, filas) {
    const q = ($('an-q') || {}).value || '';
    if (!q.trim()) return filas;
    const d = document.createElement('div');
    return filas.filter(f => lstContiene(q, cols.map(c => { d.innerHTML = String(c[2](f)); return d.textContent; })));
  }

  function pintarTabla() {
    const cols = columnas(), todas = filasOrdenadas(cols), filas = filtrarTexto(cols, todas), [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
    $('an-total').innerHTML = filas.length === todas.length ? `Total <b>${todas.length}</b>` : `<b>${filas.length}</b> de ${todas.length}`;
    $('an-tabla').innerHTML = `<div class="lst-tabla"><table><thead><tr>${cols.map(([t, , , cls], i) =>
      `<th class="${cls || ''}" aria-sort="${i === c ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-ord="${i}">${t}${i === c ? (dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${filas.length ? filas.map((f, i) => `<tr data-i="${i}">${cols.map(([, v, h, cls, det], c) => `<td class="${cls || ''}">${det && (typeof v(f) !== 'number' || v(f) > 0) ? `<button type="button" class="an-num" data-det="${c}">${h(f)}</button>` : h(f)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cols.length}" class="lst-vacio">${todas.length ? 'Nada de la lista coincide con lo que has escrito.' : _pestana === 'avisos' ? 'Nada que no cuadre en este periodo.' : 'Nada en este periodo.'}</td></tr>`}</tbody></table></div>`;
    $('an-tabla')._filas = filas;
  }

  function csv() {
    const todas = columnas(), filas = filtrarTexto(todas, filasOrdenadas(todas)), cols = todas.filter(c => c[0]);
    const txt = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent.trim(); };
    const linea = a => a.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';');
    const contenido = '\ufeff' + [linea(cols.map(c => c[0])), ...filas.map(f => linea(cols.map(c => txt(String(c[2](f))))))].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
    a.download = `Analisis repostajes ${_pestana} ${_res.desde} a ${_res.hasta}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ── Eventos ───────────────────────────────────────────────────────────────
  function enganchar() {
    const p = $('tab-panel-anrepostajes');
    if (!p) return;
    $('an-buscar').onclick = buscar;
    $('an-limpiar').onclick = () => { filtrosInicio(); rellenarFiltros(); _res = null; $('an-cuerpo').innerHTML = blanco(); };
    $('an-periodo').onchange = e => ponerPeriodo(e.target.value);
    ['an-desde', 'an-hasta'].forEach(id => $(id).addEventListener('input', () => { $('an-periodo').value = 'otro'; }));
    $('an-nave').onchange = () => { $('an-vehiculo').value = ''; rellenarFiltros(); };
    $('an-cuerpo').addEventListener('input', e => { if (e.target.id === 'an-q') pintarTabla(); });
    p.querySelector('.lst-filtros').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); buscar(); } });
    $('an-cuerpo').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !_res) return;
      if (b.dataset.pest) { _pestana = b.dataset.pest; pintar(); $('an-cuerpo').querySelector(`[data-pest="${_pestana}"]`).focus(); return; }
      if ('csv' in b.dataset) { csv(); return; }
      if (b.dataset.ord) {
        const i = +b.dataset.ord, [c, dir] = _orden[_pestana] || ordenInicial[_pestana];
        _orden[_pestana] = [i, i === c ? -dir : (typeof columnas()[i][1](filasPestana()[0] || {}) === 'number' ? -1 : 1)];
        pintarTabla();
        $('an-tabla').querySelector(`[data-ord="${i}"]`).focus();
        return;
      }
      if (b.dataset.det) { const f = $('an-tabla')._filas[+b.closest('tr').dataset.i]; columnas()[+b.dataset.det][4](f); return; }
      if (b.dataset.kpi) {
        const k = b.dataset.kpi;
        if (k === 'avisos') { _pestana = 'avisos'; pintar(); return; }
        verReps('Todo el periodo', k === 'sinrep' ? 'Sin repostar' : 'Repostajes', _res.reps.filter(e => k === 'sinrep' ? e.sinRep : !e.sinRep));
        return;
      }
      if (b.dataset.mes) { const m = b.dataset.mes; verReps(b.querySelector('span').textContent, 'Repostajes del mes', _res.reps.filter(e => !e.sinRep && e.fecha.startsWith(m))); return; }
      if (b.dataset.dia) { const d = +b.dataset.dia; verReps(DIAS[d], 'Repostajes de los ' + DIAS[d].toLowerCase().replace(/([^s])$/, '$1s'), _res.reps.filter(e => !e.sinRep && (dia(e.fecha).getDay() + 6) % 7 === d)); return; }
      if ('ir' in b.dataset) {
        const f = $('an-tabla')._filas[+b.closest('tr').dataset.i], k = _pestana === 'avisos' ? f.e.matricula : f.k;
        const ir = _pestana === 'choferes' ? irAConductor(k) : _pestana === 'tarjetas' ? irATarjeta(k) : irAVehiculo(k);
        if (ir) ir();
      }
    });
  }
  const tarjNom = k => esEfectivo(k) ? 'Efectivo' : 'Tarjeta ' + k;
  const blanco = () => '<div class="an-aviso">Elige el periodo y pulsa «Buscar».</div>';

  // ── Ventana «Detalle» (abrirDetalle, js/listas.js) ─────────────────────────
  const periodo = () => `${lstFecha(_res.desde)} a ${lstFecha(_res.hasta)}`;
  const enlaceVeh = m => irAVehiculo(m) ? `<button type="button" class="lst-link" data-veh="${esc(m)}">${esc(m)}</button>` : esc(m);
  function detalleClics(ov) {
    ov.addEventListener('click', e => { const b = e.target.closest('[data-veh]'); if (b) { const ir = irAVehiculo(b.dataset.veh); if (ir) ir(); } });
  }
  function verReps(quien, que, l) {
    const orden = [...l].sort((a, b) => (b.fecha + (b.hora_entrega || '')).localeCompare(a.fecha + (a.hora_entrega || '')));
    detalleClics(abrirDetalle(`${que} · ${periodo()}`, quien, [
      ['Fecha', e => lstFecha(e.fecha)],
      ['Entrega – devolución', e => [lstHora(e.hora_entrega), lstHora(e.hora_devolucion)].filter(Boolean).join(' – ') || '—'],
      ['Vehículo', e => enlaceVeh(e.matricula)],
      ['Chofer', e => esc(e.usuario_chofer || '—'), 'lst-nom'],
      ['Tarjeta', e => esc(e.num_tarjeta || '—')],
      ['Km', e => ent(e.km), 'lst-num'],
      ['Desde el anterior', e => e.kmDesde != null ? `${ent(e.kmDesde)} km · ${e.dias === 0 ? 'mismo día' : e.dias + ' día' + (e.dias === 1 ? '' : 's')}` : e.kmAtras ? '<span class="lst-mal">Km hacia atrás</span>' : '—', 'lst-num'],
      ['Importe', e => e.sinRep ? '—' : e.impMal ? `<span class="lst-mal">${eur(e.imp, 2)}</span>` : eur(e.imp, 2), 'lst-num'],
      ['Nº ticket', e => e.sinRep ? '—' : e.ticket_ref ? esc(e.ticket_ref) : '<span class="lst-falta">Sin ticket</span>'],
      ['Recibió', e => esc(e.resp_recibe || '—'), 'lst-nom'],
      ['Llegó con', e => e.dep == null ? '—' : e.dep + ' %', 'lst-num'],
      ['Tarjeta fuera', e => mins(e.fuera), 'lst-num'],
      ['Notas', e => e.sinRep ? lstPunto('aviso', 'Sin repostar' + (e.motivo_sin_repostar ? ': ' + e.motivo_sin_repostar : '')) : (e.avisosL || []).map(a => lstPunto(a.grave ? 'mal' : 'aviso', a.tipo)).join(' '), 'lst-texto']
    ], orden));
  }
  function verAvisos(quien, l) {
    detalleClics(abrirDetalle(`Avisos · ${periodo()}`, quien, [
      ['Fecha', a => lstFecha(a.e.fecha)], ['Vehículo', a => enlaceVeh(a.e.matricula)], ['Chofer', a => esc(a.e.usuario_chofer || '—'), 'lst-nom'],
      ['Aviso', a => lstPunto(a.grave ? 'mal' : 'aviso', a.tipo)], ['Detalle', a => esc(a.txt), 'lst-texto']
    ], l));
  }

  /** Al entrar en la sección (js/admin-login-presencia.js, cambiarTab). */
  window.analisisRepostajesAbrir = function () {
    if (!$('an-desde').value) filtrosInicio();
    rellenarFiltros();
    if (_res) pintar(); else $('an-cuerpo').innerHTML = blanco();
  };
  /** Al cambiar de nave arriba (js/nave.js) se repite lo buscado; al salir, se olvida. */
  window.analisisRepostajesNave = function () { if (!$('an-desde')) return; rellenarFiltros(); if (_res) buscar(); };
  window.analisisRepostajesOlvidar = function () { _res = null; if ($('an-cuerpo')) { $('an-desde').value = ''; $('an-cuerpo').innerHTML = ''; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enganchar); else enganchar();
})();
