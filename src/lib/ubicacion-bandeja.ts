import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { enEcuador } from "./punto-de-maps";

// En la bandeja compartida, las ubicaciones se guardan como texto estructurado
// sin adjunto. No deben pasar por el almacén de comprobantes ni por el OCR.
export const TIPO_UBICACION = "application/vnd.lilus.ubicacion+json";
export const datosUbicacion = z.object({
  lat: z.number().finite(),
  lng: z.number().finite(),
  calle: z.string().trim().max(500).nullable(),
  postal: z.string().trim().max(32).nullable(),
}).refine(enEcuador);
export type UbicacionRecibida = z.infer<typeof datosUbicacion>;

export function leerUbicacion(texto: string | null) {
  try {
    return datosUbicacion.safeParse(JSON.parse(texto ?? "")).data ?? null;
  } catch {
    return null;
  }
}

export async function guardarUbicacion(
  db: PrismaClient, usuario: { id: string; name: string }, punto: UbicacionRecibida, solicitud: string
) {
  // Se conserva el mismo identificador si se reintenta tras perder la conexión.
  const id = "ubicacion-" + usuario.id + "-" + solicitud;
  return db.comprobantePendiente.upsert({
    where: { id }, update: {},
    create: {
      id, tipo: TIPO_UBICACION, texto: JSON.stringify(punto),
      archivo: "", bytes: 0, creadoPor: usuario.name,
    },
  });
}

export async function asignarUbicacion(
  tx: Prisma.TransactionClient, id: string, orderId: string, reemplazar: boolean
) {
  const pendiente = await tx.comprobantePendiente.findFirst({
    where: { id, tipo: TIPO_UBICACION, asignadoA: null },
  });
  if (!pendiente) return { ok: false as const, error: "La ubicación ya no está pendiente." };
  const punto = leerUbicacion(pendiente.texto);
  if (!punto) return { ok: false as const, error: "No se entiende la ubicación." };
  const pedido = await tx.order.findFirst({
    where: { id: orderId, status: { not: "CANCELLED" } },
    select: { shippingAddress: { include: { _count: { select: { orders: true } } } } },
  });
  const direccion = pedido?.shippingAddress;
  if (!direccion) return { ok: false as const, error: "El pedido ya no está disponible o no tiene dirección." };

  const reserva = await tx.comprobantePendiente.updateMany({
    where: { id, asignadoA: null }, data: { asignadoA: orderId },
  });
  if (!reserva.count) return { ok: false as const, error: "Ya se asignó esta ubicación." };
  const cambios = {
    lat: punto.lat, lng: punto.lng,
    ...(punto.postal ? { postal: punto.postal } : {}),
    ...(reemplazar && punto.calle ? { address: punto.calle } : {}),
  };
  if (direccion._count.orders > 1) {
    // Otros pedidos del cliente pueden estar usando la misma dirección.
    const { customerId, zoneId, province, city, address, reference, postal } = direccion;
    const nueva = await tx.shippingAddress.create({
      data: { customerId, zoneId, province, city, address, reference, postal, ...cambios },
    });
    await tx.order.update({ where: { id: orderId }, data: { shippingAddressId: nueva.id } });
  } else {
    await tx.shippingAddress.update({ where: { id: direccion.id }, data: cambios });
  }
  return { ok: true as const, orderId };
}
