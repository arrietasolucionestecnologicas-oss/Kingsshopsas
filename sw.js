/**
 * 👑 KINGSHOP SERVICE WORKER v109
 * CORRECCION 2026-10-25: numero de cuenta bancaria en "Copiar Datos" (verBancos) termina en 31, no en 51.
 * REGLA 2026-10-23: con frecuencia Quincenal el campo de plazo cuenta QUINCENAS (2 = dos cortes de 15 dias), ya no meses duplicados; el interes se calcula sobre el tiempo real (2 quincenas = 1 mes). El rotulo del campo cambia a "Quincenas".
 * AUDITORIA 2026-10-07: fin de la lluvia de avisos rojos - fallas de lectura (fotos, refrescos) ya no muestran aviso, avisos repetidos se deduplican (max 3 en pantalla), fotos salen de 3 en 3 en vez de 50 a la vez.
 * MEJORA 2026-09-25: tarjeta de Cobranza simplificada - menos botones sueltos, texto en vez de solo iconos, y un menu \"...\" para las opciones menos usadas (Solicitar Abono, Balance, Refinanciar, Castigar). Nuevo boton Abono para registrar un pago directo desde la tarjeta sin ir a Finanzas.
 * FIX 2026-09-25: compartirBalanceWA (boton Balance) filtraba abonos por nombre de cliente en el texto, no por ID exacto de venta - abonos de OTRO cliente con nombre parecido se colaban en el balance compartido, inflando la lista sin que coincidiera con el saldo real. Ahora filtra solo por ID exacto de la venta.
 * FIX 2026-09-25: Radiografia podia mostrar abonos de OTRA venta si se abria una radiografia y luego otra antes de que respondiera el servidor (condicion de carrera) - la respuesta vieja pisaba la lista de la venta que en realidad estaba en pantalla. Corregido descartando respuestas de una venta que ya no esta abierta.
 * FIX 2026-09-24: acciones de solo lectura (fotos, listados) ya no se guardan en la cola offline para reintentar para siempre - antes una foto que fallaba se quedaba pegada mostrando "Sincronizando X pendientes" cada vez que se abria la app. Se limpian tambien las que ya estaban atascadas de antes.
 * FIX URGENTE 2026-09-24: al bloque de limpieza de cache de fotos agregado antes le faltaba un punto y coma despues de renderData() - JS lo interpreto como una llamada, rompiendo TODO: window.onload nunca se registraba, la app se quedaba pegada en "Conectando..." para siempre. Corregido.
 * FIX 2026-09-24: obtenerFotoBase64 (traer una foto de producto) medido en 30s, tambien pasa a timeout largo (45s) - se abortaba justo antes de recibir la respuesta buena.
 * MEJORA 2026-09-24: fotos de producto ahora se comprimen a miniatura (max 500px) antes de cachear, y se limpia de una el cache viejo sin comprimir al abrir la app si pesa mas de 3MB.
 * FIX CRITICO 2026-09-24: cache de fotos sin limite llego a 19.8 MB y hacia fallar por cupo el guardado del dato real (0.6 MB). Guardar el dato real ya no depende de las fotos, y el cache de fotos ahora tiene techo.
 * FIX 2026-09-24: Inventario y Web mostraban los primeros 50 productos en
 * orden de hoja (mas viejos primero) - con 138+ productos, uno recien
 * creado quedaba fuera de ese corte y parecia no existir aunque SI estaba
 * bien guardado en la hoja. Ahora se muestran los mas nuevos primero.
 * FIX CRITICO 13 2026-09-24: reproducido en vivo — a veces Apps Script
 * entrega mal la respuesta de un POST y regresa el texto de estado de
 * doGet en vez del JSON real (SyntaxError al parsear). Llega RAPIDO, no es
 * una demora, y se resuelve solo casi siempre al reintentar de inmediato.
 * callAPI ahora reintenta hasta 2 veces sin que el usuario vea nada antes
 * de darlo por fallido.
 * MEJORA 2026-09-24: descripcion de producto al compartir por WhatsApp con
 * mejor formato de lectura (etiqueta en negrita + linea en blanco entre
 * cada especificacion, en vez de un bloque de texto denso y pegado).
 * GARANTIA 2026-09-24: si el refresco de fondo lleva mas de 30 min sin
 * exito, ahora aparece un banner rojo visible avisandolo (antes se quedaba
 * mostrando datos viejos en silencio, sin ningun aviso, como paso 8 dias en
 * el celular por una restriccion de bateria de Samsung). Ademas reintenta
 * sola cada 3 minutos en segundo plano.
 * AUDITORIA 2026-09-24: piso general de timeout subido de 15s a 30s (Apps
 * Script mide 40s+ a veces incluso en operaciones normales); PDF de
 * cotizacion e importacion masiva ahora en 45s (Drive + lotes); importacion
 * masiva protegida contra duplicados si un reintento la alcanza a repetir.
 * FIX CRÍTICO 12: obtenerDatosCompletos() (trae TODO el negocio) tenía el
 * mismo timeout corto de 15s que una escritura chica — medido en vivo,
 * a veces tarda mas de 40s sin que el servidor este fallando, solo lento.
 * Se abortaba solo y en una sesion sin cache previo (incognito, celular
 * nuevo) la app se quedaba sin nada que mostrar. Ahora tiene 45s, igual
 * que la subida de fotos.
 * FIX CRÍTICO 11: loadData(true) (refresco silencioso tras un abono/ingreso/
 * gasto ya confirmado) ya no pisa el estado correcto en memoria con la
 * caché vieja de localStorage cuando ese refresco topa con la falla
 * intermitente de Apps Script (devuelve una página de carga en vez del
 * JSON real). Antes eso hacía parecer que un pago o ingreso "no se había
 * guardado" aunque sí estaba a salvo en la hoja.
 * FIX CRÍTICO 9: utils.js añadido al caché
 * FIX BAJO 6   : install con Promise.allSettled (fallo parcial no bloquea)
 * FIX CRÍTICO 10: cache:'no-store' en el fetch de HTML/JS (ver abajo) — sin
 * esto, GitHub Pages manda Cache-Control: max-age=600 y el navegador podía
 * quedarse hasta 10 minutos sirviendo una versión vieja del código aunque
 * el Service Worker "intentara" traer la más reciente, obligando a
 * usuarios sin conocimiento técnico a borrar caché a mano para ver un
 * arreglo recién publicado. Recordar subir este número cada vez que se
 * publique un cambio, para que el propio Service Worker se reinstale.
 */
const CACHE_NAME = 'kingshop-v110-cache';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './js/app.js',
  './js/state.js',
  './js/api.js',
  './js/utils.js',          // ← FIX CRÍTICO 9
  './js/ui/pos.js',
  './js/ui/finance.js',
  './js/ui/inventory.js',
  './js/ui/inicio.js',
  './css/nuevo.css',
  './icon-192.png',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Montserrat:wght@300;500;700&display=swap',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.0/font/bootstrap-icons.css',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/sweetalert2@11'
];

// 1. INSTALACIÓN — fallo parcial no bloquea (FIX BAJO 6)
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url =>
          cache.add(url).catch(e => console.warn('[SW] Cache miss:', url, e.message))
        )
      );
    })
  );
});

// 2. ACTIVACIÓN — borrar cachés obsoletas
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.map(key => {
        if (key !== CACHE_NAME) {
          console.log('[SW] Borrando caché obsoleta:', key);
          return caches.delete(key);
        }
      }))
    ).then(() => self.clients.claim())
  );
});

// 3. INTERCEPTOR — Network First para JS/HTML, Cache First para assets
self.addEventListener('fetch', event => {
  if (event.request.url.includes('script.google.com')) return;
  if (event.request.mode === 'navigate' || event.request.url.includes('.js')) {
    // FIX CRÍTICO 10: cache:'no-store' obliga a ir siempre a la red real,
    // ignorando el caché HTTP del navegador (el de GitHub Pages, 10 min).
    // Sin esto, "traer lo más reciente" quedaba a medias: se saltaba el
    // caché del Service Worker pero no el del navegador, y una app recién
    // publicada podía tardar hasta 10 minutos en llegarle a cada usuario.
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() => caches.match(event.request))
    );
  } else {
    event.respondWith(
      caches.match(event.request).then(response => response || fetch(event.request))
    );
  }
});
