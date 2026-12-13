import type { Prisma } from "@prisma/client";

export type FormatoGuia = "numerica" | "mixta";
export const prefijoGuia = "formato_guia:";
export const claveGuia = (id: string) => prefijoGuia + id;

export function esFormatoGuia(valor: unknown): valor is FormatoGuia {
  return valor === "numerica" || valor === "mixta";
}

export function formatoGuia(nombre: string, valor?: string): FormatoGuia {
  if (esFormatoGuia(valor)) return valor;
  return nombre.trim().toLowerCase() === "servientrega" ? "numerica" : "mixta";
}

export async function consultarFormatoGuia(
  db: Pick<Prisma.TransactionClient, "setting">,
  carrier: { id: string; name: string } | null
): Promise<FormatoGuia> {
  if (!carrier) return "mixta";
  const config = await db.setting.findUnique({ where: { key: claveGuia(carrier.id) } });
  return formatoGuia(carrier.name, config?.value);
}

export function formatoInvalido(formato: FormatoGuia, guia: string) {
  return formato === "numerica" && /[^0-9]/.test(guia.trim());
}
