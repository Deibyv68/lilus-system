import type { Prisma } from "@prisma/client";
import { consultarFormatoGuia, formatoInvalido } from "./formato-guia";
import { etiquetaDeEstado, type EstadoPedido } from "./estados-pedido";
import { estadoDePago } from "./pago-del-pedido";
import { destinos, correccion, tieneEnvio, type Movimiento } from "./flujo-pedido";

const fallo = (error: string) => ({ ok: false as const, error });

// El estado, el dinero y la firma del historial se confirman en la misma transacción.
export async function registrarMovimiento(
  tx: Prisma.TransactionClient, orderId: string, estado: EstadoPedido,
  op: Movimiento, usuario: { id: string; name: string }
) {
  const guia = typeof op.guia === "string" ? op.guia.trim() : "";
  const motivo = typeof op.motivo === "string" ? op.motivo.trim() : "";
  if (motivo.length > 300 || guia.length > 60) return fallo("Revisa la longitud de la guía o el motivo.");
  const pedido = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      carrier: { select: { id: true, name: true } },
      comprobantes: { select: { id: true, aceptado: true, montoConfirmado: true, bancoConfirmado: true } },
    },
  });
  if (!pedido) return fallo("Ese pedido ya no existe.");
  if (pedido.updatedAt.toISOString() !== op.version) return fallo("El pedido cambió en otro dispositivo. Revisa la versión actual.");
  const previo = pedido.status;
  const pago = estadoDePago(pedido.comprobantes, pedido.total);
  const reembolsado = pedido.comprobantes.some(c => c.aceptado && (c.montoConfirmado ?? 0) < 0);
  if (reembolsado) return fallo("El pedido ya fue reembolsado. Crea uno nuevo para otra venta.");
  const manual = op.cobro;
  const rectificar = op.rectificarPago;
  const operaciones = [manual, rectificar, op.devolver].filter(Boolean).length;
  if ((op.devolver !== undefined && typeof op.devolver !== "boolean") || (rectificar && typeof rectificar !== "string")) return fallo("Operación inválida.");
  if (operaciones > 1) return fallo("Realiza una operación a la vez.");
  if ((correccion(previo, estado) || rectificar) && !motivo && !manual)
    return fallo("Indica el motivo del cambio.");
  let importe = 0;
  let concepto = "";
  if (op.devolver) {
    if (previo !== "CANCELLED" || estado !== previo || pago.confirmado <= 0)
      return fallo("No hay un reembolso pendiente.");
    importe = -pago.confirmado;
    concepto = "Reembolso";
  } else if (rectificar) {
    const c = pedido.comprobantes.find(c => c.id === rectificar && c.aceptado && (c.montoConfirmado ?? 0) > 0);
    if (!c || !["PAID","PENDING"].includes(previo) || estado !== "PENDING")
      return fallo("Revisa el pago y vuelve primero al estado Pagado si el pedido avanzó.");
    concepto = "Pago corregido $" + c.montoConfirmado + " · " + (c.bancoConfirmado ?? c.id);
  } else if (manual) {
    if (previo === "CANCELLED" || estado !== (previo === "PENDING" ? "PAID" : previo) ||
        !["Efectivo", "Transferencia"].includes(manual.metodo) || pago.falta <= 0 ||
        manual.monto !== pago.falta || pago.porRevisar > 0)
      return fallo("Revisa los comprobantes y registra exactamente el saldo pendiente.");
    importe = pago.falta;
    concepto = manual.metodo;
  } else {
    if (!pago.cuadra && estado !== "CANCELLED" && estado !== "PENDING")
      return fallo("Primero confirma el 100 % del pago.");
    if (!destinos(previo, pago.cuadra).includes(estado))
      return fallo("Cambio no permitido. Comprueba el pago y el paso anterior.");
    if (estado === "SHIPPED" && previo !== "DELIVERED" && (!guia || (previo === estado && guia === pedido.trackingNumber)))
      return fallo("Ingresa una guía válida y diferente para corregir el envío.");
    if (estado === "SHIPPED" && previo !== "DELIVERED" &&
        formatoInvalido(await consultarFormatoGuia(tx, pedido.carrier), guia))
      return fallo("Esta transportadora solo admite números en la guía.");
    if (estado === "DELIVERED" && !pedido.trackingNumber)
      return fallo("Corrige la guía antes de entregar.");
  }
  const envio = tieneEnvio(estado);
  const numero = !envio ? null : estado === "SHIPPED" && previo !== "DELIVERED" && !manual ? guia : pedido.trackingNumber;
  const fecha = !envio ? null : previo === "PACKED" ? new Date() : pedido.shippedAt;
  const version = new Date(Math.max(Date.now(), pedido.updatedAt.getTime() + 1));
  const cambio = await tx.order.updateMany({
    where: { id: orderId, status: previo, updatedAt: pedido.updatedAt },
    data: { status: estado, trackingNumber: numero, shippedAt: fecha, updatedAt: version },
  });
  if (!cambio.count) return fallo("El pedido cambió. Vuelve a revisarlo.");
  if (rectificar) await tx.comprobanteDePago.update({
    where: { id: rectificar },
    data: { aceptado: false, revisadoEn: version, revisadoPor: usuario.name },
  });
  // Movimientos sin adjunto. El tipo los distingue de las imágenes y PDF.
  if (importe) await tx.comprobanteDePago.create({ data: {
    orderId, archivo: "", tipo: "registro/manual", bytes: 0, leidoEn: version,
    montoConfirmado: importe, bancoConfirmado: concepto, aceptado: true,
    revisadoEn: version, revisadoPor: usuario.name,
  }});
  const detalle = [
    etiquetaDeEstado(previo) + " → " + etiquetaDeEstado(estado),
    concepto, importe ? "$" + Math.abs(importe).toFixed(2) : "",
    pedido.trackingNumber && pedido.trackingNumber !== numero ? "Guía anterior " + pedido.trackingNumber : "",
    pedido.shippedAt && !envio ? "Salida " + pedido.shippedAt.toISOString() : "", motivo,
  ].filter(Boolean).join(" · ");
  await tx.eventoDePedido.create({ data: { orderId, tipo: "ESTADO", estado, detalle, usuarioId: usuario.id } });
  if (numero && numero !== pedido.trackingNumber) await tx.eventoDePedido.create({
    data: { orderId, tipo: "GUIA", detalle: numero, usuarioId: usuario.id },
  });
  return { ok: true as const, version: version.toISOString(), guia: numero,
    rectificarAviso: op.avisarCorreccion === true && !manual && !op.devolver &&
      (correccion(previo, estado) || !!rectificar),
    avisar: (previo === "PENDING" && estado === "PAID") ||
      (estado === "SHIPPED" && !manual && previo !== "DELIVERED") };
}
