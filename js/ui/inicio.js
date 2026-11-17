/* ARCHIVO: js/ui/inicio.js — Pantalla "Inicio" (resumen del negocio). Solo LEE window.D (no escribe nada en el servidor). */

var esc_ = function (s) { return (window.escHtml ? window.escHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; })); };
var cop_ = function (n) { return window.COP ? window.COP.format(Number(n) || 0) : '$' + Math.round(Number(n) || 0).toLocaleString('es-CO'); };

/* Estado de cobro de una deuda según su fecha de próximo cobro (la misma que ya calcula el servidor):
   vencido (antes de hoy) · hoy · proximo (1 a 7 días) · pendiente (más de 7 días) · sinfecha. */
window.estadoCobroKS = function (d) {
    if (!d || !d.fechaLimiteRaw) return { clave: 'sinfecha', dias: null };
    var f = new Date(d.fechaLimiteRaw); f.setHours(0, 0, 0, 0);
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var dias = Math.round((f.getTime() - hoy.getTime()) / 86400000);
    if (dias < 0) return { clave: 'vencido', dias: dias };
    if (dias === 0) return { clave: 'hoy', dias: 0 };
    if (dias <= 7) return { clave: 'proximo', dias: dias };
    return { clave: 'pendiente', dias: dias };
};

/* Cuánto se le cobra hoy a ese cliente (misma regla que el mensaje de WhatsApp de cobro). */
window.cuotaACobrarKS = function (d) {
    if ((d.deudaInicial || 0) > 0) return d.deudaInicial;
    var val = parseFloat(d.valCuota) || 0;
    if (val <= 0) return d.saldo;
    var restantes = parseFloat((d.saldo / val).toFixed(1));
    return restantes <= 1 ? d.saldo : Math.min(val, d.saldo);
};

window.diasTxtKS = function (e) {
    if (e.dias == null) return 'sin fecha';
    if (e.dias < 0) return 'hace ' + Math.abs(e.dias) + (Math.abs(e.dias) === 1 ? ' día' : ' días');
    if (e.dias === 0) return 'hoy';
    if (e.dias === 1) return 'mañana';
    return 'en ' + e.dias + ' días';
};

window.chipCobroKS = function (e) {
    if (e.clave === 'vencido') return '<span class="chip chip-vencido">Vencido</span>';
    if (e.clave === 'hoy') return '<span class="chip chip-hoy">Hoy</span>';
    if (e.clave === 'proximo') return '<span class="chip chip-proximo">' + (e.dias === 1 ? 'Mañana' : 'En ' + e.dias + ' días') + '</span>';
    if (e.clave === 'pendiente') return '<span class="chip chip-pendiente">En ' + e.dias + ' días</span>';
    return '<span class="chip chip-neutro">Sin fecha</span>';
};

window.inicialesKS = function (nombre) {
    // solo letras y la inicial del nombre y del último apellido: 'Nelcy Arrieta (Michael)' -> 'NM' (antes salía 'N(')
    var p = String(nombre || '?').split(/\s+/).map(function (w) { return w.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, ''); }).filter(Boolean);
    if (!p.length) return '?';
    return ((p[0][0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};

/* Resumen de la cartera activa, reutilizado por Inicio y Cobranza. */
window.resumenCarteraKS = function () {
    var activos = (window.D && window.D.deudores ? window.D.deudores : []).filter(function (d) { return d.estado !== 'Castigado'; });
    var r = { activos: activos, total: 0, vencidos: [], hoy: [], proximos: [], pendientes: [], sinFecha: [], viejos: [] };
    activos.forEach(function (d) {
        r.total += d.saldo || 0;
        var e = window.estadoCobroKS(d); d._est = e;
        if (e.clave === 'vencido') { r.vencidos.push(d); if (e.dias < -30) r.viejos.push(d); }
        else if (e.clave === 'hoy') r.hoy.push(d);
        else if (e.clave === 'proximo') r.proximos.push(d);
        else if (e.clave === 'pendiente') r.pendientes.push(d);
        else r.sinFecha.push(d);
    });
    r.saldoVencido = r.vencidos.reduce(function (a, d) { return a + (d.saldo || 0); }, 0);
    return r;
};

window.irCobranzaKS = function (tab) {
    window.cobranzaTab = tab || 'todos';
    var btn = document.querySelector(".nav-btm .nav-btn[onclick*=\"'cartera'\"]");
    if (window.nav) window.nav('cartera', btn);
};
window.irVistaKS = function (vista) {
    var btn = document.querySelector(".nav-btm .nav-btn[onclick*=\"'" + vista + "'\"]");
    if (window.nav) window.nav(vista, btn);
};

window.renderInicio = function () {
    var cont = document.getElementById('inicio-cont');
    if (!cont) return;
    var D = window.D;
    if (!D || !D.metricas) { cont.innerHTML = '<div class="vacio-ks">Cargando datos…</div>'; return; }

    var c = window.resumenCarteraKS();
    var m = D.metricas || {};
    var cotizaciones = (D.cotizaciones || []).filter(function (x) { return x.estado !== 'Facturada'; });
    var sinPrecio = (D.inv || []).filter(function (p) { return !(Number(p.publico) > 0); });
    var pasivos = D.pasivos || [];
    var saldoPasivos = pasivos.reduce(function (a, p) { return a + (Number(p.saldo) || 0); }, 0);
    var faltantes = c.activos.filter(function (d) { return (d.deudaInicial || 0) > 0; });

    var sub = document.getElementById('inicio-sub');
    if (sub) sub.textContent = 'Información general de tu tienda y tus cobros';

    /* ── Indicadores ── */
    var kpis = '<div class="kpis">' +
        '<button type="button" class="kpi kpi-azul" onclick="window.irVistaKS(\'fin\')"><span class="kpi-ico"><i class="fas fa-chart-line"></i></span><span class="kpi-cuerpo"><span class="kpi-tit">Ventas del mes</span><span class="kpi-val">' + cop_(m.ventaMes) + '</span><span class="kpi-sub">Ganancia: ' + cop_(m.gananciaMes) + '</span></span></button>' +
        '<button type="button" class="kpi kpi-verde" onclick="window.irCobranzaKS(\'todos\')"><span class="kpi-ico"><i class="fas fa-wallet"></i></span><span class="kpi-cuerpo"><span class="kpi-tit">Por cobrar</span><span class="kpi-val">' + cop_(c.total) + '</span><span class="kpi-sub">' + c.activos.length + (c.activos.length === 1 ? ' venta con saldo' : ' ventas con saldo') + '</span></span></button>' +
        '<button type="button" class="kpi kpi-rojo" onclick="window.irCobranzaKS(\'vencidos\')"><span class="kpi-ico"><i class="fas fa-triangle-exclamation"></i></span><span class="kpi-cuerpo"><span class="kpi-tit">Vencidos</span><span class="kpi-val">' + c.vencidos.length + '</span><span class="kpi-sub">' + cop_(c.saldoVencido) + ' en saldo vencido</span></span></button>' +
        '<button type="button" class="kpi kpi-negro" onclick="window.irVistaKS(\'fin\')"><span class="kpi-ico"><i class="fas fa-vault"></i></span><span class="kpi-cuerpo"><span class="kpi-tit">Caja disponible</span><span class="kpi-val">' + cop_(m.saldo) + '</span><span class="kpi-sub">Flujo de caja del sistema</span></span></button>' +
        '</div>';

    /* ── Accesos rápidos ── */
    var atajos = '<div class="atajos-ks">' +
        '<button type="button" class="atajo-ks" onclick="window.irVistaKS(\'pos\')"><i class="fas fa-cash-register"></i><span>Nueva venta o cotización</span></button>' +
        '<button type="button" class="atajo-ks" onclick="window.irCobranzaKS(\'' + (c.vencidos.length ? 'vencidos' : 'todos') + '\')"><i class="fas fa-hand-holding-usd"></i><span>Cobrar y registrar abonos</span></button>' +
        '<button type="button" class="atajo-ks" onclick="window.abrirModalCotizaciones && window.abrirModalCotizaciones()"><i class="fas fa-folder-open"></i><span>Cotizaciones guardadas (' + cotizaciones.length + ')</span></button>' +
        '</div>';

    /* ── Cobros que requieren atención: vencidos primero (los más atrasados), luego hoy y próximos ── */
    var orden = c.activos.filter(function (d) { return d._est.clave !== 'sinfecha'; }).sort(function (a, b) { return a._est.dias - b._est.dias; }).slice(0, 7);
    var filas = orden.map(function (d) {
        return '<li><button type="button" class="fila-cobro" onclick="window.abrirRadiografia(\'' + esc_(d.idVenta) + '\')">' +
            '<span class="avatar-ks">' + esc_(window.inicialesKS(d.cliente)) + '</span>' +
            '<span class="datos"><strong>' + esc_(d.cliente) + '</strong><small>' + esc_(d.producto) + '</small><small>' + cop_(window.cuotaACobrarKS(d)) + ' · ' + window.diasTxtKS(d._est) + '</small></span>' +
            window.chipCobroKS(d._est) + '</button></li>';
    }).join('');
    var cobros = '<section class="panel-ks sin-pad"><div class="panel-cab"><h2><i class="fas fa-calendar-check"></i> Cobros que requieren atención</h2>' +
        '<button type="button" class="enlace-ks" onclick="window.irCobranzaKS(\'todos\')">Ver cobranza <i class="fas fa-arrow-right"></i></button></div>' +
        (filas ? '<ul class="lista-cobros">' + filas + '</ul>' : '<div class="vacio-ks">No hay cobros pendientes. 👏</div>') + '</section>';

    /* ── Actividad reciente (últimos movimientos de caja) ── */
    var hist = (D.historial || []).filter(function (h) { return String(h.desc || '').indexOf('[ANULADO]') !== 0; }).slice(0, 8);
    var act = hist.map(function (h) {
        var tipo = String(h.tipo || '').toLowerCase();
        var entra = tipo.indexOf('ingreso') >= 0 || tipo.indexOf('abono') >= 0 || tipo === 'entrada';
        var sale = tipo.indexOf('egreso') >= 0 || tipo.indexOf('gasto') >= 0 || tipo === 'salida';
        return '<li><span class="punto ' + (entra ? 'punto-verde' : sale ? 'punto-rojo' : 'punto-gris') + '"></span><span class="txt" title="' + esc_(h.desc) + '">' + esc_(h.desc) + '</span>' +
            '<span class="monto ' + (entra ? 'text-success' : sale ? 'text-danger' : '') + '">' + (entra ? '+' : sale ? '−' : '') + cop_(h.monto) + '</span><span class="fecha">' + esc_(h.fecha) + '</span></li>';
    }).join('');
    var actividad = '<section class="panel-ks"><div class="panel-cab"><h2><i class="fas fa-bolt"></i> Movimientos recientes de caja</h2><button type="button" class="enlace-ks" onclick="window.irVistaKS(\'fin\')">Ver todos <i class="fas fa-arrow-right"></i></button></div>' +
        (act ? '<ul class="actividad-ks">' + act + '</ul>' : '<div class="vacio-ks">Aún no hay movimientos.</div>') + '</section>';

    /* ── Alertas importantes ── */
    var al = [];
    var btnAlerta = function (cls, ico, html, onclick) { return '<li><button type="button" class="alerta-ks alerta-' + cls + '" onclick="' + onclick + '"><i class="fas ' + ico + '"></i><span>' + html + '</span></button></li>'; };
    if (c.vencidos.length) al.push(btnAlerta('rojo', 'fa-triangle-exclamation', '<strong>' + c.vencidos.length + (c.vencidos.length === 1 ? ' cobro vencido' : ' cobros vencidos') + '</strong> por ' + cop_(c.saldoVencido) + ' en saldo.', "window.irCobranzaKS('vencidos')"));
    if (c.viejos.length) al.push(btnAlerta('rojo', 'fa-clock', '<strong>' + c.viejos.length + (c.viejos.length === 1 ? ' venta' : ' ventas') + '</strong> con más de 30 días de atraso.', "window.irCobranzaKS('vencidos')"));
    if (c.hoy.length) al.push(btnAlerta('azul', 'fa-calendar-day', '<strong>' + c.hoy.length + (c.hoy.length === 1 ? ' cobro' : ' cobros') + '</strong> para hoy.', "window.irCobranzaKS('hoy')"));
    if (faltantes.length) al.push(btnAlerta('ambar', 'fa-circle-exclamation', '<strong>' + faltantes.length + '</strong> con faltante de cuota inicial.', "window.irCobranzaKS('todos')"));
    if (saldoPasivos > 0) al.push(btnAlerta('gris', 'fa-file-invoice-dollar', 'Obligaciones por pagar: <strong>' + cop_(saldoPasivos) + '</strong> (' + pasivos.length + ').', "window.irVistaKS('fin')"));
    if (sinPrecio.length) al.push(btnAlerta('ambar', 'fa-tag', '<strong>' + sinPrecio.length + ' productos</strong> sin precio de venta.', "window.irVistaKS('inv')"));
    if (!al.length) al.push(btnAlerta('verde', 'fa-circle-check', '<strong>Todo al día.</strong> No hay cobros vencidos ni pendientes de atención.', "window.irCobranzaKS('todos')"));
    var alertas = '<section class="panel-ks"><div class="panel-cab"><h2><i class="fas fa-bell"></i> Alertas importantes</h2></div><ul class="alertas-ks">' + al.join('') + '</ul></section>';

    /* ── Últimas ventas ── */
    var ult = (D.ultimasVentas || []).slice(0, 6).map(function (v) {
        return '<li><span class="punto punto-azul"></span><span class="txt" title="' + esc_(v.desc) + '">' + esc_(v.desc) + '</span></li>';
    }).join('');
    var ventas = '<section class="panel-ks"><div class="panel-cab"><h2><i class="fas fa-bag-shopping"></i> Últimas ventas</h2></div>' +
        (ult ? '<ul class="actividad-ks">' + ult + '</ul>' : '<div class="vacio-ks">Aún no hay ventas.</div>') + '</section>';

    cont.innerHTML = kpis + atajos + '<div class="inicio-grid"><div class="inicio-col">' + cobros + actividad + '</div><div class="inicio-col">' + alertas + ventas + '</div></div>';
};

window.addEventListener('DOMContentLoaded', function () { if (window.renderInicio && window.D) window.renderInicio(); });
