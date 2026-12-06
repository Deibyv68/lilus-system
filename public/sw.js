// Service Worker de LILUS.
//
// Hace dos cosas:
//
//   1. Cumplir el requisito de Chrome para ofrecer "Instalar app".
//   2. Recibir los avisos push y mostrarlos, incluso con la app cerrada.
//
// NO cachea nada. La app necesita conexión para servir de algo —los datos
// del panel cambian todo el tiempo— y un cache offline solo lograría
// mostrar pedidos viejos como si fueran los de ahora.

const SW_VERSION = "lilus-v3-acciones";

self.addEventListener("install", () => {
  // Activa el nuevo SW inmediatamente sin esperar a que se cierren las pestañas.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Toma control de las páginas ya abiertas.
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // No interceptamos nada — todas las requests van directo a la red.
});

// ─────────────────────────────────────────────────────────────
// Avisos push
// ─────────────────────────────────────────────────────────────

self.addEventListener("push", (event) => {
  // Si el aviso llega sin datos o con basura, igual se muestra algo: una
  // notificación vacía se ve peor que una genérica, y el navegador exige
  // que mostremos alguna o registra un fallo contra el sitio.
  let datos = {};
  try {
    datos = event.data ? event.data.json() : {};
  } catch {
    datos = {};
  }

  const titulo = datos.titulo || "LILUS";
  const opciones = {
    body: datos.cuerpo || "Hay novedades en el panel.",
    icon: "/brand/lilus-logo.png",
    badge: "/brand/lilus-logo.png",
    // Agrupa: dos avisos del mismo grupo se reemplazan en vez de apilarse.
    tag: datos.grupo || "lilus",
    renotify: true,
    // En Android hace vibrar aunque el teléfono esté en silencio visual.
    vibrate: [200, 100, 200],
    /*
      Los botones de la notificación, cuando el que la mandó puso alguno.

      Android enseña dos como máximo. El servidor ya recorta a dos, pero
      el recorte se repite aquí: este archivo lo cachea el navegador y
      puede estar sirviendo a un servidor más nuevo que él.
    */
    actions: Array.isArray(datos.acciones)
      ? datos.acciones
          .slice(0, 2)
          .map((a) => ({ action: a.accion, title: a.titulo }))
      : undefined,
    /*
      `extra` es lo que hace falta para actuar sin abrir el panel: la
      dirección de WhatsApp ya armada y la ruta a la que apuntar que el
      mensaje salió. Viaja dentro de la carga cifrada del push.
    */
    data: {
      url: datos.url || "/sistema/pedidos",
      extra: datos.extra || null,
    },
  };

  event.waitUntil(self.registration.showNotification(titulo, opciones));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const datos = event.notification.data || {};
  const extra = datos.extra || null;

  /*
    El botón de WhatsApp: de la pantalla de bloqueo al chat, un toque.

    ── Por qué aquí y no en una pantalla ──

    Porque `navigator.share` —el menú de compartir de Android— no existe
    en un trabajador de servicio, y tampoco se puede llamar desde una
    página recién abierta: Android solo abre ese menú si la llamada
    cuelga de un dedo sobre una página que ya estaba ahí. O sea que
    «tocar el aviso y que salga el menú de compartir» no se puede hacer,
    por mucho que sea lo que uno espera.

    Lo que sí se puede es abrir una dirección. Y para el caso de todos
    los días —hay número guardado y el mensaje va por WhatsApp— una
    dirección de `wa.me` es mejor que el menú: no hay que elegir app ni
    buscar el contacto, Android abre WhatsApp directamente en el chat
    con el texto ya escrito.

    Quien quiera otra cosa —Instagram, un correo— toca el otro botón y
    llega a la pantalla, donde «Compartir…» sí cuelga de un dedo.
  */
  if (event.action === "whatsapp" && extra && extra.wa) {
    event.waitUntil(
      Promise.all([
        self.clients.openWindow(extra.wa),
        /*
          Y se apunta que salió, sin esperarlo ni dejar que un fallo
          estropee lo otro. Si esto no llega —el teléfono abre WhatsApp y
          pierde la red, por ejemplo— el recado se queda en «por mandar»,
          que es un error que se ve y se arregla a mano. Al revés —marcarlo
          y no abrir WhatsApp— sería un mensaje perdido en silencio.
        */
        extra.sacado
          ? fetch(extra.sacado, {
              method: "POST",
              credentials: "include",
            }).catch(() => {})
          : null,
      ])
    );
    return;
  }

  const destino = datos.url || "/sistema/pedidos";

  /*
    Si el panel ya está abierto en alguna ventana, se trae esa al frente
    en vez de abrir otra. Sin esto, cada aviso tocado deja una pestaña
    más de LILUS abierta y al final hay seis.
  */
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((ventanas) => {
        for (const v of ventanas) {
          if (v.url.includes("/sistema") && "focus" in v) {
            v.navigate(destino);
            return v.focus();
          }
        }
        return self.clients.openWindow(destino);
      })
  );
});

// Identificador para debug
self.addEventListener("message", (event) => {
  if (event.data === "version") {
    event.source?.postMessage(SW_VERSION);
  }
});
