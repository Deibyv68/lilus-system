/**
 * De dónde llegó un pedido.
 *
 * ── Por qué una lista y no un campo libre ──
 *
 * Porque escribiendo se escribe mal. En la base ya hay un pedido con
 * origen «whastaapp», que para cualquier cuenta, filtro o informe es un
 * canal distinto de «WhatsApp». No falla ruidosamente: reparte los
 * números entre dos columnas y nadie se entera hasta que no cuadran.
 *
 * ── Por qué sigue siendo texto en la base ──
 *
 * La columna `source` es texto y así se queda. Volverla un enum obligaría
 * a una migración cada vez que aparezca un canal nuevo, y a decidir qué
 * hacer con los pedidos viejos que ya tienen valores de fuera de la
 * lista. La lista guía lo que se escribe de ahora en adelante; lo que ya
 * está guardado se sigue leyendo igual.
 */

/** Lo que pone la tienda pública sola. No se ofrece a mano. */
export const ORIGEN_WEB = "Web";

/**
 * Los canales por los que llegan los pedidos que se cargan a mano.
 *
 * El orden es por uso, no alfabético: lo que más se repite, primero, para
 * que la mayoría de las veces se acierte sin leer la lista entera.
 */
export const ORIGENES = [
  "WhatsApp",
  "Instagram",
  "Facebook",
  "TikTok",
  "Feria o presencial",
  "Recomendación",
] as const;

/**
 * Lo que se elige para escribir un canal que no está en la lista.
 *
 * No es un origen: es la señal de que hace falta el campo de texto. Vive
 * aquí porque el formulario y cualquier otro sitio que lea esto tienen
 * que estar de acuerdo en qué cadena significa eso.
 */
export const ORIGEN_OTRO = "__otro__";
