"use server";

import { destinoSeguro, MOTIVO_ENLACE, nombreDestino } from "@/lib/destino-kiosco";
import { qrComoDataUri } from "@/lib/qr";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { crearEnvio, marcarEnviado } from "@/lib/envios-al-telefono";
import { anotarEvento } from "@/lib/historial-pedido";
import { esClaseDeMensaje } from "@/lib/eventos-pedido";

/**
 * Dejar un mensaje para que el teléfono lo saque, y apuntar cuando salió.
 *
 * ── Quién llama a esto ──
 *
 * La tablet, cada vez que alguien toca un botón que en cualquier otro
 * aparato abriría WhatsApp. En el teléfono esos botones siguen haciendo
 * lo de siempre y esto no se usa.
 */

export type ParaElTelefono = {
  texto: string;
  version?: string;
  telefono?: string | null;
  orderId?: string | null;
  cliente?: string | null;
  /** «estado», «cobro», «enlace»… los mismos nombres del historial. */
  motivo?: string | null;
};

export async function enviarAlTelefonoAction(p: ParaElTelefono) {
  const usuario = await requireUser();

  if (p.motivo === MOTIVO_ENLACE) {
    const destino = destinoSeguro(p.texto);
    if (!destino) return { ok: false as const, error: "No se puede abrir ese enlace." };
    p = { texto: destino, motivo: MOTIVO_ENLACE, cliente: nombreDestino(destino), orderId: p.orderId };
    if (p.orderId) {
      const pedido = await prisma.order.findUnique({ where: { id: p.orderId }, select: { orderNumber: true } });
      if (!pedido) return { ok: false as const, error: "Ese pedido ya no existe." };
      p.cliente += " · " + pedido.orderNumber;
    }
  }
  if (p.orderId && (p.motivo === "estado" || p.motivo === "cobro")) {
    const pedido = await prisma.order.findUnique({ where: { id: p.orderId }, select: { updatedAt: true } });
    if (!pedido || pedido.updatedAt.toISOString() !== p.version)
      return { ok: false as const, error: "El pedido cambió. Vuelve a preparar el mensaje." };
  }
  const envio = await crearEnvio({
    version: p.version,
    texto: p.texto,
    telefono: p.telefono,
    orderId: p.orderId,
    cliente: p.cliente,
    motivo: p.motivo,
    creadoPor: usuario.name,
  });

  revalidatePath("/sistema/enviar");
  return { ok: true as const, id: envio.id };
}

/**
 * Apuntar que ya salió.
 *
 * ── Por qué se anota también en el historial del pedido ──
 *
 * Porque es el mismo hecho. Cuando el botón de «avisar» se toca en el
 * teléfono, se anota ahí mismo un «mensaje preparado». Si al pasar por la
 * tablet ese apunte se perdiera, el historial del pedido tendría agujeros
 * justo en los días en que se trabajó desde la tablet — y entonces no
 * serviría para lo único que sirve, que es saber si ya se avisó.
 *
 * Se anota aquí y no al crear el recado, porque crear el recado no avisa a
 * nadie: el mensaje puede quedarse sin sacar.
 */
export async function marcarEnviadoAction(id: string) {
  await requireUser();
  const p = await prisma.envioPendiente.findUniqueOrThrow({
    where: { id }, select: { orderId: true, motivo: true },
  });
  const nuevo = await marcarEnviado(id);
  if (nuevo && p.orderId && p.motivo !== MOTIVO_ENLACE) {
    /* Igual que en `registrar-mensaje.ts`: una etiqueta que no se reconoce
       se anota como mensaje de estado antes que perder la línea entera. */
    const clase = p.motivo && esClaseDeMensaje(p.motivo) ? p.motivo : "estado";
    /* Sin try: `anotarEvento` ya se come sus propios fallos a propósito —
       el historial es el testigo, no el acto. */
    await anotarEvento(p.orderId, "MENSAJE", { mensaje: clase });
    revalidatePath(`/sistema/pedidos/${p.orderId}`);
  }

  revalidatePath("/sistema/enviar");
  revalidatePath(`/sistema/enviar/${id}`);
  return { ok: true as const };
}

export async function mensajeVigenteAction(id: string) {
  await requireUser();
  const envio = await prisma.envioPendiente.findUnique({ where: { id } });
  if (!envio) return false;
  if (!envio.orderId || !["estado", "cobro"].includes(envio.motivo ?? "")) return true;
  const pedido = await prisma.order.findUnique({ where: { id: envio.orderId }, select: { updatedAt: true } });
  return !!pedido && pedido.updatedAt <= envio.createdAt;
}

export async function generarQrAction(url: string) {
  await requireUser();
  const destino = destinoSeguro(url);
  if (!destino || destino.startsWith("/") || destino.length > 2000) return null;
  return qrComoDataUri(destino);
}
