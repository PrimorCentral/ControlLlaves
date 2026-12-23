// ════════════════════════════════════════════════════════════════════════════
// FLOTA PRIMOR · js/certificado.js — CERTIFICADO DE CONDUCTOR (para multas)
//
// Se saca en Registros › Historial del cuadrante, en el menú de la fila (permiso
// «certificado_conductor»). Enseña a todos los que llevaron ese vehículo ese día, también al
// que se reasignó (su fila se guarda en `registros` con reasignado = true); con la hora de la
// multa marca al que lo tenía. Los responsables salen solo con su Nº de usuario.
//
// `registros` no guarda el día de la devolución: si la hora es anterior a la de entrega, las
// llaves se recibieron otro día, y así lo dice el papel.
// ════════════════════════════════════════════════════════════════════════════
const _certMin = h => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || '')); return m ? m[1] * 60 + +m[2] : null; };
const _certDia = iso => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '');
const _certOtroDia = u => { const a = _certMin(u.hora_entrega), b = _certMin(u.hora_devolucion); return a !== null && b !== null && b < a; };
/** ¿Tenía el vehículo a esa hora del día de la entrega? */
function _certCubre(u, hora) {
  const h = _certMin(hora), a = _certMin(u.hora_entrega), b = _certOtroDia(u) ? null : _certMin(u.hora_devolucion);
  return h !== null && a !== null && h >= a && (b === null || h <= b);
}
const _certConductor = u => choferDatos(u.operario) || {};   // también los puntuales (js/chofer-puntual.js)
let _certAbriendo = false;

/** f: la fila del historial. infr: si se saca desde una infracción ya registrada (js/infracciones.js), sus datos van puestos. */
async function abrirCertificado(f, infr) {
  if (!usuarioActual || _certAbriendo || document.getElementById('modal-certificado')) return;
  const v = _getVehiculo(f.matricula) || {}, fecha = String(f.fecha).slice(0, 10);
  let usos, numeros;
  _certAbriendo = true;
  try {
    const pedir = async q => { const j = await (await fetch(`${API_URL}?${q}`, { redirect: 'follow' })).json(); if (!j.ok) throw new Error(j.error); return j; };
    const [h, r] = await Promise.all([
      pedir(`accion=historial&desde=${fecha}&hasta=${fecha}&turno=&matricula=${encodeURIComponent(f.matricula)}`), pedir('accion=cargarResponsables'), cargarPuntuales()]);
    usos = h.filas.filter(u => String(u.operario || '').trim() && u.hora_entrega).sort((a, b) => _certMin(a.hora_entrega) - _certMin(b.hora_entrega));
    numeros = new Map(r.responsables.map(x => [_lstNorm(x.nombre).trim(), x.numUsuario]));
  } catch (e) {
    if (!consultaRecienCancelada()) mostrarToast('No se pudo abrir el certificado: ' + (e.message || 'error de conexión'), 'error');
    return;
  } finally { _certAbriendo = false; }
  if (!usuarioActual) return;
  if (!usos.length) { mostrarToast('Ese día no consta ningún chofer con ese vehículo', 'info'); return; }

  const clave = u => [u.operario, u.turno, u.hora_entrega, u.hora_devolucion].join('|');
  // Desde una infracción: él a esa hora; si no, él; si no, quien lo tuviera a esa hora
  const esEl = u => _lstNorm(u.operario).trim() === _lstNorm(f.operario).trim();
  const buscar = infr ? [u => esEl(u) && _certCubre(u, infr.hora), esEl, u => _certCubre(u, infr.hora)] : [u => clave(u) === clave(f)];
  const marcado = Math.max(0, usos.indexOf(buscar.map(p => usos.find(p)).find(Boolean)));
  const claves = Object.keys(EMPRESAS), empSel = _trasEmpresa(v, null);
  const hasta = u => !lstHora(u.hora_devolucion) ? 'sin devolver' : lstHora(u.hora_devolucion) + (_certOtroDia(u) ? ' (otro día)' : '');
  const dia = _certDia(fecha);
  const ov = document.createElement('div');
  ov.id = 'modal-certificado';
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <form class="tras-box" role="dialog" aria-modal="true" aria-labelledby="cert-tit" novalidate>
      <div class="tras-cab"><div class="tras-ico" aria-hidden="true">📄</div>
        <div class="tras-cab-txt"><strong id="cert-tit">CERTIFICADO DE CONDUCTOR</strong><span>${esc([f.matricula, v.tipo || f.tipo, dia.charAt(0).toUpperCase() + dia.slice(1)].filter(Boolean).join(' · '))}</span></div>
        <button type="button" class="tras-x" data-cerrar aria-label="Cerrar">✕</button></div>
      <div class="tras-cuerpo">
        <div><span class="tras-lbl">Datos de la multa (opcional)</span>
          <div class="cert-multa">
            <label>Hora<input type="time" name="hora"></label>
            <label>Nº de expediente<input type="text" name="exp" maxlength="40" autocomplete="off"></label>
            <label>Lugar<input type="text" name="lugar" maxlength="80" autocomplete="off"></label></div></div>
        <div><span class="tras-lbl">Quién llevó el vehículo ese día</span>
          <div class="cert-usos">${usos.map((u, i) => `<label class="cert-uso"><input type="radio" name="uso" value="${i}"${i === marcado ? ' checked' : ''}>
            <span><b>${esc(u.operario)}</b><small>${esc(lstTurno(u.turno))}${u.reasignado ? ' · después pasó a otro chofer' : ''}</small><em>${lstHora(u.hora_entrega)} – ${hasta(u)}</em></span></label>`).join('')}</div>
          <div class="cert-aviso" role="status" hidden></div></div>
        <div><span class="tras-lbl">Empresa que lo firma</span><div class="tras-ops">${claves.map(k => `<label class="tras-op"><input type="radio" name="empresa" value="${esc(k)}"${k === empSel ? ' checked' : ''}><span>${esc(EMPRESAS[k].label)}</span></label>`).join('')}</div></div>
        <div class="tras-error" role="alert" hidden></div>
      </div>
      <div class="tras-pie"><button type="button" class="tras-btn" data-cerrar>Cancelar</button><button type="submit" class="tras-btn ok">🖨️ Imprimir certificado</button></div>
    </form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form'), aviso = ov.querySelector('.cert-aviso'), err = ov.querySelector('.tras-error');
  const cerrar = () => { ov.remove(); document.removeEventListener('keydown', teclas, true); };
  const teclas = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); } };
  document.addEventListener('keydown', teclas, true);
  ov.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = cerrar; });
  forzarMayusculas(form.elements.exp);
  forzarMayusculas(form.elements.lugar);
  const elegido = () => usos[+form.querySelector('[name=uso]:checked').value];

  if (infr) {
    form.elements.hora.value = lstHora(infr.hora);
    form.elements.exp.value = infr.expediente || '';
    form.elements.lugar.value = infr.lugar || '';
  }

  const mirar = e => {
    err.hidden = true;
    const hora = form.elements.hora.value, cubren = usos.filter(u => _certCubre(u, hora));
    if (e && e.target.name === 'hora' && cubren.length && !cubren.includes(elegido())) form.querySelector(`[name=uso][value="${usos.indexOf(cubren[0])}"]`).checked = true;
    const u = elegido(), txt = [];
    let mal = false;
    if (hora && !cubren.includes(u)) { mal = true; txt.push(`A las ${hora} no consta que ${u.operario} tuviera el vehículo. Revisa la hora o el chofer.`); }
    else if (hora && cubren.length > 1) { mal = true; txt.push(`A las ${hora} coinciden varios choferes: ${cubren.map(x => x.operario).join(' y ')}. Comprueba quién lo llevaba.`); }
    else if (hora) txt.push(`✓ A las ${hora} el vehículo lo tenía ${u.operario}.`);
    if (infr && !esEl(u)) { mal = true; txt.push(`La infracción está registrada a ${f.operario}, no a ${u.operario}.`); }
    if (_certOtroDia(u)) { mal = true; txt.push('Las llaves se recibieron otro día: el certificado lo dirá así.'); }
    else if (!lstHora(u.hora_devolucion)) { mal = true; txt.push('No consta la hora de devolución: el certificado lo dirá así.'); }
    if (!_certConductor(u).dni) { mal = true; txt.push('Este chofer no tiene el DNI en su ficha y saldrá en blanco.'); }
    aviso.hidden = !txt.length;
    aviso.className = 'cert-aviso ' + (mal ? 'mal' : 'ok');
    aviso.textContent = txt.join(' ');
  };
  form.addEventListener('input', mirar);
  mirar();

  form.onsubmit = e => {
    e.preventDefault();
    const empKey = (form.querySelector('[name=empresa]:checked') || {}).value;
    if (!empKey) { err.textContent = 'Elige la empresa que lo firma.'; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); return; }
    const u = elegido(), hora = form.elements.hora.value;
    const exp = form.elements.exp.value.trim().toUpperCase(), lugar = form.elements.lugar.value.trim().toUpperCase();
    registrarAccion('CUADRANTE', 'Certificado de conductor', [f.matricula, u.operario, `${lstFecha(fecha)} ${lstHora(u.hora_entrega)} – ${hasta(u)}`,
      'Empresa: ' + EMPRESAS[empKey].label, exp && 'Expediente: ' + exp, hora && 'Hora multa: ' + hora].filter(Boolean).join(' · '));
    cerrar();
    const viejo = document.getElementById('print-certificado-frame');
    if (viejo) viejo.remove();
    const frame = document.createElement('iframe');   // oculto, como la Orden de Trabajo
    frame.id = 'print-certificado-frame';
    frame.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:0;height:0;border:none;visibility:hidden;';
    frame.onload = () => {
      frame.contentWindow.focus(); frame.contentWindow.print();
      // Al cerrar la ventana de imprimir (js/infracciones.js)
      if (!infr) setTimeout(() => preguntarVincularInfraccion(_certConductor(u), { fecha, hora, matricula: f.matricula, expediente: exp, lugar }), 300);
    };
    frame.srcdoc = certificadoHtml({ f, v, fecha, u, empKey, hora, exp, lugar, numeros });
    document.body.appendChild(frame);
  };
}

function certificadoHtml({ f, v, fecha, u, empKey, hora, exp, lugar, numeros }) {
  const e = _otEsc, emp = EMPRESAS[empKey], sede = UBIC[u.grupo || _registroGrupoActual(f.matricula)] || {}, sello = SELLOS[empKey];
  const c = _certConductor(u), otroDia = _certOtroDia(u);
  const numero = nombre => { const n = numeros.get(_lstNorm(nombre).trim()); return n ? 'Nº ' + n : '—'; };
  const campo = (l, t) => `<div><div class="lbl">${l}</div><div class="val">${e(t || '—')}</div></div>`;
  const hoy = new Date(_registroHoyISO() + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const ini = lstHora(u.hora_entrega), fin = lstHora(u.hora_devolucion);
  const centro = [sede.dir, sede.cp, sede.pob].filter(Boolean).join(', ');
  const horas = !fin ? `desde las <b>${ini}</b> horas, sin que conste la hora de devolución`
    : otroDia ? `desde las <b>${ini}</b> horas, y consta devuelto a las <b>${fin}</b> horas de otro día` : `desde las <b>${ini}</b> hasta las <b>${fin}</b> horas`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Certificado de conductor · ${e(f.matricula)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600;700;800;900&display=swap" rel="stylesheet">
    <style>
      @page { size: A4 portrait; margin: 4mm; }
      * { box-sizing:border-box; margin:0; padding:0; -webkit-print-color-adjust:exact !important; print-color-adjust:exact !important; }
      body { font-family:'Barlow',sans-serif; color:#1a1a2e; padding:8mm 10mm; overflow-wrap:anywhere; }
      .hoja { display:flex; flex-direction:column; min-height:calc(297mm - 26mm); }
      .cab { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #1a1a2e; padding-bottom:12px; margin-bottom:22px; }
      h1 { font-size:22px; font-weight:900; letter-spacing:1.5px; }
      .lbl { font-size:9.5px; font-weight:800; color:#666; letter-spacing:1px; text-transform:uppercase; margin-bottom:4px; }
      .fecha { text-align:right; font-size:14px; font-weight:700; white-space:nowrap; }
      p { font-size:15px; line-height:1.65; margin-bottom:16px; }
      .certifica { font-size:16px; font-weight:900; letter-spacing:3px; margin-bottom:10px; }
      .datos { background:#f5f5fa; border-radius:9px; padding:14px 16px; margin-bottom:14px; }
      .datos h2 { font-size:10.5px; font-weight:800; letter-spacing:2px; margin-bottom:12px; border-bottom:2px solid #1a1a2e; padding-bottom:6px; text-transform:uppercase; }
      .datos.multa { background:#fff; border:2px solid #e84545; } .multa h2 { border-color:#e84545; }
      .grid { display:grid; grid-template-columns:1fr 1fr; gap:13px 18px; } .grid.tres { grid-template-columns:1fr 1fr 1fr; }
      .val { font-size:14px; font-weight:700; border-bottom:1.5px solid #ccc; padding-bottom:5px; }
      .fin { margin-top:10px; }
      .firmas { display:grid; grid-template-columns:1fr 1fr; gap:40px; margin-top:auto; }
      .firma { border-top:2px solid #ccc; padding-top:8px; min-height:140px; text-align:center; font-size:10.5px; font-weight:700; color:#666; letter-spacing:1px; text-transform:uppercase; }
      .firma img { display:block; height:109px; max-width:100%; margin:0 auto 6px; object-fit:contain; }
    </style></head><body><div class="hoja">
      <div class="cab"><h1>CERTIFICADO DE CONDUCTOR</h1><div class="fecha"><div class="lbl">Fecha de emisión</div>${lstFecha(_registroHoyISO())}</div></div>
      <p><b>${e(emp.razon)}</b>, con N.I.F. ${e(emp.nif)}${centro ? ` y centro de trabajo en ${e(centro)}` : ''},</p>
      <div class="certifica">CERTIFICA</div>
      <p>Que, según consta en su registro de entrega y devolución de vehículos, el vehículo con matrícula <b>${e(f.matricula)}</b> estuvo asignado a <b>${e(u.operario)}</b>, con DNI/NIE <b>${e(c.dni || '—')}</b>, el <b>${_certDia(fecha)}</b>, ${horas}.</p>
      <div class="datos"><h2>Vehículo y conductor</h2><div class="grid">
        ${campo('Matrícula', f.matricula)}${campo('Tipo de vehículo', v.tipo || f.tipo)}${campo('Conductor', u.operario)}${campo('DNI / NIE', c.dni)}</div></div>
      <div class="datos"><h2>Registro de uso</h2><div class="grid">
        ${campo('Entrega del vehículo', `${lstFecha(fecha)} · ${ini}`)}${campo(u.reasignado ? 'Fin de uso (pasó a otro conductor)' : 'Devolución del vehículo', !fin ? 'No consta' : otroDia ? `Otro día · ${fin}` : `${lstFecha(fecha)} · ${fin}`)}
        ${campo('Entregado por (Nº responsable)', numero(u.resp_entrega))}${campo('Recibido por (Nº responsable)', numero(u.resp_recibe))}</div></div>
      ${hora || exp || lugar ? `<div class="datos multa"><h2>Infracción a la que se refiere</h2><div class="grid tres">
        ${campo('Nº de expediente', exp)}${campo('Fecha y hora', lstFecha(fecha) + (hora ? ' · ' + hora : ''))}${campo('Lugar', lugar)}</div></div>` : ''}
      <p class="fin">Y para que conste ante el organismo que corresponda, se expide este certificado${sede.pob ? ' en ' + e(sede.pob) : ''}, a ${hoy}.</p>
      <div class="firmas"><div class="firma">Firma del responsable</div><div class="firma">${sello ? `<img src="${sello}" alt="">` : ''}Sello de la empresa</div></div>
    </div></body></html>`;
}
