/**
 * El monto, tal como lo escribió una persona.
 *
 * Se aceptan coma y punto porque en Ecuador se escriben las dos, y el
 * teclado del teléfono ofrece una u otra según la app. Rechazar «25,50»
 * por la coma sería castigar a quien escribe como se habla aquí.
 */
export function leerMonto(crudo: string): number | null {
  const limpio = crudo.trim().replace(/[$\s]/g, "").replace(",", ".");
  if (!limpio) return null;
  const n = Number(limpio);
  if (!Number.isFinite(n) || n < 0.01 || n > 100000) return null;
  return Math.round(n * 100) / 100;
}
