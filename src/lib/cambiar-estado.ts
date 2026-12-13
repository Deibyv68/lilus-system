import "server-only";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { ESTADOS, type EstadoPedido } from "./estados-pedido";
import { registrarMovimiento } from "./registrar-movimiento";
import type { Movimiento } from "./flujo-pedido";
import { avisarDelCambioDeEstado } from "./avisar-cambio-de-estado";


export { ESTADOS, type EstadoPedido };
export function esEstadoValido(v: string): v is EstadoPedido {
  return ESTADOS.includes(v as EstadoPedido);
}

type Resultado = { ok: false; error: string } | { ok: true; version: string; guia: string | null };
const fallo = (error: string) => ({ ok: false as const, error });

export async function cambiarEstadoDePedido(
  orderId: string, estado: EstadoPedido, op: Movimiento, usuario: { id: string; name: string }
): Promise<Resultado> {
  if (!esEstadoValido(estado) || !op?.version) return fallo("Actualiza el pedido antes de continuar.");
  const r = await prisma.$transaction(tx => registrarMovimiento(tx, orderId, estado, op, usuario));
  if (!r.ok) return r;
  if (r.avisar || r.rectificarAviso)
    after(() => avisarDelCambioDeEstado(orderId, estado, r.version, r.rectificarAviso));
  for (const url of ["/sistema/pedidos", "/sistema/pedidos/" + orderId, "/sistema", "/sistema/enviar"])
    revalidatePath(url);
  return r;
}
