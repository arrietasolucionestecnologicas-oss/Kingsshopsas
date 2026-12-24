/* ARCHIVO: js/ui/finance.js - Motor Financiero KING'S SHOP */
var _procesandoAbono = false;
function renderFin() { 
    var s = document.getElementById('ab-cli'); 
    s.innerHTML = '<option value="">Seleccione...</option>'; 
    
    (window.D.deudores || []).filter(d => d.estado !== 'Castigado').forEach(d => { 
        s.innerHTML += `<option value="${d.idVenta}">${d.cliente} - ${d.producto} (Debe: ${window.COP.format(d.saldo)})</option>`; 
    });
  
    var elFecha = document.getElementById('ab-fecha');
    if(elFecha) elFecha.value = new Date().toISOString().split('T')[0];

    var elSearch = document.getElementById('hist-search');
    var q = elSearch ? elSearch.value.toLowerCase() : "";
    var h = document.getElementById('hist-list'); 
    if(!h) return;
    
    h.innerHTML = ''; 
    var dataHist = window.D.historial || []; 
    
    dataHist.forEach((x, originalIndex) => {
        x._originalIndex = originalIndex;
    });

    if(q) {
        dataHist = dataHist.filter(x => (x.desc && x.desc.toLowerCase().includes(q)) || (x.monto && x.monto.toString().includes(q)));
    }

    if(dataHist.length === 0) { 
        h.innerHTML = '<div class="text-center text-muted p-3">Sin movimientos registrados.</div>'; 
    } else { 
        dataHist.forEach((x) => { 
            var i = (x.tipo.includes('ingreso') || x.tipo.includes('abono')); 
            var btnEdit = `<button class="btn btn-sm btn-light border-0 text-muted ms-2" onclick='window.abrirEditMov(${x._originalIndex})'><i class="fas fa-pencil-alt"></i></button>`;
            var saldoMoment = (x.saldo !== undefined) ? `<small class="text-muted d-block" style="font-size:0.7rem;">Saldo: ${window.COP.format(x.saldo)}</small>` : '';
            
            h.innerHTML += `
            <div class="mov-item d-flex align-items-center mb-2 p-2 border-bottom">
                <div class="mov-icon me-3 ${i ? 'text-success' : 'text-danger'}">
                    <i class="fas fa-${i ? 'arrow-down' : 'arrow-up'}"></i>
                </div>
                <div class="flex-grow-1 lh-1">
                    <div class="fw-bold small">${x.desc}</div>
                    <small class="text-muted" style="font-size:0.75rem">${x.fecha}</small>
                </div>
                <div class="text-end">
                    <div class="fw-bold ${i ? 'text-success' : 'text-danger'}">${i ? '+' : '-'} ${window.COP.format(x.monto)}</div>
                    ${saldoMoment}
                </div>
                ${btnEdit}
            </div>`; 
        }); 
    }
}

function abrirEditMov(index) {
    if (!window.D.historial[index]) return;
    window.movEditObj = window.D.historial[index]; 
    
    document.getElementById('ed-mov-desc').value = window.movEditObj.desc;
    document.getElementById('ed-mov-monto').value = window.movEditObj.monto;
    
    var elJust = document.getElementById('ed-mov-justificacion');
    if(elJust) elJust.value = ""; 
    
    var fechaRaw = window.movEditObj.fecha;
    var fechaIso = "";
    if(fechaRaw.includes('/')) { 
        var parts = fechaRaw.split('/'); 
        if(parts.length === 3) fechaIso = `${parts[2]}-${parts[1]}-${parts[0]}`; 
    } else { 
        fechaIso = fechaRaw.split(' ')[0]; 
    }
    
    document.getElementById('ed-mov-fecha').value = fechaIso;
    
    if(window.myModalEditMov) window.myModalEditMov.show();
}

function guardarEdicionMovimiento() {
    const unlock = window.lockBtn();

    if(!window.movEditObj) { unlock(); return; }
    
    var nuevaFecha = document.getElementById('ed-mov-fecha').value;
    var nuevoMonto = document.getElementById('ed-mov-monto').value;
    var elJust = document.getElementById('ed-mov-justificacion');
    var justificacion = elJust ? elJust.value.trim() : "Corrección";
    
    if(!nuevaFecha || !nuevoMonto) { unlock(); return alert("Fecha y monto requeridos"); }
    if(elJust && justificacion.length < 5) { unlock(); return alert("⚠️ Debe escribir una justificación válida para alterar la caja."); }
    
    var originalClone = Object.assign({}, window.movEditObj);
    var payload = { original: originalClone, fecha: nuevaFecha, monto: nuevoMonto, justificacion: justificacion };
    
    // 🟢 FIX: Actualización Optimista
    window.movEditObj.fecha = nuevaFecha;
    window.movEditObj.monto = nuevoMonto;
    
    if(window.myModalEditMov) window.myModalEditMov.hide();
    
    renderFin();
    if(window.showToast) window.showToast("Movimiento actualizado (Guardando...)", "success");
    
    window.callAPI('editarMovimiento', payload).then(r => {
        unlock();
        if(!r.exito) {
            // 🟢 FIX: Rollback en caso de error
            window.movEditObj.fecha = originalClone.fecha;
            window.movEditObj.monto = originalClone.monto;
            renderFin();
            alert("Error al editar: " + r.error);
        } else {
            // FIX: editarMovimiento() en el backend puede propagar el cambio al
            // saldo/deudaInicial/fecha de cobro de la venta vinculada (patrón
            // Nota Crédito) — la actualización optimista de arriba solo tocó
            // el propio movimiento de caja, no esos campos derivados en
            // window.D.deudores. Sin este refresco quedarían desactualizados
            // en Cobranza y en el notificador de WhatsApp.
            if (window.loadData) window.loadData(true);
        }
    }).catch(e => {
        unlock();
        window.movEditObj.fecha = originalClone.fecha;
        window.movEditObj.monto = originalClone.monto;
        renderFin();
        alert("Error de conexión al editar.");
    });
}

function doIngresoExtra() {
    const unlock = window.lockBtn();

    var desc = document.getElementById('inc-desc').value;
    var cat = document.getElementById('inc-cat').value;
    var monto = document.getElementById('inc-monto').value;
    
    if(!desc || !monto) { unlock(); return alert("Falta descripción o monto"); }
    
    var acreedor = "";
    var fechaLimite = "";
    
    if (cat === 'Prestamo') {
        acreedor = document.getElementById('inc-acreedor').value;
        fechaLimite = document.getElementById('inc-fecha-limite').value;
        if(!acreedor || !fechaLimite) { unlock(); return alert("Los datos del préstamo (Acreedor y Fecha) son obligatorios"); }
    }
    
    var ingresoNum = parseFloat(monto) || 0;

    // 🟢 FIX: Snapshot de Memoria para Rollback
    var snapSaldo = window.D.metricas ? window.D.metricas.saldo : 0;
    var snapHist = window.D.historial ? [...window.D.historial] : [];
    var snapPasivos = window.D.pasivos ? [...window.D.pasivos] : [];

    if(window.D.metricas) window.D.metricas.saldo += ingresoNum;
    
    window.D.historial.unshift({ 
        desc: "Ingreso Extra: " + desc, 
        tipo: "ingresos", 
        monto: ingresoNum, 
        fecha: new Date().toISOString().split('T')[0], 
        saldo: window.D.metricas ? window.D.metricas.saldo : 0 
    });
    
    // 🟢 FIX: Re-indexación dinámica
    window.D.historial.forEach((item, i) => item._originalIndex = i);
    
    if (cat === 'Prestamo') {
         window.D.pasivos.push({
             id: "PAS-" + Date.now(), 
             acreedor: acreedor, 
             monto: ingresoNum, 
             saldo: ingresoNum, 
             fechaLimite: fechaLimite
         });
         if(window.renderPasivos) window.renderPasivos();
    }
    
    document.getElementById('inc-desc').value = '';
    document.getElementById('inc-monto').value = '';
    
    var elAcreedor = document.getElementById('inc-acreedor');
    var elFechaLim = document.getElementById('inc-fecha-limite');
    var elBox = document.getElementById('box-prestamo');
    
    if(elAcreedor) elAcreedor.value = '';
    if(elFechaLim) elFechaLim.value = '';
    if(elBox) elBox.style.display = 'none';
    document.getElementById('inc-cat').value = 'Venta Externa';
    
    renderFin();
    
    var bCaja = document.getElementById('bal-caja');
    if(bCaja && window.D.metricas) bCaja.innerText = window.COP.format(window.D.metricas.saldo||0);
    if(window.showToast) window.showToast("Ingreso registrado", "success");
    
    window.callAPI('registrarIngresoExtra', { desc: desc, cat: cat, monto: monto, acreedor: acreedor, fechaLimite: fechaLimite })
        .then(r => {
            if(!r.exito) {
                // Rollback
                if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
                window.D.historial = snapHist;
                window.D.pasivos = snapPasivos;
                renderFin();
                if(window.renderPasivos) window.renderPasivos();
                var bC = document.getElementById('bal-caja');
                if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
                alert("Error al registrar ingreso: " + r.error);
            } else if (cat === 'Prestamo') {
                // FIX: el pasivo optimista se agregó con un ID generado en el
                // cliente ("PAS-" + Date.now()); el backend genera su PROPIO ID
                // al guardar en la hoja PASIVOS. Si no coinciden, un abono
                // posterior a ese pasivo (abonarPasivo) buscaría un ID que no
                // existe en el servidor hasta refrescar. Solo hace falta
                // recargar cuando se creó un pasivo — un ingreso normal no
                // tiene este riesgo.
                if (window.loadData) window.loadData(true);
            }
            unlock();
        }).catch(e => {
            // Rollback
            if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
            window.D.historial = snapHist;
            window.D.pasivos = snapPasivos;
            renderFin();
            if(window.renderPasivos) window.renderPasivos();
            var bC = document.getElementById('bal-caja');
            if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
            alert("Error de red al registrar ingreso.");
            unlock();
        });
}

function doGasto() {
    const unlock = window.lockBtn();

    var desc = document.getElementById('g-desc').value;
    var monto = document.getElementById('g-monto').value;
    var vinculoRaw = document.getElementById('g-vinculo').value; 
    
    if(!desc || !monto) { unlock(); return alert("Falta descripción o monto"); }

    var vinculoClean = "";
    var match = vinculoRaw.match(/\[(.*?)\]$/); 
    if (match && match[1]) {
        vinculoClean = match[1];
    } else {
        vinculoClean = vinculoRaw; 
    }

    var d = { 
        desc: desc, 
        cat: document.getElementById('g-cat').value, 
        monto: monto, 
        vinculo: vinculoClean 
    };

    var gastoNum = parseFloat(monto) || 0;

    // 🟢 FIX: Snapshot de Memoria para Rollback
    var snapSaldo = window.D.metricas ? window.D.metricas.saldo : 0;
    var snapHist = window.D.historial ? [...window.D.historial] : [];

    if(window.D.metricas) window.D.metricas.saldo -= gastoNum;
    
    window.D.historial.unshift({ 
        desc: "Gasto: " + desc, 
        tipo: "egreso", 
        monto: gastoNum, 
        fecha: new Date().toISOString().split('T')[0], 
        saldo: window.D.metricas ? window.D.metricas.saldo : 0 
    });
    
    // 🟢 FIX: Re-indexación dinámica
    window.D.historial.forEach((item, i) => item._originalIndex = i);

    document.getElementById('g-desc').value = '';
    document.getElementById('g-monto').value = '';
    document.getElementById('g-vinculo').value = '';
    
    renderFin();
    
    var bCaja = document.getElementById('bal-caja');
    if(bCaja && window.D.metricas) bCaja.innerText = window.COP.format(window.D.metricas.saldo||0);
    if(window.showToast) window.showToast("Gasto registrado", "success");

    window.callAPI('registrarGasto', d).then(r => {
        if(!r.exito) {
            // Rollback
            if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
            window.D.historial = snapHist;
            renderFin();
            var bC = document.getElementById('bal-caja');
            if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
            alert("Error al registrar gasto: " + r.error);
        } else if (vinculoClean) {
            // FIX: si el gasto se vincula a una venta ("VEN-..."), el backend
            // recalcula el costo/ganancia de esa venta — datos que viven en
            // window.D.deudores/ultimasVentas y que la actualización optimista
            // de arriba no toca. Solo refrescamos cuando hay vínculo, para no
            // pagar el costo de red en el caso normal (gasto sin vincular).
            if (window.loadData) window.loadData(true);
        }
        unlock();
    }).catch(e => {
        // Rollback
        if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
        window.D.historial = snapHist;
        renderFin();
        var bC = document.getElementById('bal-caja');
        if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
        alert("Error de red al registrar gasto.");
        unlock();
    });
}

function updateGastosSelect() {
    var dl = document.getElementById('g-vinculo-list');
    if(dl) {
        dl.innerHTML = ''; 
        if (window.D.ultimasVentas && window.D.ultimasVentas.length > 0) {
            window.D.ultimasVentas.forEach(v => { 
                var o = document.createElement('option'); 
                o.value = `${v.desc} [${v.id}]`; 
                dl.appendChild(o); 
            });
        }
        if (window.D.inv && window.D.inv.length > 0) {
            var invSorted = [...window.D.inv].sort((a,b) => a.nombre.localeCompare(b.nombre));
            invSorted.forEach(p => {
                var o = document.createElement('option');
                o.value = `Stock: ${p.nombre} [${p.id}]`;
                dl.appendChild(o);
            });
        }
    }
}

function verificarBanco() {
    var real = parseFloat(document.getElementById('audit-banco').value) || 0;
    var sys = (window.D.metricas && window.D.metricas.saldo) ? window.D.metricas.saldo : 0;
    var diff = sys - real;
    var el = document.getElementById('audit-res');
    
    if(Math.abs(diff) < 1) { 
        el.innerHTML = '<span class="badge bg-success">✅ Perfecto</span>'; 
    } else { 
        el.innerHTML = `<span class="badge bg-danger">❌ Desfase: ${window.COP.format(diff)}</span>`; 
    }
}

function renderCartera() {
    var c   = document.getElementById('cartera-list');
    var bal = document.getElementById('bal-cartera');
    if(!c) return;

    c.innerHTML = '';
    var esc = function (s) { return window.escHtml ? window.escHtml(s) : String(s == null ? '' : s); };
    // texto seguro dentro de onclick="...'texto'..." : primero se protege para JS y luego para HTML
    var jsq = function (s) { return esc(String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")); };

    var castigados = (window.D.deudores || []).filter(d => d.estado === 'Castigado');
    var res        = window.resumenCarteraKS();
    var activos    = res.activos;
    var totalDeuda = res.total;

    // Pestaña vigente (por defecto, "Vencidos" si hay; si no, "Todos")
    if (!window.cobranzaTab) window.cobranzaTab = res.vencidos.length ? 'vencidos' : 'todos';
    var tab = window.cobranzaTab;

    // ── Indicadores y pestañas ──
    var sumaCuota = function (arr) { return arr.reduce(function (a, d) { return a + window.cuotaACobrarKS(d); }, 0); };
    var kpisEl = document.getElementById('cobranza-kpis');
    if (kpisEl) {
        kpisEl.innerHTML =
            '<div class="kpi kpi-rojo"><span class="kpi-cuerpo"><span class="kpi-tit">Saldo vencido</span><span class="kpi-val">' + window.COP.format(res.saldoVencido) + '</span><span class="kpi-sub">' + res.vencidos.length + (res.vencidos.length === 1 ? ' venta' : ' ventas') + '</span></span></div>' +
            '<div class="kpi kpi-info"><span class="kpi-cuerpo"><span class="kpi-tit">Por cobrar hoy</span><span class="kpi-val">' + window.COP.format(sumaCuota(res.hoy)) + '</span><span class="kpi-sub">' + res.hoy.length + (res.hoy.length === 1 ? ' venta' : ' ventas') + '</span></span></div>' +
            '<div class="kpi kpi-indigo"><span class="kpi-cuerpo"><span class="kpi-tit">Próximos 7 días</span><span class="kpi-val">' + window.COP.format(sumaCuota(res.proximos)) + '</span><span class="kpi-sub">' + res.proximos.length + (res.proximos.length === 1 ? ' venta' : ' ventas') + '</span></span></div>' +
            '<div class="kpi kpi-verde"><span class="kpi-cuerpo"><span class="kpi-tit">Total por cobrar</span><span class="kpi-val">' + window.COP.format(totalDeuda) + '</span><span class="kpi-sub">' + activos.length + (activos.length === 1 ? ' venta con saldo' : ' ventas con saldo') + '</span></span></div>';
    }
    var tabsEl = document.getElementById('cobranza-tabs');
    if (tabsEl) {
        var defTabs = [['vencidos', 'Vencidos', res.vencidos.length], ['hoy', 'Hoy', res.hoy.length], ['proximos', 'Próximos 7 días', res.proximos.length], ['todos', 'Todos', activos.length]];
        tabsEl.innerHTML = defTabs.map(function (t) {
            return '<button type="button" role="tab" aria-selected="' + (tab === t[0]) + '" class="tab-ks' + (tab === t[0] ? ' activo' : '') + '" onclick="window.setCobranzaTab(\'' + t[0] + '\')">' + t[1] + '<span class="n">' + t[2] + '</span></button>';
        }).join('');
    }
    var badge = document.getElementById('nav-badge-cobranza');
    if (badge) {
        var urgentes = res.vencidos.length + res.hoy.length;
        badge.textContent = urgentes; badge.classList.toggle('visible', urgentes > 0);
    }

    // ── Lista según la pestaña ──
    var lista = activos.filter(function (d) {
        var k = d._est.clave;
        if (tab === 'vencidos') return k === 'vencido';
        if (tab === 'hoy') return k === 'hoy';
        if (tab === 'proximos') return k === 'proximo';
        return true;
    }).sort(function (a, b) {
        var da = a._est.dias == null ? 99999 : a._est.dias, db = b._est.dias == null ? 99999 : b._est.dias;
        return da - db;
    });

    if (lista.length === 0) {
        c.innerHTML = '<div class="panel-ks vacio-ks mt-3">' + (activos.length === 0 ? '👏 Excelente, no hay deudas pendientes.' : (tab === 'vencidos' ? 'No hay cobros vencidos. 👏' : tab === 'hoy' ? 'No hay cobros para hoy.' : 'No hay ventas en esta lista.')) + '</div>';
    } else {
        var html = '<div class="cobros-grid mt-3">';
        lista.forEach(d => {
            var e = d._est;
            var fechaTxt = d.fechaLimite ? (e.clave === 'vencido' ? 'Venció el ' : 'Vence el ') + esc(d.fechaLimite) : 'Sin fecha';
            var badgeAdelanto = '';
            if (e.clave === 'pendiente' && e.dias > 30 && (d.deudaInicial || 0) <= 0 && d.saldo > 0) {
                badgeAdelanto = '<span class="chip chip-pagado"><i class="fas fa-check-circle me-1"></i>Adelantado</span>';
            }

            var valCuotaReal = parseFloat(d.valCuota) || 0;
            var numCuotas    = parseInt(d.cuotas) || 1;
            var meta = '';
            var etiquetaCobrar = 'A cobrar';
            var montoCobrar = window.cuotaACobrarKS(d);

            if ((d.deudaInicial || 0) > 0) {
                etiquetaCobrar = 'Faltante inicial';
                meta = '<span class="chip chip-pendiente"><i class="fas fa-exclamation-triangle me-1"></i>Falta cuota inicial · saldo total ' + window.COP.format(d.saldo) + '</span>';
            } else if (valCuotaReal > 0) {
                // ── FIX B+C: usar cuotas RESTANTES, no las originales ─────────
                var cuotasRestantesNum = parseFloat((d.saldo / valCuotaReal).toFixed(1));
                var cuotasRestantesDisplay = Number.isInteger(cuotasRestantesNum) ? parseInt(cuotasRestantesNum) : cuotasRestantesNum;
                // Última cuota teórica del plan original (absorbe redondeo)
                var ultimaCuotaReal = window.calcUltimaCuota(parseFloat(d.total) || 0, parseFloat(d.inicial) || 0, valCuotaReal, numCuotas);
                if (cuotasRestantesNum <= 1) etiquetaCobrar = 'Cuota final';
                var detalle = (cuotasRestantesNum <= 1 ? 'Última cuota' : 'Cuota fija ' + window.COP.format(valCuotaReal) +
                    (Math.abs(ultimaCuotaReal - valCuotaReal) >= 1 && ultimaCuotaReal > 0 ? ' (la última: ' + window.COP.format(ultimaCuotaReal) + ')' : '')) +
                    ' · Restan ' + cuotasRestantesDisplay + (cuotasRestantesDisplay === 1 ? ' cuota' : ' cuotas') + ' · ' + esc(d.frecuencia || 'Mensual');
                meta = '<span>' + detalle + '</span>';
            } else if (numCuotas > 1 && d.saldo > 0) {
                var cuotaEstimada = d.saldo / numCuotas;
                montoCobrar = cuotaEstimada;
                meta = '<span>Plan original: ' + numCuotas + ' cuotas · Cuota aproximada ' + window.COP.format(cuotaEstimada) + ' (estimada)</span>';
            }

            var pagado = Math.max(0, (parseFloat(d.total) || 0) - d.saldo);
            var pct = d.total > 0 ? pagado / d.total * 100 : 0;
            var barra = e.clave === 'vencido' ? 'p-rojo' : e.clave === 'pendiente' ? 'p-ambar' : '';
            var searchKey = (String(d.cliente || '') + ' ' + String(d.telefono || '') + ' ' + String(d.idVenta || '')).toLowerCase();
            var colorDias = e.clave === 'vencido' ? 'text-danger' : '';

            html += `
            <article class="cobro cobro-${e.clave}" data-search="${esc(searchKey)}">
                <div class="cobro-sup">
                    <div class="cobro-quien">
                        <span class="avatar-ks">${esc(window.inicialesKS(d.cliente))}</span>
                        <div><strong>${esc(d.cliente)}</strong><small>${esc(d.idVenta)} · ${esc(d.producto)}</small></div>
                    </div>
                    ${window.chipCobroKS(e)}
                </div>
                <div class="cobro-cifras">
                    <div><small>${etiquetaCobrar}</small><strong>${window.COP.format(montoCobrar)}</strong></div>
                    <div><small>Saldo</small><strong>${window.COP.format(d.saldo)}</strong></div>
                    <div><small>${fechaTxt}</small><strong class="${colorDias}">${window.diasTxtKS(e)}</strong></div>
                </div>
                <div class="progreso" role="img" aria-label="${Math.round(pct)}% pagado"><span class="${barra}" style="width:${Math.max(2, Math.min(100, Math.round(pct)))}%"></span></div>
                <div class="cobro-meta"><span>Pagado ${window.COP.format(pagado)} de ${window.COP.format(parseFloat(d.total) || 0)}</span>${meta}${badgeAdelanto}</div>
                <div class="cobro-acc">
                    <button class="btn btn-sm btn-success fw-bold" onclick="window.abrirAbonoRapido('${jsq(d.idVenta)}')" title="Registrar un pago de esta deuda"><i class="fas fa-money-bill-wave me-1"></i>Abono</button>
                    <button class="btn btn-sm btn-outline-success" onclick="window.notificarCobroWA('${jsq(d.idVenta)}')" title="Recordar cobro por WhatsApp"><i class="fab fa-whatsapp me-1"></i>Cobrar</button>
                    <button class="btn btn-sm btn-outline-dark fw-bold" onclick="window.abrirRadiografia('${jsq(d.idVenta)}')" title="Ver detalle completo">Detalles</button>
                    <div class="btn-group">
                        <button class="btn btn-sm btn-outline-secondary px-3" data-bs-toggle="dropdown" aria-expanded="false" title="Más opciones" aria-label="Más opciones">···</button>
                        <ul class="dropdown-menu dropdown-menu-end" style="font-size:0.85rem;">
                            <li><a class="dropdown-item" href="#" onclick="window.solicitarAbonoWA('${jsq(d.idVenta)}'); return false;"><i class="fab fa-whatsapp text-success"></i> Solicitar Abono</a></li>
                            <li><a class="dropdown-item" href="#" onclick="window.compartirBalanceWA('${jsq(d.idVenta)}'); return false;"><i class="fas fa-file-invoice-dollar text-info"></i> Enviar Balance</a></li>
                            <li><a class="dropdown-item" href="#" onclick="window.abrirModalRefinanciar('${jsq(d.idVenta)}', '${jsq(d.cliente)}', ${d.saldo}, ${parseInt(d.cuotas)||1}, ${parseFloat(d.valCuota)||0}, ${parseFloat(d.total)||0}, '${jsq(d.frecuencia || "Mensual")}'); return false;"><i class="fas fa-sync-alt text-primary"></i> Refinanciar</a></li>
                            <li><hr class="dropdown-divider"></li>
                            <li><a class="dropdown-item text-danger" href="#" onclick="window.castigarDeuda('${jsq(d.idVenta)}', '${jsq(d.cliente)}'); return false;"><i class="fas fa-skull-crossbones"></i> Castigar Cartera</a></li>
                        </ul>
                    </div>
                </div>
            </article>`;
        });
        c.innerHTML = html + '</div>';
    }

    if (castigados.length > 0) {
        c.innerHTML += `<hr class="my-4"><h6 class="text-muted mb-3"><i class="fas fa-skull-crossbones"></i> Cartera Castigada (${castigados.length})</h6>`;
        castigados.forEach(d => {
            c.innerHTML += `
            <div class="card-k bg-light opacity-75">
                <div class="d-flex justify-content-between">
                    <div><strong>${esc(d.cliente)}</strong><br><small>${esc(d.producto)}</small></div>
                    <div class="text-end text-muted fw-bold">${window.COP.format(d.saldo)}<br>
                        <small class="badge bg-secondary">Castigado</small>
                    </div>
                </div>
            </div>`;
        });
    }

    if(bal) bal.innerText = window.COP.format(totalDeuda);

    // Reaplica el filtro de búsqueda vigente (renderCartera reconstruye todo
    // el listado en cada refresco de datos, así que el filtro debe re-correr
    // sobre las tarjetas recién creadas).
    if (window.filtrarCobranza) window.filtrarCobranza();
}
window.setCobranzaTab = function (t) { window.cobranzaTab = t; renderCartera(); };
function notificarCobroWA(idVenta) {
    var d = window.D.deudores.find(x => x.idVenta === idVenta);
    if (!d) return alert("Error: Deuda no encontrada en memoria.");

    var msg = `👑 *KING'S SHOP* 👑\n\n`;
    msg += `Hola 👋 espero que estés muy bien! 🌟\n\n`;

    if ((d.deudaInicial || 0) > 0) {
        msg += `Pasamos por aquí para recordarte el saldo pendiente de la *Cuota Inicial* de tu compra:\n\n`;
        msg += `📦 *Producto:* ${d.producto}\n`;
        msg += `⚠️ *Faltante Inicial:* ${window.COP.format(d.deudaInicial)}\n\n`;
        msg += `Quedamos muy atentos a tu comprobante de pago para formalizar tu plan. ¡Gracias por tu confianza! 🤝`;
    } else {
        var valCuotaReal  = parseFloat(d.valCuota) || 0;
        var fechaTxt      = d.fechaLimite || "Pago Inmediato";
        var numCuotas     = parseInt(d.cuotas) || 1;
        var ultimaCuotaReal = window.calcUltimaCuota(
            parseFloat(d.total)   || 0,
            parseFloat(d.inicial) || 0,
            valCuotaReal,
            numCuotas
        );

        // ── FIX F: usar cuotasRestantesNum para detectar última cuota ─────
        var cuotasRestantesNum = valCuotaReal > 0
            ? parseFloat((d.saldo / valCuotaReal).toFixed(1))
            : 1;

        var montoCobrar;
        if (cuotasRestantesNum <= 1) {
            // Última cuota: cobrar exactamente lo que queda
            montoCobrar = d.saldo;
        } else {
            montoCobrar = Math.min(valCuotaReal, d.saldo);
        }
        // ─────────────────────────────────────────────────────────────────

        msg += `Pasamos por aquí para recordarte el pago de tu *${d.producto}* 📦.\n\n`;
        msg += `💳 *${montoCobrar < d.saldo ? "Próxima Cuota" : "Saldo Total"}:* ${window.COP.format(montoCobrar)}\n`;
        msg += `📅 *Fecha de Corte:* ${fechaTxt}\n\n`;
        msg += `Quedamos muy atentos a tus comprobantes. ¡Gracias por tu confianza! 🤝`;
    }

    var url = "https://wa.me/?text=" + encodeURIComponent(msg);
    window.open(url, '_blank');
}

// Fase 8: bifurcación deliberada de notificarCobroWA() — mensaje puramente
// transaccional (saldo + cuenta), sin el tono comercial de "Cobrar Cuota".
// Plantilla exacta pedida, sin texto adicional.
function solicitarAbonoWA(idVenta) {
    var d = window.D.deudores.find(x => x.idVenta === idVenta);
    if (!d) return alert("Error: Deuda no encontrada en memoria.");

    var cuenta = (window.D && window.D.cuentaBancaria) ? window.D.cuentaBancaria : "Pendiente de configurar";
    var msg = `Datos para su abono - Saldo pendiente: ${window.COP.format(d.saldo)}. Cuenta autorizada: ${cuenta}.`;

    var url = "https://wa.me/?text=" + encodeURIComponent(msg);
    window.open(url, '_blank');
}

// Balance para el cliente (WhatsApp). Rediseño 2026-12: simple y sin jerga.
// Muestra solo lo que el cliente necesita: valor total, lo pagado, el saldo, la cuota
// y el próximo pago, más la lista de pagos (de la más antigua a la más reciente).
//
// FECHAS: las fechas con barras que entrega el servidor (historial, fechaLimite) son M/D/AAAA;
// aquí se convierten a D/M/AAAA para el cliente. Las ISO (hoja ABONOS) se pasan a D/M/AAAA
// en hora de Colombia.
// Devuelve [año, mes, día] o null.
//  - "M/D/AAAA": como lo manda el servidor en el historial (se comprobó con datos reales el 24/12/2026).
//  - ISO de la hoja ABONOS: los abonos se guardan a las 00:00 UTC del día elegido
//    (ej. 2026-12-21T00:00:00.000Z), que en Colombia caería el día anterior. Si la hora es
//    medianoche UTC o no trae hora, la fecha real es la parte del día del propio texto.
//    Con otra hora (ej. la inicial 17:00Z = mediodía de Colombia) se convierte a hora de Colombia.
function fechaPartes_(txt) {
    var s = (txt instanceof Date) ? (isNaN(txt) ? "" : txt.toISOString()) : String(txt || "").trim();
    if (!s) return null;
    var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    // OJO: las fechas con barras del servidor (historial, fechaLimite) vienen como M/D/AAAA
    // (toLocaleDateString en inglés de EE. UU.): 12/20/2026, 11/24/2026, 7/29/2026.
    if (m) return [+m[3], +m[1], +m[2]];
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z)?$/);
    if (m) return [+m[1], +m[2], +m[3]];
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        var dt = new Date(s);
        if (isNaN(dt)) return null;
        var p = {};
        new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" })
            .formatToParts(dt).forEach(function (x) { p[x.type] = x.value; });
        return [+p.year, +p.month, +p.day];
    }
    return null;
}
function fechaCO_(txt) {
    var f = fechaPartes_(txt);
    if (!f) return String(txt || "");
    return ("0" + f[2]).slice(-2) + "/" + ("0" + f[1]).slice(-2) + "/" + f[0];
}
function fechaOrden_(txt) {
    var f = fechaPartes_(txt);
    return f ? Date.UTC(f[0], f[1] - 1, f[2]) : 0;
}

// Pagos registrados de UNA venta, completos y en orden cronológico.
//  - servidor: lista de la hoja ABONOS (obtenerAbonosVenta); incluye la inicial.
//  - cola: abonos guardados en el celular que aún no subieron (aparecen igual,
//    porque el saldo que se muestra ya los descuenta).
function pagosParaBalance_(d, historial, servidor) {
    var lista = [];
    if (Array.isArray(servidor)) {
        servidor.forEach(function (p) {
            lista.push({ fecha: p.fecha || p.fechaStr, monto: parseFloat(p.monto) || 0, inicial: !!p.esInicial });
        });
    } else {
        // Respaldo (sin conexión): últimos movimientos que ya trae la app, solo de ESTA venta.
        (historial || []).forEach(function (h) {
            if (h.idTransaccion === d.idVenta || h.idVenta === d.idVenta || h.ID_Venta === d.idVenta) {
                if (String(h.desc || '').indexOf('[ANULADO]') === 0) return;
                lista.push({ fecha: h.fecha, monto: parseFloat(h.monto) || 0,
                             inicial: !!(h.desc && String(h.desc).toLowerCase().indexOf('inicial') > -1) });
            }
        });
    }
    try {
        var cola = JSON.parse(localStorage.getItem('kingshop_queue') || '[]');
        cola.forEach(function (it) {
            if (!it || it.action !== 'registrarAbono' || !it.data || String(it.data.idVenta).trim() !== String(d.idVenta).trim()) return;
            var f = it.data.fecha || new Date(it.timestamp || Date.now()).toISOString();
            var monto = parseFloat(it.data.monto) || 0;
            var ya = lista.some(function (p) { return p.monto === monto && fechaCO_(p.fecha) === fechaCO_(f); });
            if (!ya && monto > 0) lista.push({ fecha: f, monto: monto, inicial: false, pendiente: true });
        });
    } catch (e) { /* cola ilegible: se ignora */ }
    return lista.sort(function (a, b) { return fechaOrden_(a.fecha) - fechaOrden_(b.fecha); });
}

function armarBalanceTexto(d, historial, pagosServidor) {
    // Montos pegados al signo ($1.025.300): window.COP.format deja un espacio que en WhatsApp se ve suelto.
    var COP = { format: function (n) { return window.COP.format(n).replace(/\$\s+/, '$'); } };
    var msg = `👑 *KING'S SHOP* 👑\n\nHola 👋\nEstado de tu crédito:\n📦 *${String(d.producto).trim()}*\n\n`;

    // Falta cuota inicial: aún no hay plan de cuotas que mostrar.
    if ((d.deudaInicial || 0) > 0) {
        msg += `⚠️ Aún falta la *cuota inicial*: ${COP.format(d.deudaInicial)}\n`;
        msg += `⏳ *Saldo total pendiente:* ${COP.format(d.saldo)}\n\n`;
        msg += `Cuando se complete la inicial te enviamos el plan de cuotas. 🤝`;
        return msg;
    }

    var total     = parseFloat(d.total)   || 0;
    var inicial   = parseFloat(d.inicial) || 0;
    var saldo     = Math.max(0, parseFloat(d.saldo) || 0);
    var valCuota  = parseFloat(d.valCuota) || 0;
    var numCuotas = parseInt(d.cuotas) || 1;
    var pagado    = Math.max(0, total - saldo);

    msg += `💰 *Valor total:* ${COP.format(total)}\n`;
    msg += `✅ *Pagado:* ${COP.format(pagado)}\n`;
    msg += `⏳ *Saldo pendiente:* ${COP.format(saldo)}\n`;

    if (saldo <= 0) {
        msg += `\n🎉 ¡Tu crédito está *pagado por completo*! Gracias por tu confianza. 🤝`;
        return msg;
    }

    // Cuota y próximo pago (solo si el plan tiene cuotas).
    if (valCuota > 0 && numCuotas > 1) {
        var restantes = Math.max(1, Math.ceil((saldo / valCuota) - 0.05));
        var unidad = (d.frecuencia === 'Quincenal') ? 'quincena' : 'mes';
        msg += `\n💳 *Cuota:* ${COP.format(valCuota)} cada ${unidad}\n`;
        msg += `📌 *Cuotas por pagar:* ${restantes}\n`;
    }
    if (d.fechaLimite && d.fechaLimite !== 'Pago Inmediato') {
        var proxima = (valCuota > 0 && numCuotas > 1) ? Math.min(valCuota, saldo) : saldo;
        var limite = d.fechaLimiteRaw ? new Date(d.fechaLimiteRaw) : null;
        var fechaTxt = limite && !isNaN(limite)
            ? limite.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric' })
            : fechaCO_(d.fechaLimite);
        var vencida = limite && !isNaN(limite) && limite.getTime() < Date.now() - 24 * 3600 * 1000;
        msg += `${(valCuota > 0 && numCuotas > 1) ? '' : '\n'}📅 *${vencida ? 'Pago pendiente desde' : 'Próximo pago'}:* ${fechaTxt}\n`;
        msg += `💵 *Valor:* ${COP.format(proxima)}\n`;
    }

    // Pagos registrados: de ESTA venta, de la más antigua a la más reciente.
    var pagos = pagosParaBalance_(d, historial, pagosServidor);
    var lineas = [];
    if (inicial > 0 && !pagos.some(function (p) { return p.inicial; })) {
        lineas.push(`• Cuota inicial: ${COP.format(inicial)}`);
    }
    pagos.forEach(function (p) {
        lineas.push(`• ${p.inicial ? 'Cuota inicial ' : ''}${fechaCO_(p.fecha)}: ${COP.format(p.monto)}`);
    });
    if (lineas.length) msg += `\n📝 *Pagos registrados:*\n` + lineas.join('\n') + `\n`;

    msg += `\nCualquier duda estamos a tu disposición. 🤝`;
    return msg;
}

function abrirWhatsApp_(msg) {
    var url = "https://wa.me/?text=" + encodeURIComponent(msg);
    var w = window.open(url, '_blank');
    if (!w) window.location.href = url; // el navegador bloqueó la ventana nueva
}

function compartirBalanceWA(idVenta) {
    var d = window.D.deudores.find(x => x.idVenta === idVenta);
    if (!d) return alert("Error: Deuda no encontrada en memoria.");
    // Los pagos se piden a la hoja ABONOS (completos y sin el tope de 300 movimientos del
    // historial general). Si no hay conexión, se arma con lo que ya está en el celular.
    if (window.showToast) window.showToast("Preparando balance...", "info");
    var terminado = false;
    function listo(pagos) {
        if (terminado) return; terminado = true;
        abrirWhatsApp_(armarBalanceTexto(d, window.D.historial, pagos));
    }
    var espera = setTimeout(function () { listo(null); }, 9000);
    window.callAPI('obtenerAbonosVenta', { idVenta: idVenta }).then(function (r) {
        clearTimeout(espera);
        listo(r && r.exito && Array.isArray(r.pagos) ? r.pagos : null);
    }).catch(function () { clearTimeout(espera); listo(null); });
}

function abrirModalRefinanciar(id, cliente, saldo, cuotasOriginales, valCuota, totalOriginal, frecuenciaActual) {
    window.refEditId          = id;
    window.refSaldoActual     = parseFloat(saldo)          || 0;
    window.refCuotasOriginales= parseInt(cuotasOriginales) || 1;
    window.refValCuota        = parseFloat(valCuota)       || 0;
    window.refTotalOriginal   = parseFloat(totalOriginal)  || 0;
    window.refFrecuenciaOriginal = (frecuenciaActual === "Quincenal") ? "Quincenal" : "Mensual";

    var dObj = (window.D && window.D.deudores) ? window.D.deudores.find(x => x.idVenta === id) : null;
    window.refFechaLimiteOriginal = dObj ? (dObj.fechaLimiteRaw || dObj.fechaLimite) : null;
    window.refInicialOriginal = dObj ? (parseFloat(dObj.inicial) || 0) : 0;
    window.refDescProntoPago  = 0;

    var montoFinanciado = window.refTotalOriginal - window.refInicialOriginal;
    var montoCuotasPagado = montoFinanciado - window.refSaldoActual;
    var cuotasPagadas = (window.refValCuota > 0) ? Math.floor(montoCuotasPagado / window.refValCuota) : 0;

    window.refCuotasRestantes = Math.max(1, window.refCuotasOriginales - cuotasPagadas);

    // FIX QUINCENAL: "Nuevo Plazo" se maneja siempre en MESES (igual que en
    // la venta nueva) — si la venta original es Quincenal, los cortes
    // restantes representan la mitad de esos meses.
    var mesesRestantes = window.refCuotasRestantes / (window.refFrecuenciaOriginal === "Quincenal" ? 2 : 1);

    document.getElementById('ref-cliente').value       = cliente;
    document.getElementById('ref-saldo-actual').value  = window.COP.format(window.refSaldoActual);
    document.getElementById('ref-cuotas-orig').innerText = window.refCuotasOriginales + " cuotas pactadas (" +
        window.refFrecuenciaOriginal + ") / " + window.refCuotasRestantes + " restantes (≈ " +
        (Math.round(mesesRestantes * 10) / 10) + " meses)";
    document.getElementById('ref-tasa').value          = "5";
    document.getElementById('ref-cuotas').value        = String(Math.round(mesesRestantes * 10) / 10);
    document.getElementById('ref-frecuencia').value    = window.refFrecuenciaOriginal;

    var today = new Date();
    today.setMonth(today.getMonth() + 1);
    var yyyy = today.getFullYear();
    var mm   = String(today.getMonth() + 1).padStart(2, '0');
    var dd   = String(today.getDate()).padStart(2, '0');
    
    var inputFecha = document.getElementById('ref-fecha');
    inputFecha.value = `${yyyy}-${mm}-${dd}`;
    
    // FIX TÉCNICO: Inyectar Listeners para recálculo en vivo
    inputFecha.addEventListener('change', window.calcRefinanciamiento);
    inputFecha.addEventListener('input', window.calcRefinanciamiento);
    
    // Asegurar que cuotas y tasa también recalculen en vivo
    document.getElementById('ref-cuotas').addEventListener('input', window.calcRefinanciamiento);
    document.getElementById('ref-tasa').addEventListener('input', window.calcRefinanciamiento);

    window.refFactorIncentivo = 0.8;

    calcRefinanciamiento();
    if(window.myModalRefinanciar) window.myModalRefinanciar.show();
}

function calcRefinanciamiento() {
    var mesesNuevos = parseFloat(document.getElementById('ref-cuotas').value) || 1;
    var tasa        = parseFloat(document.getElementById('ref-tasa').value)  || 5;
    var saldo       = window.refSaldoActual     || 0;
    var restantes   = window.refCuotasRestantes || 1;
    var nuevaFecha  = document.getElementById('ref-fecha').value;
    var frecOriginal = window.refFrecuenciaOriginal || "Mensual";
    var frecNueva   = document.getElementById('ref-frecuencia')
        ? document.getElementById('ref-frecuencia').value
        : frecOriginal;

    var elFactor = document.getElementById('ref-factor-incentivo');
    if (elFactor) window.refFactorIncentivo = parseFloat(elFactor.value) || 0;

    // FIX QUINCENAL: el cargo/descuento por repactar se calcula por
    // diferencia de MESES (la tasa es mensual), sin importar si la
    // frecuencia vieja o nueva es Quincenal — "restantes" está en cortes
    // de la frecuencia ORIGINAL, así que primero se convierte a meses.
    var mesesRestantesOriginal = restantes / (frecOriginal === "Quincenal" ? 2 : 1);
    var cuotasExtra = mesesNuevos - mesesRestantesOriginal;
    var cargoEstructural = cuotasExtra !== 0 ? (saldo * (tasa / 100) * cuotasExtra) : 0;

    window.refDescProntoPago = 0;
    if(window.refFechaLimiteOriginal && nuevaFecha) {
        var fOrigStr = window.refFechaLimiteOriginal;
        if(fOrigStr.includes('/')) {
            var parts = fOrigStr.split('/');
            if(parts.length === 3) fOrigStr = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }
        
        var fOrig = new Date(fOrigStr);
        var fNueva = new Date(nuevaFecha);
        
        if(!isNaN(fOrig.getTime()) && !isNaN(fNueva.getTime())) {
            var diffDias = (fOrig - fNueva) / (1000 * 60 * 60 * 24);
            if(diffDias >= 10) { 
                var mesesAdelanto = diffDias / 30;
                var montoFinanciado = window.refTotalOriginal - window.refInicialOriginal;
                var interesMensualProyectado = montoFinanciado * (tasa / 100);
                window.refDescProntoPago = interesMensualProyectado * mesesAdelanto * window.refFactorIncentivo;
            }
        }
    }

    var chkPronto = document.getElementById('chk-pronto-pago');
    var aplicarProntoPago = chkPronto ? chkPronto.checked : false;

    var cargoTotal = cargoEstructural;
    if(aplicarProntoPago && window.refDescProntoPago > 0) {
        cargoTotal -= window.refDescProntoPago;
    }

    // FIX QUINCENAL: el número REAL de cortes es el que se guarda y con el
    // que se divide la cuota — el doble de mesesNuevos si la frecuencia
    // nueva es Quincenal, igual que en la venta nueva.
    var cuotasReales = Math.max(1, Math.round(frecNueva === "Quincenal" ? mesesNuevos * 2 : mesesNuevos));
    window.refCuotasReales    = cuotasReales;
    window.refFrecuenciaNueva = frecNueva;

    var nuevoSaldo  = Math.max(0, saldo + cargoTotal);
    var nuevaCuota  = nuevoSaldo / cuotasReales;

    document.getElementById('ref-nuevo-saldo').innerText  = window.COP.format(nuevoSaldo);
    document.getElementById('ref-nueva-cuota').innerText  = window.COP.format(nuevaCuota) +
        (frecNueva === "Quincenal" ? " / quincena (" + cuotasReales + " cuotas)" : " / mes (" + cuotasReales + " cuotas)");

    var elAviso = document.getElementById('ref-aviso-cargo');
    if(elAviso) {
        var html = "";
        var mesesFmt = Math.round(Math.abs(cuotasExtra) * 10) / 10;
        if(cuotasExtra > 0) {
            html += `<div class="text-danger mt-1 small">⚠️ <strong>${mesesFmt} mes(es) extra</strong> al ${tasa}% = Cargo: <strong>${window.COP.format(Math.abs(cargoEstructural))}</strong></div>`;
        } else if (cuotasExtra < 0) {
            html += `<div class="text-success mt-1 small">✅ <strong>${mesesFmt} mes(es) menos</strong> = Dto: <strong>-${window.COP.format(Math.abs(cargoEstructural))}</strong></div>`;
        }

        if(window.refDescProntoPago > 0 || aplicarProntoPago) {
            html += `
            <div class="mt-2 p-2 border border-success rounded bg-light">
                <div class="d-flex justify-content-between align-items-center mb-1">
                    <label class="small fw-bold text-success mb-0">🎯 Factor Multiplicador:</label>
                    <input type="number" id="ref-factor-incentivo" class="form-control form-control-sm border-success text-success fw-bold text-end" style="width: 70px;" value="${window.refFactorIncentivo}" step="0.1" min="0" oninput="window.calcRefinanciamiento()">
                </div>
                <div class="form-check form-switch mt-2">
                    <input class="form-check-input" type="checkbox" id="chk-pronto-pago" onchange="window.calcRefinanciamiento()" ${aplicarProntoPago ? 'checked' : ''}>
                    <label class="form-check-label small fw-bold text-success" for="chk-pronto-pago">
                        💡 Aplicar Dto. Pronto Pago: -${window.COP.format(window.refDescProntoPago)}<br>
                        <small class="text-muted">(Basado en base inicial)</small>
                    </label>
                </div>
            </div>`;
        }

        elAviso.innerHTML = html;
        elAviso.style.display = html ? 'block' : 'none';
        elAviso.className = "mt-2"; 
    }

    window.refCargoCalculado = cargoTotal;
    window.refTasaUsada      = tasa;
}
function procesarRefinanciamiento() {
    const unlock = window.lockBtn();

    if(!window.refEditId) { unlock(); return; }
    if(!window.D || !window.D.deudores) { unlock(); return alert("Error: datos de cartera no disponibles."); }

    var mesesNuevos = parseFloat(document.getElementById('ref-cuotas').value) || 1;
    var fecha       = document.getElementById('ref-fecha').value;
    var tasa        = parseFloat(document.getElementById('ref-tasa').value) || 5;
    var frecuenciaNueva = document.getElementById('ref-frecuencia')
        ? document.getElementById('ref-frecuencia').value
        : (window.refFrecuenciaOriginal || "Mensual");

    if(!fecha || mesesNuevos <= 0) { unlock(); return alert("Verifica el plazo y la fecha"); }

    // Usamos el cálculo final consolidado que ya contempla cuotas extra y pronto pago
    var cargoFinal = window.refCargoCalculado || 0;
    // FIX QUINCENAL: número REAL de cortes (ya calculado por calcRefinanciamiento
    // — el doble de mesesNuevos si la frecuencia nueva es Quincenal).
    var cuotasReales = window.refCuotasReales ||
        Math.max(1, Math.round(frecuenciaNueva === "Quincenal" ? mesesNuevos * 2 : mesesNuevos));

    var d = {
        idVenta        : window.refEditId,
        cargoAdicional : cargoFinal,
        mesesNuevos    : mesesNuevos,
        nuevaFrecuencia: frecuenciaNueva,
        nuevaFecha     : fecha,
        tasaInteres    : tasa,
        aliasOperador  : window.currentUserAlias || "Operador"
    };

    var snapDeudores = JSON.parse(JSON.stringify(window.D.deudores));
    var dIdx = window.D.deudores.findIndex(x => x.idVenta === window.refEditId);

    if(dIdx > -1) {
        window.D.deudores[dIdx].saldo      = Math.max(0, window.D.deudores[dIdx].saldo + cargoFinal);
        window.D.deudores[dIdx].valCuota   = window.D.deudores[dIdx].saldo / cuotasReales;
        window.D.deudores[dIdx].cuotas     = cuotasReales;
        window.D.deudores[dIdx].frecuencia = frecuenciaNueva;
        window.D.deudores[dIdx].fechaLimite = fecha;
    }

    if(window.myModalRefinanciar) window.myModalRefinanciar.hide();

    renderCartera();
    if(window.showToast) window.showToast("Acuerdo financiero aplicado", "success");

    window.callAPI('refinanciarDeuda', d).then(r => {
        unlock();
        if(!r.exito) {
            window.D.deudores = snapDeudores;
            renderCartera();
            alert("Error al refinanciar: " + r.error);
        } else if (r.offline) {
            // FIX: igual que en abonos, no refrescar con loadData(true) sin
            // señal — sobrescribiría la actualización optimista de arriba
            // con la copia local vieja (antes de este refinanciamiento).
            if (window.showToast) window.showToast("Acuerdo guardado OFFLINE. Se subirá cuando haya internet.", "warning");
        } else {
            // FIX: la actualización optimista de arriba calcula valCuota con
            // una división cruda (saldo/cuotas), pero el backend redondea al
            // 100 más cercano y ajusta la última cuota para que cierre exacto
            // (misma lógica que calcCart en pos.js) — además nunca actualiza
            // `total`, que usan notificarCobroWA()/compartirBalanceWA() para
            // calcular la última cuota real. Sin este refresco, la cartera
            // mostraría una cuota ligeramente distinta a la pactada, siempre.
            if (window.loadData) window.loadData(true);
        }
    }).catch(e => {
        unlock();
        window.D.deudores = snapDeudores;
        renderCartera();
        alert("Error de red al procesar acuerdo.");
    });
}

function castigarDeuda(id, nombre) {
    Swal.fire({
        title: '¿Castigar Cartera?',
        text: `Vas a enviar a "${nombre}" a la lista negra. El bot dejará de cobrarle y la deuda no sumará en activos.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#000',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Sí, Castigar'
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.showLoading();
            
            // 🟢 FIX: Snapshot de Memoria para Rollback
            var snapDeudores = window.D.deudores ? JSON.parse(JSON.stringify(window.D.deudores)) : [];
            
            var d = window.D.deudores.find(x => x.idVenta === id);
            if(d) d.estado = 'Castigado';
            
            renderCartera();
            if(window.showToast) window.showToast("Cartera castigada (Guardando...)", "success");
            
            window.callAPI('castigarCartera', {idVenta: id}).then(r => {
                Swal.close();
                if(!r.exito) {
                    // Rollback
                    window.D.deudores = snapDeudores;
                    renderCartera();
                    alert("Error al castigar: " + r.error);
                } else {
                    if (window.loadData) window.loadData(true);
                }
            }).catch(e => {
                Swal.close();
                window.D.deudores = snapDeudores;
                renderCartera();
                alert("Error de red.");
            });
        }
    });
}

// MEJORA 2026-09-25: abono rápido desde la propia tarjeta de Cobranza, sin
// tener que ir a la pestaña de Finanzas a buscar el cliente en un select —
// reutiliza el mismo doAbono() de siempre (con todas sus protecciones),
// solo que precargando los campos ocultos de Finanzas con el cliente y el
// monto de este mini-formulario antes de llamarlo.
window.abrirAbonoRapido = function(idVenta) {
    var d = (window.D.deudores || []).find(function(x) { return x.idVenta === idVenta; });
    if (!d) return alert("Deuda no encontrada en memoria.");

    window.abonoRapidoIdVenta_ = idVenta;
    document.getElementById('abr-cliente').innerText  = d.cliente;
    document.getElementById('abr-producto').innerText = d.producto;
    document.getElementById('abr-saldo').innerText    = window.COP.format(d.saldo);
    document.getElementById('abr-monto').value = '';
    document.getElementById('abr-fecha').value = new Date().toISOString().split('T')[0];

    if (window.myModalAbonoRapido) window.myModalAbonoRapido.show();
};

window.confirmarAbonoRapido = function() {
    var idVenta = window.abonoRapidoIdVenta_;
    var monto   = document.getElementById('abr-monto').value;
    var fecha   = document.getElementById('abr-fecha').value;
    if (!idVenta) return alert("Falta seleccionar la deuda.");
    if (!parseFloat(monto) || parseFloat(monto) <= 0) return alert("Verifica el monto ingresado.");

    var selCli = document.getElementById('ab-cli');
    selCli.value = idVenta;
    if (selCli.value !== idVenta) {
        // el select de Finanzas todavía no tiene esta venta cargada (raro,
        // pero por seguridad no se dispara un abono a la venta equivocada)
        return alert("No se pudo preparar el abono, recarga la app e intenta de nuevo.");
    }
    document.getElementById('ab-monto').value = monto;
    document.getElementById('ab-fecha').value  = fecha;

    if (window.myModalAbonoRapido) window.myModalAbonoRapido.hide();
    window.doAbono();
};

function doAbono() {
    // ── Capa 1: mutex de módulo ────────────────────────────────────
    // Persiste en memoria JS aunque renderCartera/renderFin
    // reconstruyan el DOM y creen un botón nuevo habilitado.
    if (_procesandoAbono) {
        alert('⏳ Ya hay un abono en proceso. Espera la confirmación del servidor antes de reintentar.');
        return;
    }
    _procesandoAbono = true;
    // ──────────────────────────────────────────────────────────────

    const unlock = window.lockBtn();

    // Función interna que libera ambas capas de bloqueo.
    // Llamar siempre —y solo— desde .then() y .catch().
    const liberar = function() {
        _procesandoAbono = false;
        unlock();
    };

    var id = document.getElementById('ab-cli').value;
    if (!id) {
        liberar();
        return alert("Seleccione un cliente");
    }

    var txt      = document.getElementById('ab-cli').options[document.getElementById('ab-cli').selectedIndex].text;
    var cli      = txt.split(' - ')[0].trim();
    var monto    = document.getElementById('ab-monto').value;
    var fechaVal = document.getElementById('ab-fecha').value;

    var abonoNum = parseFloat(monto) || 0;
    if (abonoNum <= 0) {
        liberar();
        return alert("Verifique el monto ingresado");
    }

    var snapSaldo    = window.D.metricas ? window.D.metricas.saldo : 0;
    var snapHist     = window.D.historial ? [...window.D.historial] : [];
    var snapDeudores = window.D.deudores  ? JSON.parse(JSON.stringify(window.D.deudores)) : [];

    if (window.D.metricas) window.D.metricas.saldo += abonoNum;

    var dIndex = window.D.deudores.findIndex(x => x.idVenta === id);
    if (dIndex > -1) {
        window.D.deudores[dIndex].saldo -= abonoNum;
        if (window.D.deudores[dIndex].saldo < 0)   window.D.deudores[dIndex].saldo = 0;
        if (window.D.deudores[dIndex].saldo <= 100) window.D.deudores[dIndex].estado = 'Pagado';
    }

    window.D.historial.unshift({
        desc  : "Abono: " + cli,
        tipo  : "abono",
        monto : abonoNum,
        fecha : fechaVal || new Date().toISOString().split('T')[0],
        saldo : window.D.metricas ? window.D.metricas.saldo : 0
    });

    window.D.historial.forEach((item, i) => item._originalIndex = i);

    document.getElementById('ab-monto').value = '';
    renderCartera();
    renderFin();

    var bCaja = document.getElementById('bal-caja');
    if (bCaja && window.D.metricas) bCaja.innerText = window.COP.format(window.D.metricas.saldo || 0);

    if (window.showToast) window.showToast("⏳ Registrando abono...", "info");

    window.callAPI('registrarAbono', {idVenta: id, monto: monto, cliente: cli, fecha: fechaVal})
        .then(r => {
            if (!r.exito) {
                if (window.D.metricas) window.D.metricas.saldo = snapSaldo;
                window.D.historial = snapHist;
                window.D.deudores  = snapDeudores;
                renderCartera();
                renderFin();
                var bC = document.getElementById('bal-caja');
                if (bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo || 0);
                alert("Error al registrar abono: " + r.error);
            } else if (r.offline) {
                // FIX: si el abono quedó en cola por falta de internet, NO se debe
                // refrescar con loadData(true) — esa llamada, al fallar por la misma
                // falta de señal, terminaba sobrescribiendo window.D con la copia
                // guardada ANTES de este abono (loadLocalData), borrando de la
                // pantalla la actualización optimista de arriba y dando la
                // impresión de que el abono offline "no se guardó".
                if (window.showToast) window.showToast("Abono guardado OFFLINE. Se subirá cuando haya internet.", "warning");
            } else {
                if (window.showToast) window.showToast("✅ Abono registrado", "success");
                // FIX FALTANTE INICIAL DESACTUALIZADO: la actualización optimista de
                // arriba solo resta `saldo` — nunca toca `deudaInicial`, aunque el
                // backend (registrarAbono) sí la descuenta en la hoja real. Sin este
                // refresco, el "Faltante Inicial" se quedaba congelado en pantalla
                // para siempre después del primer abono, sin importar cuántos pagos
                // más se registraran. loadData(true) trae el dato real del servidor.
                if (window.loadData) window.loadData(true);
            }
            liberar();
        })
        .catch(e => {
            if (window.D.metricas) window.D.metricas.saldo = snapSaldo;
            window.D.historial = snapHist;
            window.D.deudores  = snapDeudores;
            renderCartera();
            renderFin();
            var bC = document.getElementById('bal-caja');
            if (bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo || 0);
            alert("Error de red al registrar abono.");
            liberar();
        });
}

function renderPasivos() {
    var totalPasivos = window.D.pasivos.reduce((sum, p) => sum + (Number(p.saldo)||0), 0);
    var el = document.getElementById('bal-pasivos');
    if(el) el.innerText = window.COP.format(totalPasivos);
}

function abrirModalPasivos() {
    var sel = document.getElementById('pas-select');
    if(!sel) return;
    
    sel.innerHTML = '<option value="">Seleccione...</option>';
    if (window.D.pasivos.length === 0) {
        sel.innerHTML += `<option value="" disabled>No tienes obligaciones pendientes</option>`;
    } else {
        window.D.pasivos.forEach(p => {
            sel.innerHTML += `<option value="${p.id}">${p.acreedor} (Debes: ${window.COP.format(p.saldo)})</option>`;
        });
    }
    
    var m = document.getElementById('pas-monto');
    if(m) m.value = '';
    if(window.myModalAbonarPasivo) window.myModalAbonarPasivo.show();
}

function seleccionarPasivo() {
    var id = document.getElementById('pas-select').value;
    var p = window.D.pasivos.find(x => x.id === id);
    var m = document.getElementById('pas-monto');
    if(p && m) m.value = p.saldo;
}

function doAbonoPasivo() {
    const unlock = window.lockBtn();

    var sel = document.getElementById('pas-select');
    var m = document.getElementById('pas-monto');
    if(!sel || !m) { unlock(); return; }
    
    var id = sel.value;
    var monto = parseFloat(m.value) || 0;
    if(!id || monto <= 0) { unlock(); return alert("Verifica el monto a pagar."); }
    
    // 🟢 FIX: Snapshot de Memoria para Rollback
    var snapSaldo = window.D.metricas ? window.D.metricas.saldo : 0;
    var snapHist = window.D.historial ? [...window.D.historial] : [];
    var snapPasivos = window.D.pasivos ? JSON.parse(JSON.stringify(window.D.pasivos)) : [];

    var pIdx = window.D.pasivos.findIndex(x => x.id === id);
    var acreedorName = "Desconocido";
    
    if(pIdx > -1) {
        acreedorName = window.D.pasivos[pIdx].acreedor;
        window.D.pasivos[pIdx].saldo -= monto;
        if(window.D.pasivos[pIdx].saldo <= 0) {
            window.D.pasivos.splice(pIdx, 1);
        }
    }
    
    if(window.D.metricas) window.D.metricas.saldo -= monto;
    window.D.historial.unshift({ 
        desc: "Pago a Deuda: " + acreedorName, 
        tipo: "egreso", 
        monto: monto, 
        fecha: new Date().toISOString().split('T')[0], 
        saldo: window.D.metricas ? window.D.metricas.saldo : 0 
    });
    
    // 🟢 FIX: Re-indexación dinámica
    window.D.historial.forEach((item, i) => item._originalIndex = i);
    
    if(window.myModalAbonarPasivo) window.myModalAbonarPasivo.hide();
    
    renderPasivos();
    renderFin();
    
    var bCaja = document.getElementById('bal-caja');
    if(bCaja && window.D.metricas) bCaja.innerText = window.COP.format(window.D.metricas.saldo||0);
    
    if(window.showToast) window.showToast("Pago de obligación registrado", "success");
    
    window.callAPI('abonarPasivo', {idPasivo: id, monto: monto, acreedor: acreedorName})
        .then(r => {
            if(!r.exito) {
                // Rollback
                if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
                window.D.historial = snapHist;
                window.D.pasivos = snapPasivos;
                renderPasivos();
                renderFin();
                var bC = document.getElementById('bal-caja');
                if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
                alert("Error al registrar pago de pasivo: " + r.error);
            } else {
                if (window.loadData) window.loadData(true);
            }
            unlock();
        }).catch(e => {
            // Rollback
            if(window.D.metricas) window.D.metricas.saldo = snapSaldo;
            window.D.historial = snapHist;
            window.D.pasivos = snapPasivos;
            renderPasivos();
            renderFin();
            var bC = document.getElementById('bal-caja');
            if(bC && window.D.metricas) bC.innerText = window.COP.format(window.D.metricas.saldo||0);
            alert("Error de red.");
            unlock();
        });
}

function renderPed() { 
    var c = document.getElementById('ped-list'); 
    if(!c) return; 
    
    c.innerHTML = ''; 
    (window.D.ped || []).forEach(p => { 
        var isPend = p.estado === 'Pendiente'; 
        var badge = isPend ? `<span class="badge bg-warning text-dark">${p.estado}</span>` : `<span class="badge bg-success">${p.estado}</span>`; 
        var controls = `
        <div class="d-flex gap-2 mt-2">
            <button class="btn btn-sm btn-outline-secondary flex-fill" onclick='window.openEditPed(${JSON.stringify(p)})'>✏️</button>
            <button class="btn btn-sm btn-outline-danger flex-fill" onclick="window.delPed('${p.id}')">🗑️</button>
            ${isPend ? `<button class="btn btn-sm btn-outline-success flex-fill" onclick="window.comprarPedido('${p.id}', '${p.prod.replace(/'/g, "\\'")}')">✅</button>` : ''}
        </div>`; 
        
        c.innerHTML += `
        <div class="card-k border-start border-4 ${isPend ? 'border-warning' : 'border-success'}">
            <div class="d-flex justify-content-between">
                <div>
                    <strong>${p.prod}</strong><br>
                    <small class="text-muted">${p.prov || 'Sin Prov.'}</small>
                </div>
                <div class="text-end">
                    <small>${p.fecha}</small><br>${badge}
                </div>
            </div>
            ${p.notas ? `<div class="small text-muted mt-1 fst-italic">"${p.notas}"</div>` : ''}
            ${controls}
        </div>`; 
    }); 
}

function abrirModalPed() { 
    if(window.myModalPed) window.myModalPed.show(); 
}

function savePed() { 
    const unlock = window.lockBtn();

    var p = document.getElementById('pe-prod').value; 
    if(!p) { unlock(); return alert("Escribe un producto"); }
    
    var d = { 
        user: window.currentUserAlias, 
        prod: p, 
        prov: document.getElementById('pe-prov').value, 
        costoEst: document.getElementById('pe-costo').value, 
        notas: document.getElementById('pe-nota').value 
    }; 
    
    window.callAPI('guardarPedido', d).then(() => { 
        unlock();
        if(window.loadData) window.loadData(true); 
        if(window.myModalPed) window.myModalPed.hide();
    }).catch(e => unlock()); 
    
    if(window.showToast) window.showToast("Pedido guardado", "success"); 
    
    document.getElementById('pe-prod').value = '';
    document.getElementById('pe-prov').value = '';
    document.getElementById('pe-costo').value = '';
    document.getElementById('pe-nota').value = '';
}

function openEditPed(p) { 
    window.pedEditId = p.id; 
    document.getElementById('ed-ped-prod').value = p.prod; 
    document.getElementById('ed-ped-prov').value = p.prov; 
    document.getElementById('ed-ped-costo').value = p.costo; 
    document.getElementById('ed-ped-nota').value = p.notas; 
    
    if(window.myModalEditPed) window.myModalEditPed.show(); 
}

function guardarEdicionPed() { 
    const unlock = window.lockBtn();

    if(!window.pedEditId) { unlock(); return; }
    
    var d = { 
        id: window.pedEditId, 
        prod: document.getElementById('ed-ped-prod').value, 
        prov: document.getElementById('ed-ped-prov').value, 
        costoEst: document.getElementById('ed-ped-costo').value, 
        notas: document.getElementById('ed-ped-nota').value 
    }; 
    
    if(window.myModalEditPed) window.myModalEditPed.hide(); 
    if(window.showToast) window.showToast("Editando pedido...", "info"); 
    
    window.callAPI('editarPedido', d).then(r => { 
        unlock();
        if(r.exito) {
            if(window.loadData) window.loadData(true); 
        } else { 
            alert(r.error); 
        } 
    }).catch(e => unlock()); 
}

function delPed(id) { 
    Swal.fire({ 
        title: '¿Eliminar Pedido?', 
        text: "Justifica por qué lo vas a eliminar (Ej: Ya no se necesita):", 
        input: 'text',
        icon: 'warning', 
        showCancelButton: true, 
        confirmButtonColor: '#d33', 
        confirmButtonText: 'Sí, eliminar',
        preConfirm: (justificacion) => {
            if (!justificacion || justificacion.length < 4) {
                Swal.showValidationMessage('⚠️ Escribe una justificación válida');
            }
            return justificacion;
        }
    }).then((result) => { 
        if (result.isConfirmed) { 
            Swal.showLoading();
            if(window.showToast) window.showToast("Eliminando...", "info"); 
            window.callAPI('eliminarPedido', {id: id, justificacion: result.value}).then(r => { 
                Swal.close();
                if(r.exito) {
                    if(window.loadData) window.loadData(true); 
                } else { 
                    alert(r.error); 
                } 
            }); 
        } 
    }); 
}

function comprarPedido(id, nombreProd) { 
    Swal.fire({ 
        title: 'Confirmar Compra', 
        text: `¿Ya compraste "${nombreProd}"? Ingresa el costo REAL final.`, 
        input: 'number', 
        inputLabel: 'Costo Real de Compra', 
        inputPlaceholder: 'Ej: 50000', 
        showCancelButton: true, 
        confirmButtonText: 'Sí, Registrar Gasto e Inventario', 
        cancelButtonText: 'Cancelar', 
        inputValidator: (value) => { 
            if (!value || value <= 0) return 'Debes ingresar un costo válido.'; 
        } 
    }).then((result) => { 
        if (result.isConfirmed) { 
            Swal.showLoading();
            if(window.showToast) window.showToast("Procesando compra...", "info"); 
            window.callAPI('procesarCompraPedido', { idPedido: id, costoReal: result.value }).then(r => { 
                Swal.close();
                if(r.exito) { 
                    Swal.fire('¡Éxito!', 'Gasto registrado e inventario actualizado.', 'success').then(() => { 
                        if(window.loadData) window.loadData(true); 
                    }); 
                } else { 
                    alert(r.error); 
                } 
            }); 
        } 
    }); 
}

function abrirRadiografia(idVenta) {
    var v = window.D.deudores.find(x => x.idVenta === idVenta) || window.D.ultimasVentas.find(x => x.id === idVenta);

    if(!v) return alert("Detalle no disponible en memoria rápida.");

    var safeNum = function(val) {
        if (val === undefined || val === null || val === '') return 0;
        var parsed = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
        return isNaN(parsed) ? 0 : parsed;
    };

    document.getElementById('rad-id').innerText      = v.idVenta || v.id;
    document.getElementById('rad-fecha').innerText   = v.fechaStr || "Sin fecha";
    document.getElementById('rad-cliente').innerText = v.cliente  || "Cliente";
    document.getElementById('rad-prod').innerText    = v.producto || "Producto";

    document.getElementById('rad-total').innerText    = window.COP.format(safeNum(v.total));
    document.getElementById('rad-metodo').innerText   = (v.metodo || "Crédito").toUpperCase();
    document.getElementById('rad-costo').innerText    = window.COP.format(safeNum(v.costo));
    document.getElementById('rad-ganancia').innerText = window.COP.format(safeNum(v.ganancia));

    // ── Frecuencia pactada (Mensual/Quincenal) ──────────────────────
    var elFrec = document.getElementById('rad-frecuencia');
    if (elFrec) {
        if (v.metodo === 'Crédito' && v.frecuencia) {
            elFrec.innerText = v.frecuencia;
            elFrec.style.display = 'inline-block';
        } else {
            elFrec.style.display = 'none';
        }
    }
    // ─────────────────────────────────────────────────────────────────

    // ── Historial de cuotas/abonos ya pagados de esta venta ─────────
    // FIX 2026-09-25: si se abre la Radiografía de un cliente y luego,
    // antes de que responda el servidor, se abre la de OTRO cliente, la
    // respuesta vieja podía llegar tarde y pisar la lista que ya se estaba
    // mostrando — apareciendo abonos de una venta distinta a la que se
    // tiene abierta en pantalla. window.radiografiaVentaActual_ marca cuál
    // es la venta realmente abierta AHORA; si la respuesta llega para una
    // venta que ya no es la que está en pantalla, se descarta.
    var idVentaSolicitada = v.idVenta || v.id;
    window.radiografiaVentaActual_ = idVentaSolicitada;

    var elPagos = document.getElementById('rad-pagos-lista');
    if (elPagos) {
        elPagos.innerHTML = '<span class="text-muted">Cargando...</span>';
        window.callAPI('obtenerAbonosVenta', { idVenta: idVentaSolicitada }).then(function (r) {
            if (window.radiografiaVentaActual_ !== idVentaSolicitada) return; // ya se abrió otra venta, esta respuesta es vieja
            if (!r.exito || !r.pagos || r.pagos.length === 0) {
                elPagos.innerHTML = '<span class="text-muted">Sin pagos registrados todavía.</span>';
                return;
            }
            elPagos.innerHTML = r.pagos.map(function (p) {
                var etiqueta = p.esInicial ? 'Inicial' : 'Cuota';
                return '<div class="d-flex justify-content-between border-bottom py-1">' +
                    '<span>' + p.fechaStr + ' <span class="badge bg-light text-dark border">' + etiqueta + '</span></span>' +
                    '<strong>' + window.COP.format(p.monto) + '</strong>' +
                    '</div>';
            }).join('');
        }).catch(function () {
            if (window.radiografiaVentaActual_ !== idVentaSolicitada) return;
            elPagos.innerHTML = '<span class="text-muted">No se pudo cargar (sin conexión).</span>';
        });
    }
    // ─────────────────────────────────────────────────────────────────

    document.querySelectorAll('.rad-secret').forEach(e => e.classList.remove('revealed'));
    document.getElementById('rad-vendedor').innerText = v.vendedor || "Sistema";

    // ── IMEI ─────────────────────────────────────────────────────
    var imeiRow = document.getElementById('rad-imei-row');
    var imeiEl  = document.getElementById('rad-imei');
    if (imeiEl) {
        if (v.imei && String(v.imei).trim() !== "") {
            imeiEl.innerText = String(v.imei).trim();
            if (imeiRow) imeiRow.style.display = 'flex';
        } else {
            if (imeiRow) imeiRow.style.display = 'none';
        }
    }
    // ─────────────────────────────────────────────────────────────

    var boxDeuda = document.getElementById('box-deuda');
    if (v.estado === 'Pagado') {
        boxDeuda.style.borderColor = '#2ecc71';
        document.getElementById('rad-saldo').innerText   = 'PAZ Y SALVO';
        document.getElementById('rad-saldo').className   = 'rad-val text-success';
        document.getElementById('rad-plan').innerText    = `Inicial: ${window.COP.format(safeNum(v.inicial))}`;
    } else {
        boxDeuda.style.borderColor = '#e74c3c';
        document.getElementById('rad-saldo').innerText   = window.COP.format(safeNum(v.saldo));
        document.getElementById('rad-saldo').className   = 'rad-val text-danger';

        var cuotas   = parseInt(v.cuotas) || 1;
        var valCuota = safeNum(v.valCuota);

        var ultimaCuota = window.calcUltimaCuota(safeNum(v.total), safeNum(v.inicial), valCuota, cuotas);

        var cuotaTxt = "";
        if (cuotas > 1) {
            if (Math.abs(ultimaCuota - valCuota) > 1 && ultimaCuota > 0) {
                cuotaTxt = `${cuotas - 1} de ${window.COP.format(valCuota)} y 1 de ${window.COP.format(ultimaCuota)}`;
            } else {
                cuotaTxt = `${cuotas} cuotas de ${window.COP.format(valCuota)}`;
            }
        } else {
            cuotaTxt = `Pago único pendiente`;
        }

        document.getElementById('rad-plan').innerText = `Inicial: ${window.COP.format(safeNum(v.inicial))} | ${cuotaTxt}`;
    }

    if(window.myModalRadiografia) window.myModalRadiografia.show();
}

function revelarSecretos() {
    document.querySelectorAll('.rad-secret').forEach(e => e.classList.toggle('revealed'));
}

function anularVentaDesdeRadiografia() {
    var idVenta = document.getElementById('rad-id').innerText;
    var cliente = document.getElementById('rad-cliente').innerText;
    
    if (!idVenta || idVenta === "VEN-0000") return;
    
    if (window.myModalRadiografia) window.myModalRadiografia.hide();
    
    Swal.fire({
        title: '⚠️ ANULAR VENTA',
        text: `Estás a punto de anular permanentemente la venta de ${cliente}. Todo el dinero pagado se registrará como un Egreso por Devolución para mantener la contabilidad exacta.\n\nEscribe el motivo de la anulación:`,
        input: 'text',
        icon: 'error',
        inputPlaceholder: 'Ej: El cliente devolvió el producto, Error de facturación...',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Sí, Anular Venta',
        cancelButtonText: 'Cancelar',
        preConfirm: (justificacion) => {
            if (!justificacion || justificacion.length < 5) {
                Swal.showValidationMessage('Debes ingresar una justificación válida (Mín. 5 caracteres)');
            }
            return justificacion;
        }
    }).then((result) => {
        if (result.isConfirmed) {
            Swal.showLoading();
            var d = {
                idVenta: idVenta,
                justificacion: result.value,
                aliasOperador: window.currentUserAlias || "Sistema"
            };
            
            window.callAPI('anularVentaTransaccional', d).then(r => {
                Swal.close();
                if (r.exito) {
                    Swal.fire(
                        'Venta Anulada',
                        `Se ha anulado la transacción con éxito. Se generó un egreso por devolución de ${window.COP.format(r.devolucion)}.`,
                        'success'
                    ).then(() => {
                        if (window.loadData) window.loadData(true);
                    });
                } else {
                    Swal.fire('Error', r.error, 'error');
                    if (window.myModalRadiografia) window.myModalRadiografia.show();
                }
            });
        } else {
            if (window.myModalRadiografia) window.myModalRadiografia.show();
        }
    });
}

function abrirModalCRM() {
    var modalEl = document.getElementById('modalCRM');
    if (!modalEl) {
        var modalHtml = `
        <div class="modal fade" id="modalCRM" tabindex="-1">
            <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
                <div class="modal-content border-0 shadow" style="background:#f8f9fa;">
                    <div class="modal-header bg-dark text-white border-0">
                        <h5 class="modal-title"><i class="fas fa-robot text-warning"></i> Seguimiento CRM</h5>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal"></button>
                    </div>
                    
                    <div class="bg-light p-2 border-bottom">
                        <ul class="nav nav-pills nav-fill mb-0" id="crm-tabs" style="font-size:0.9rem;">
                            <li class="nav-item"><a class="nav-link active fw-bold" href="#" onclick="window.renderCRM()">Hoy (15 Días)</a></li>
                            <li class="nav-item"><a class="nav-link fw-bold" href="#" onclick="window.mostrarBuscadorCRM()">Búsqueda Histórica</a></li>
                        </ul>
                    </div>
                    
                    <div id="crm-search-box" style="display:none;" class="p-3 bg-white border-bottom">
                        <div class="row g-2 align-items-end">
                            <div class="col-5">
                                <label class="small fw-bold text-muted">Desde (Días atrás)</label>
                                <input type="number" id="crm-dias-min" class="form-control" value="16">
                            </div>
                            <div class="col-5">
                                <label class="small fw-bold text-muted">Hasta (Días atrás)</label>
                                <input type="number" id="crm-dias-max" class="form-control" value="60">
                            </div>
                            <div class="col-2">
                                <button class="btn btn-primary w-100 fw-bold" onclick="window.buscarHistorialCRM()"><i class="fas fa-search"></i></button>
                            </div>
                        </div>
                    </div>

                    <div class="modal-body p-0">
                        <div id="crm-loader" class="text-center p-5">
                            <div class="spinner-border text-primary" role="status"></div>
                            <div class="mt-2 text-muted fw-bold">Cargando clientes...</div>
                        </div>
                        <div id="crm-list" class="p-3" style="display:none; max-height: 60vh; overflow-y: auto;">
                            </div>
                    </div>
                </div>
            </div>
        </div>`;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        modalEl = document.getElementById('modalCRM');
    }
    
    var modal = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
    modal.show();
    renderCRM();
}

function mostrarBuscadorCRM() {
    document.getElementById('crm-search-box').style.display = 'block';
    document.getElementById('crm-list').innerHTML = '<div class="text-center p-4 text-muted"><i class="fas fa-search fs-1 mb-2 opacity-50"></i><br>Ajusta el rango de días y presiona buscar para cargar ventas antiguas no contactadas.</div>';
    document.getElementById('crm-list').style.display = 'block';
    document.getElementById('crm-loader').style.display = 'none';
    
    var tabs = document.querySelectorAll('#crm-tabs .nav-link');
    if(tabs.length > 0) {
        tabs.forEach(el => el.classList.remove('active'));
        tabs[1].classList.add('active');
    }
}

function buscarHistorialCRM() {
    var min = parseInt(document.getElementById('crm-dias-min').value) || 16;
    var max = parseInt(document.getElementById('crm-dias-max').value) || 60;
    
    document.getElementById('crm-loader').style.display = 'block';
    document.getElementById('crm-list').style.display = 'none';

    window.callAPI('obtenerHistorialCRM', { diasMin: min, diasMax: max }).then(r => {
        document.getElementById('crm-loader').style.display = 'none';
        document.getElementById('crm-list').style.display = 'block';
        if (r.exito) {
            renderizarTarjetasCRM(r.datos);
        } else {
            document.getElementById('crm-list').innerHTML = `<div class="alert alert-danger">Error al cargar el historial.</div>`;
        }
    }).catch(e => {
        document.getElementById('crm-loader').style.display = 'none';
        document.getElementById('crm-list').innerHTML = `<div class="alert alert-danger">Error de conexión.</div>`;
        document.getElementById('crm-list').style.display = 'block';
    });
}

function renderCRM() {
    var searchBox = document.getElementById('crm-search-box');
    if(searchBox) searchBox.style.display = 'none';
    
    var tabs = document.querySelectorAll('#crm-tabs .nav-link');
    if(tabs.length > 0) {
        tabs.forEach(el => el.classList.remove('active'));
        tabs[0].classList.add('active');
    }

    document.getElementById('crm-loader').style.display = 'block';
    document.getElementById('crm-list').style.display = 'none';

    window.callAPI('obtenerClientesCRM').then(r => {
        document.getElementById('crm-loader').style.display = 'none';
        document.getElementById('crm-list').style.display = 'block';
        if (r.exito) {
            renderizarTarjetasCRM(r.datos);
        } else {
            document.getElementById('crm-list').innerHTML = `<div class="alert alert-danger">Error al cargar clientes de hoy.</div>`;
        }
    }).catch(e => {
        document.getElementById('crm-loader').style.display = 'none';
        document.getElementById('crm-list').innerHTML = `<div class="alert alert-danger">Error de conexión.</div>`;
        document.getElementById('crm-list').style.display = 'block';
    });
}

function renderizarTarjetasCRM(datos) {
    var crmList = document.getElementById('crm-list');
    crmList.innerHTML = '';
    
    if (!datos || datos.length === 0) {
        crmList.innerHTML = `<div class="text-center text-muted p-5">
                                <i class="fas fa-check-circle" style="font-size: 3rem; color: #2ecc71;"></i>
                                <h5 class="mt-3">¡Todo al día!</h5>
                                <p>No hay clientes pendientes de seguimiento en este rango.</p>
                             </div>`;
        return;
    }

    window.CLIENTES_CRM_PENDIENTES = datos;

    datos.forEach((cli, index) => {
        var telAlerta = cli.telefono ? `<small class="text-muted"><i class="fas fa-phone"></i> ${cli.telefono}</small>` : `<small class="text-danger fw-bold"><i class="fas fa-exclamation-triangle"></i> Sin teléfono guardado</small>`;
        var saludoBase = `¡Hola ${cli.cliente.split(' ')[0]}!`;

        crmList.innerHTML += `
        <div class="card border-0 shadow-sm mb-3">
            <div class="card-body">
                <div class="d-flex justify-content-between align-items-start mb-2">
                    <div>
                        <h6 class="card-title fw-bold text-primary mb-0">${cli.cliente}</h6>
                        <small class="text-muted d-block">Compró: <strong>${cli.producto}</strong> (${cli.dias} días atrás)</small>
                        ${telAlerta}
                    </div>
                </div>
                
                <div class="mt-3">
                    <label class="form-label small fw-bold text-secondary mb-1">Personaliza el saludo:</label>
                    <input type="text" class="form-control form-control-sm border-primary" id="crm-saludo-${index}" value="${saludoBase}" style="background-color: #f0f8ff;">
                </div>
                
                <div class="mt-3 text-end border-top pt-2">
                    <button class="btn btn-sm btn-success fw-bold px-4" onclick="window.enviarSeguimientoWA(${index}, this)">
                        <i class="fab fa-whatsapp"></i> Enviar Mensaje
                    </button>
                </div>
            </div>
        </div>`;
    });
}

function enviarSeguimientoWA(index, btnEl) {
    var cli = window.CLIENTES_CRM_PENDIENTES[index];
    if(!cli) return;

    var saludoCustom = document.getElementById(`crm-saludo-${index}`).value || `¡Hola!`;
    var enlaceEncuesta = "https://docs.google.com/forms/d/e/1FAIpQLScQ4Of-FuvfrXiYP9MkfwljUi98LwmDocz8E7aR6vN-9gibiQ/viewform";
    var web = "www.kishopsas.com";

    var msg = `${saludoCustom} 👋\n\n`;
    msg += `Hace unos días recibiste tu *${cli.producto}*. Queremos saber cómo te ha ido y asegurarnos de que todo esté perfecto.\n\n`;
    msg += `Tu opinión nos ayuda a atenderte mejor. ¿Nos regalas 1 minuto para calificarnos de forma amigable y anónima? 🌟\n`;
    msg += `👉 ${enlaceEncuesta}\n\n`;
    msg += `P.D. Descubre más tecnología y ofertas en nuestra tienda oficial: ${web} 💻\n\n`;
    msg += `¡Siempre es un placer atenderte! 👑`;

    var urlWa = "";
    if (cli.telefono) {
        var num = cli.telefono.replace(/\D/g, ''); 
        if (!num.startsWith('57')) num = '57' + num; 
        urlWa = `https://wa.me/${num}?text=` + encodeURIComponent(msg);
    } else {
        urlWa = `https://wa.me/?text=` + encodeURIComponent(msg);
    }

    window.open(urlWa, '_blank');

    if(btnEl) {
        btnEl.disabled = true;
        btnEl.innerHTML = "Marcando como contactado...";
    }

    window.callAPI('marcarCRMContactado', { idVenta: cli.idVenta }).then(r => {
        if(r.exito) {
            if(window.showToast) window.showToast("Cliente retirado de la lista", "success");
            var isHist = document.getElementById('crm-search-box').style.display === 'block';
            if (isHist) {
                window.buscarHistorialCRM();
            } else {
                window.renderCRM();
            }
        }
    });
}

function verBancos() {
    const datosBanco = `🏦 Banco: Bancolombia\n💳 Tipo de cuenta: Ahorro\n🔢 No Cuenta: 767-000051-31\n🔢 Llave: 0090894825\n👤 Titular: KINGS SHOP SAS\n📄 NIT: 901866162-1`;

    // Antes había un solo mensaje ("...para procesar tu pedido...") que solo
    // tenía sentido para una compra nueva. Se usaba también al pedir abonos
    // de cuotas ya existentes, donde esa frase no aplica — de ahí la
    // confusión reportada. Ahora se elige explícitamente el contexto.
    const msgPagoInicial = `👑 ¡Hola! Gracias por elegir KINGS SHOP SAS 🛒\n\nPara procesar tu pedido, por favor realiza el pago mediante transferencia. Aquí tienes nuestros datos bancarios:\n\n${datosBanco}\n\n📲 Importante: Una vez realizada la transacción, por favor envíanos una foto o captura del comprobante por este chat. Esto nos permite verificar el pago y programar tu envío de inmediato. 📦🚀\n\nQuedamos atentos a tu confirmación. ¡Gracias por tu confianza! 🤝`;

    const msgAbono = `👑 KINGS SHOP SAS 🛒\n\nAquí tienes nuestros datos bancarios para realizar tu abono:\n\n${datosBanco}\n\n📲 Importante: Una vez realizada la transacción, por favor envíanos una foto o captura del comprobante por este chat para registrar tu abono. 📦\n\n¡Gracias por tu confianza! 🤝`;

    Swal.fire({
        title: 'Copiar Datos de Pago',
        text: '¿Este mensaje es para un pago inicial (pedido nuevo) o para un abono de una cuota existente?',
        icon: 'question',
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: '🆕 Pago Inicial',
        denyButtonText: '💳 Abono',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        var msg = null;
        if (result.isConfirmed) msg = msgPagoInicial;
        else if (result.isDenied) msg = msgAbono;
        if (!msg) return;

        navigator.clipboard.writeText(msg).then(() => {
            if(window.showToast) window.showToast("Datos de pago copiados al portapapeles", "success");
        });
    });
}

// Exportaciones Globales
window.renderFin = renderFin;
window.abrirEditMov = abrirEditMov;
window.guardarEdicionMovimiento = guardarEdicionMovimiento;
window.doIngresoExtra = doIngresoExtra;
window.doGasto = doGasto;
window.updateGastosSelect = updateGastosSelect;
window.verificarBanco = verificarBanco;
window.renderCartera = renderCartera;
window.notificarCobroWA = notificarCobroWA;
window.solicitarAbonoWA = solicitarAbonoWA;
window.compartirBalanceWA = compartirBalanceWA;
window.abrirModalRefinanciar = abrirModalRefinanciar;
window.calcRefinanciamiento = calcRefinanciamiento;
window.procesarRefinanciamiento = procesarRefinanciamiento;
window.castigarDeuda = castigarDeuda;
window.doAbono = doAbono;
window.renderPasivos = renderPasivos;
window.abrirModalPasivos = abrirModalPasivos;
window.seleccionarPasivo = seleccionarPasivo;
window.doAbonoPasivo = doAbonoPasivo;
window.renderPed = renderPed;
window.abrirModalPed = abrirModalPed;
window.savePed = savePed;
window.openEditPed = openEditPed;
window.guardarEdicionPed = guardarEdicionPed;
window.delPed = delPed;
window.comprarPedido = comprarPedido;
window.abrirRadiografia = abrirRadiografia;
window.revelarSecretos = revelarSecretos;
window.anularVentaDesdeRadiografia = anularVentaDesdeRadiografia;
window.abrirModalCRM = abrirModalCRM;
window.renderCRM = renderCRM;
window.mostrarBuscadorCRM = mostrarBuscadorCRM;
window.buscarHistorialCRM = buscarHistorialCRM;
window.renderizarTarjetasCRM = renderizarTarjetasCRM;
window.enviarSeguimientoWA = enviarSeguimientoWA;
window.verBancos = verBancos;
