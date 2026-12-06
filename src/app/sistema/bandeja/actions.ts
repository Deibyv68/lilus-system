"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guard";
import { asignarPendiente, descartarPendiente } from "@/lib/bandeja";
import { prisma } from "@/lib/prisma";

/**
 * Lo que se puede hacer con un comprobante que espera en la bandeja:
 * darle un pedido, o tirarlo.
 *
 * Ninguna de las dos redirige. En la bandeja se trabaja en tanda —llegan
 * de dos en dos cuando alguien mira el chat después de un rato— y sacar
 * de la pantalla a quien acaba de asignar el primero le obligaría a volver
 * para el segundo.
 */

export async function asignarPendienteAction(id: string, orderId: string) {
  await requireUser();

  const r = await asignarPendiente(id, orderId);
  if (!r.ok) return r;

  revalidatePath("/sistema/bandeja");
  revalidatePath(`/sistema/pedidos/${r.orderId}`);
  revalidatePath("/sistema/pedidos");
  revalidatePath("/sistema");

  /*
    La página pública del pedido también, si la tiene.

    Ahí es donde la clienta ve si su comprobante llegó. Que esa pantalla
    siga diciendo «sin comprobante» después de haberlo asignado es
    exactamente el motivo por el que vuelve a escribir preguntando.
  */
  const pedido = await prisma.order.findUnique({
    where: { id: r.orderId },
    select: { publicToken: true },
  });
  if (pedido?.publicToken) revalidatePath(`/pedido/${pedido.publicToken}`);

  return r;
}

export async function descartarPendienteAction(id: string) {
  await requireUser();

  const r = await descartarPendiente(id);
  if (!r.ok) return r;

  revalidatePath("/sistema/bandeja");
  revalidatePath("/sistema");
  return r;
}
