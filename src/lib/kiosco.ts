"use client";

import { useSyncExternalStore } from "react";

/**
 * ¿Estamos en la tablet del mostrador?
 *
 * ── Qué es el kiosco ──
 *
 * Un Chromium sobre Linux, a pantalla completa, arrancado con /sistema y
 * sin forma de salir de ahí. Es la tablet que está encendida todo el día
 * junto a la mesa de trabajo. No tiene WhatsApp, ni Instagram, ni el menú
 * de compartir de Android, ni servicio de push.
 *
 * ── Por qué una bandera y no una medida ──
 *
 * Porque las medidas se parecen y las capacidades no.
 *
 * `navigator.share` no sirve: en la tablet el lanzador lo deja definido
 * —apunta a un menú que no existe— así que preguntarle da «sí» y luego no
 * pasa nada. `pointer: coarse` tampoco: eso lo cumple cualquier tablet,
 * incluida una Android donde WhatsApp sí está instalado y donde abrirlo es
 * exactamente lo correcto. Y el ancho de pantalla no dice nada de si hay
 * apps detrás.
 *
 * Lo único que distingue de verdad a esta tablet es que no tiene a dónde
 * compartir, y eso no se puede medir desde la página. Así que lo declara
 * quien lo sabe: el lanzador del kiosco. Es el mismo trato que
 * `data-lilus-barra` para la barra de 28 px — el kiosco cuenta lo que no
 * se ve, y LILUS le cree.
 *
 * ── Las tres señales ──
 *
 * 1. `window.lilusKiosco === true`, que pone el lanzador antes de cargar.
 *    Es la oficial y la que hay que usar.
 *
 * 2. `<html data-lilus-barra>`, que el mismo lanzador ya pone para avisar
 *    de su barra de estado. Vale de respaldo porque sale del mismo sitio:
 *    si está, estamos en el kiosco. Existe para que el puente funcione
 *    aunque alguien toque el lanzador y se lleve por delante la bandera
 *    de arriba — un botón de WhatsApp que no lleva a ninguna parte es un
 *    fallo silencioso, y los silenciosos son los que duran meses.
 *
 * 3. `<html data-kiosco>`, el interruptor de mano. No lo pone nadie: está
 *    para poder probar en un escritorio sin tablet delante, igual que
 *    `data-tablet` para el modo tablet.
 *
 * ── Por qué useSyncExternalStore y no un useEffect ──
 *
 * El servidor no puede saber nada de esto: las tres señales solo existen
 * en el navegador. Así que el HTML sale siempre con «no» y el navegador
 * corrige al hidratar, que es justo para lo que está esta función: React
 * pinta la versión del servidor, compara con la del cliente y vuelve a
 * pintar sin quejarse de que no coincidan. Con un `useEffect` el
 * resultado sería el mismo, pero se parecería a un error de hidratación,
 * y dentro de un año alguien lo «arreglaría».
 */
declare global {
  interface Window {
    /** La pone el lanzador del kiosco. En cualquier otro navegador no existe. */
    lilusKiosco?: boolean;
  }
}

function enElNavegador(): boolean {
  if (typeof document === "undefined") return false;
  if (window.lilusKiosco === true) return true;
  const raiz = document.documentElement;
  return raiz.hasAttribute("data-lilus-barra") || raiz.hasAttribute("data-kiosco");
}

function enElServidor(): boolean {
  return false;
}

/*
  Se vigila el <html>.

  `window.lilusKiosco` no cambia nunca —la pone el lanzador antes de que
  exista la página— pero los dos atributos sí pueden aparecer después: el
  del kiosco porque lo escribe al arrancar y nadie promete en qué orden, y
  el de mano porque se escribe a propósito para probar. Sin esto, ponerlo
  no haría nada hasta recargar, y eso lo convierte en un interruptor que
  no se puede usar.

  Un observador sobre los atributos de un solo elemento no cuesta nada:
  se dispara cuando alguien toca el <html>, que en toda la vida de la
  página son dos o tres veces.
*/
function vigilarLaRaiz(avisar: () => void) {
  if (typeof document === "undefined") return () => {};
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-lilus-barra", "data-kiosco"],
  });
  return () => observador.disconnect();
}

export function useKiosco(): boolean {
  return useSyncExternalStore(vigilarLaRaiz, enElNavegador, enElServidor);
}
