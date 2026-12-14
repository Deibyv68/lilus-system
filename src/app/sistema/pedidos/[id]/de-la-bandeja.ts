"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { TIPO_UBICACION } from "@/lib/ubicacion-bandeja";
import { asignarPendiente } from "@/lib/bandeja";

/**
 * Traer a un pedido ya creado lo que espera en la bandeja.
 *
 * ── Por qué hace falta, si la bandeja ya asigna ──
 *
 * Porque se llega por el otro lado. En la bandeja se parte de la imagen
 * y se busca el pedido; aquí se parte del pedido —abierto, delante— y lo
 * que falta es la imagen. Obligar a salir, acordarse de cuál era y
 * buscarlo en una lista de treinta es el camino largo para algo que
 * desde aquí son dos toques.
 *
 * Y en la tablet no hay otro camino: el kiosco es un Chromium sin
 * escritorio detrás, así que el campo de archivo abre un selector que no
 * tiene de dónde sacar nada. La bandeja es su única entrada.
 */

export type ComprobanteEnBandeja = {
  id: string;
  archivo: string;
  tipo: string;
  /** Lo que venía escrito al compartir, si venía algo. */
  texto: string | null;
  creadoPor: string | null;
  createdAt: string;
};

/** El mismo tope que la bandeja para las ubicaciones. */
const TOPE = 30;

export async function comprobantesEnBandejaAction(): Promise<
  ComprobanteEnBandeja[]
> {
  await requireUser();

  const filas = await prisma.comprobantePendiente.findMany({
    where: { asignadoA: null, tipo: { not: TIPO_UBICACION } },
    orderBy: { createdAt: "desc" },
    take: TOPE,
  });

  return filas.map((f) => ({
    id: f.id,
    archivo: f.archivo,
    tipo: f.tipo,
    texto: f.texto,
    creadoPor: f.creadoPor,
    createdAt: f.createdAt.toISOString(),
  }));
}

export type Enganchado = {
  ok: boolean;
  puestos: number;
  /** El primero que falló, para decir por qué. */
  error?: string;
};

/**
 * Engancharlos todos a este pedido.
 *
 * ── Por qué varios de una vez ──
 *
 * Porque un pedido se paga a plazos más veces de las que parece: la
 * mitad al encargar y la otra mitad al despachar son dos capturas
 * distintas, y las dos son del mismo pedido. Asignarlas de una en una
 * funciona, pero son dos viajes por la misma lista para una decisión que
 * ya estaba tomada al abrir el diálogo.
 *
 * ── Por qué no se para en el primer fallo ──
 *
 * Porque el fallo típico es que otra persona asignó esa captura mientras
 * esta estaba eligiendo. Abandonar entonces tiraría también las que sí
 * estaban libres, y quien las eligió tendría que empezar de nuevo sin
 * saber cuál fue la que sobraba. Se ponen las que se puedan y se cuenta
 * lo que pasó.
 */
export async function engancharDeLaBandejaAction(
  ids: string[],
  orderId: string
): Promise<Enganchado> {
  await requireUser();

  if (ids.length === 0) return { ok: false, puestos: 0, error: "No elegiste ninguno." };

  let puestos = 0;
  let error: string | undefined;

  for (const id of ids) {
    const r = await asignarPendiente(id, orderId);
    if (r.ok) puestos++;
    else error ??= r.error;
  }

  if (puestos > 0) await revalidar(orderId);

  return { ok: puestos > 0, puestos, error };
}

/**
 * Poner en este pedido una ubicación que llegó del teléfono.
 *
 * `reemplazar` decide si la calle que dice el mapa pisa la que está
 * escrita, igual que al asignarla desde la bandeja: el punto siempre se
 * guarda, la dirección escrita solo si se pide.
 */
export async function engancharUbicacionDeLaBandejaAction(
  id: string,
  orderId: string,
  reemplazar: boolean
): Promise<{ ok: boolean; error?: string }> {
  await requireUser();

  const r = await asignarPendiente(id, orderId, reemplazar);
  if (!r.ok) return r;

  await revalidar(orderId);
  return { ok: true };
}

/** Lo mismo que repinta la bandeja al asignar desde allí. */
async function revalidar(orderId: string) {
  revalidatePath("/sistema/bandeja");
  revalidatePath(`/sistema/pedidos/${orderId}`);
  revalidatePath("/sistema/pedidos");
  revalidatePath("/sistema");

  const pedido = await prisma.order.findUnique({
    where: { id: orderId },
    select: { publicToken: true },
  });
  if (pedido?.publicToken) revalidatePath(`/pedido/${pedido.publicToken}`);
}
