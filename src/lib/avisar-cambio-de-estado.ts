import "server-only";
import { prisma } from "./prisma";
import { anotarEvento } from "./historial-pedido";
import {
  avisarPagoConfirmado,
  avisarRectificacion,
  avisarEnviado,
  type PedidoParaAviso,
} from "./avisos-pedido";
import { buildTrackingUrl } from "./share-message";
import { etiquetaDeEstado, type EstadoPedido } from "./estados-pedido";

/**
 * Mandar el correo que corresponde cuando un pedido cambia de estado.
 *
 */

/** Qué correo corresponde a cada estado. Lo que no está aquí, no avisa. */
const CORREO_DE_ESTADO: Partial<Record<EstadoPedido, string>> = {
  PAID: "pago",
  SHIPPED: "envio",
};

export async function avisarDelCambioDeEstado(
  orderId: string,
  estado: EstadoPedido,
  version: string,
  rectificar = false
): Promise<void> {
  const clase = rectificar ? "correccion" : CORREO_DE_ESTADO[estado];
  if (!clase) return;

  try {
    // ¿Ya salió este correo para este pedido?
    const yaSalio = await prisma.eventoDePedido.findFirst({
      where: { orderId, tipo: "CORREO", mensaje: clase, detalle: "ok", createdAt: { gte: new Date(version) } },
      select: { id: true },
    });
    if (yaSalio) return;

    const pedido = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        status: true, updatedAt: true,
        orderNumber: true,
        publicToken: true,
        total: true,
        subtotal: true,
        shippingCost: true,
        trackingNumber: true,
        customer: { select: { name: true, email: true, phone: true } },
        carrier: { select: { name: true, trackingUrlTemplate: true } },
        shippingAddress: { select: { city: true, province: true } },
        items: { select: { itemName: true, quantity: true, lineTotal: true } },
      },
    });

    /*
      Sin correo no hay nada que mandar, y no es un fallo: los pedidos que
      la dueña carga a mano desde el panel muchas veces no lo tienen —los
      recibió por WhatsApp— y ahí el aviso lo da ella por el mismo sitio.
    */
    if (pedido?.status !== estado || pedido.updatedAt.toISOString() !== version) return;
    if (!pedido?.publicToken || !pedido.customer.email) return;

    const p: PedidoParaAviso = {
      orderNumber: pedido.orderNumber,
      publicToken: pedido.publicToken,
      total: pedido.total,
      subtotal: pedido.subtotal,
      shippingCost: pedido.shippingCost,
      clienteNombre: pedido.customer.name,
      clienteEmail: pedido.customer.email,
      clienteTelefono: pedido.customer.phone,
      ciudad: pedido.shippingAddress?.city ?? "",
      provincia: pedido.shippingAddress?.province ?? "",
      items: pedido.items,
    };

    const salio = rectificar
      ? await avisarRectificacion(p, etiquetaDeEstado(estado), pedido.trackingNumber)
      : estado === "PAID"
        ? await avisarPagoConfirmado(p)
        : await avisarEnviado(p, {
            transportadora: pedido.carrier?.name ?? null,
            guia: pedido.trackingNumber,
            enlaceGuia: buildTrackingUrl(
              pedido.carrier?.trackingUrlTemplate ?? null,
              pedido.trackingNumber
            ),
          });

    await anotarEvento(orderId, "CORREO", {
      mensaje: clase,
      detalle: salio ? "ok" : "fallo",
    });
  } catch (e) {
    /*
      Nunca lanza. Esto acompaña a un cambio de estado que ya ocurrió y
      que importa mucho más que su aviso: si el correo revienta, el pedido
      sigue enviado y la etiqueta sigue impresa.
    */
    console.error("[avisos] No se pudo avisar del cambio de estado", orderId, estado, e);
  }
}
