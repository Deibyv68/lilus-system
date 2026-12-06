/**
 * Recetario, diccionario, inventario y audiovisual.
 *
 * Las cuatro se leen de pie frente a la mesa de trabajo, casi siempre en
 * la tablet y con las manos metidas en la masa.
 *
 * ── La clase ya no decide el tamaño ──
 *
 * `.modo-lectura` era lo único que agrandaba la app, y de ahí venía el
 * problema que lo cambió: en la tablet, el inventario se veía a 20 px y
 * el panel de inicio y los pedidos a 16. La misma app con dos tamaños
 * según la sección.
 *
 * Ahora el tamaño lo pide la tablet entera desde `sistema/layout.tsx`
 * (ver «Modo tablet» en globals.css) y vale igual para todas las
 * pantallas, así que aquí NO se suma nada: estas cuatro miden lo mismo
 * que el resto.
 *
 * La clase se queda porque sigue haciendo falta decir cuáles son las
 * secciones de leer: en el escritorio son las únicas que van a 20 px, y
 * es el único asidero si algún día se quiere darles algo propio. El
 * número está en `--raiz-lectura`, uno solo.
 *
 * Para sumar otra sección alcanza con moverla dentro de (lectura). El
 * paréntesis hace que la carpeta no aparezca en la URL.
 */
export default function LecturaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="modo-lectura">{children}</div>;
}
