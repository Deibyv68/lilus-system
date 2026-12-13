import type { Prisma } from "@prisma/client";
import { estadoDePago } from "./pago-del-pedido";

export type Revision = { version: string; usuarioId: string; motivo: string };

export async function revisarPago(
  tx: Prisma.TransactionClient, id: string,
  data: Prisma.ComprobanteDePagoUpdateInput | null, revision?: Revision
) {
  const c = await tx.comprobanteDePago.findUnique({
    where: { id }, include: { order: { include: { comprobantes: {
      select: { id: true, aceptado: true, montoConfirmado: true },
    } } } },
  });
  if (!c || c.tipo === "registro/manual") return { error: "Registro no editable." };
  const { order } = c;
  const decision = typeof data?.aceptado === "boolean";
  if (decision && revision?.version !== order.updatedAt.toISOString())
    return { error: "El pedido cambió. Actualiza y revisa el comprobante de nuevo." };
  if (c.aceptado && !decision)
    return { error: "Usa Cambiar y luego No cuenta para conservar la imagen y el historial." };
  if ((c.aceptado || data?.aceptado === true) && (order.status === "CANCELLED" ||
      order.comprobantes.some(p => p.aceptado && (p.montoConfirmado ?? 0) < 0)))
    return { error: "No se puede cambiar el pago de un pedido cancelado o reembolsado." };
  const motivo = typeof revision?.motivo === "string" ? revision.motivo.trim() : "";
  if (c.aceptado && (!motivo || motivo.length > 300))
    return { error: "Indica el motivo de la corrección en hasta 300 caracteres." };
  const otros = order.comprobantes.filter(p => p.id !== id);
  if (data?.aceptado === true && !c.aceptado && estadoDePago(otros, order.total).cuadra)
    return { error: "El total ya está cubierto. Revisa si el comprobante está duplicado." };
  const monto = data?.aceptado === true ? data.montoConfirmado : null;
  if (data?.aceptado === true && (typeof monto !== "number" || !Number.isFinite(monto) || monto <= 0))
    return { error: "Monto inválido." };
  const pago = estadoDePago([...otros, {
    aceptado: data?.aceptado === true, montoConfirmado: typeof monto === "number" ? monto : null,
  }], order.total);
  // Corregir el cobro nunca deshace un envío ni borra su guía.
  const volver = c.aceptado && order.status === "PAID" && !pago.cuadra;
  const status = volver ? "PENDING" : order.status;
  const cambio = await tx.order.updateMany({
    where: { id: c.orderId, updatedAt: order.updatedAt },
    data: { status, updatedAt: new Date(Math.max(Date.now(), order.updatedAt.getTime() + 1)) },
  });
  if (!cambio.count) return { error: "El pedido cambió. Actualiza y revisa el comprobante." };
  if (data) await tx.comprobanteDePago.update({ where: { id }, data });
  else await tx.comprobanteDePago.delete({ where: { id } });
  if (c.aceptado && revision) {
    const nuevo = typeof monto === "number" ? "$" + monto.toFixed(2) : "No cuenta";
    const detalle = [
      "Comprobante " + id + " · $" + (c.montoConfirmado ?? 0).toFixed(2) + " → " + nuevo,
      volver ? "Pagado → Pendiente" : "", "Saldo $" + pago.falta.toFixed(2), motivo,
    ].filter(Boolean).join(" · ");
    await tx.eventoDePedido.create({ data: {
      orderId: c.orderId, tipo: "ESTADO", estado: status, detalle, usuarioId: revision.usuarioId,
    } });
  }
  return { c };
}
