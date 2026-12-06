"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { anotarArchivoGuardado } from "@/lib/anotar-comprobante";
import { mandarALaBandeja } from "@/lib/bandeja";

/**
 * Enganchar al pedido elegido el comprobante que llegó al compartir.
 *
 * El archivo ya está en el disco desde `/api/compartir`: aquí solo se
 * decide de quién es.
 */

/*
  El nombre del archivo lo puso el servidor y es un UUID.

  Se comprueba antes de usarlo aunque venga de nuestra propia
  redirección: llega por la barra de direcciones, así que cualquiera
  puede escribir otra cosa. Sin esto, un `../../.env` en ese parámetro
  crearía una fila que sirve un archivo que no es un comprobante.
*/
const NOMBRE_VALIDO =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|heic|pdf)$/;

export async function engancharCompartidoAction(
  orderId: string,
  archivo: string,
  tipo: string,
  bytes: number
) {
  await requireUser();

  if (!NOMBRE_VALIDO.test(archivo)) {
    return { ok: false as const, error: "Ese archivo no se puede usar" };
  }

  const pedido = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, publicToken: true },
  });
  if (!pedido) return { ok: false as const, error: "Ese pedido ya no existe" };

  const r = await anotarArchivoGuardado(pedido.id, {
    archivo,
    tipo,
    bytes: Number.isFinite(bytes) ? bytes : 0,
  });
  if (!r.ok) return { ok: false as const, error: r.error };

  revalidatePath(`/sistema/pedidos/${pedido.id}`);
  revalidatePath("/sistema/pedidos");
  revalidatePath("/sistema");
  if (pedido.publicToken) revalidatePath(`/pedido/${pedido.publicToken}`);

  /*
    Se va derecho al pedido.

    Quien acaba de compartir un comprobante quiere verlo puesto y decidir
    si el pago cuadra. Dejarla en la lista la obligaría a buscar otra vez
    el pedido que acaba de elegir.
  */
  redirect(`/sistema/pedidos/${pedido.id}`);
}

/**
 * La otra salida: aparcarlo en la bandeja y elegir el pedido después.
 *
 * ── Por qué hace falta una segunda salida ──
 *
 * Porque la primera se hace con el teléfono en la mano y el chat de la
 * clienta a medio leer detrás. Elegir entre treinta pedidos ahí es la
 * parte mala de un camino que por lo demás funciona: hay que leer nombres
 * pequeños, desplazarse, y no equivocarse.
 *
 * Con esto, el teléfono hace solo lo que solo el teléfono puede hacer
 * —recibir la imagen— y la tablet del mostrador hace el resto, en
 * grande y con teclado para buscar.
 *
 * ── Qué no cambia ──
 *
 * El archivo no se mueve ni se vuelve a guardar: sigue donde lo dejó
 * `/api/compartir`. Lo único que se crea es la fila que lo hace visible.
 */
export async function mandarALaBandejaAction(
  archivo: string,
  tipo: string,
  bytes: number,
  texto?: string
) {
  const usuario = await requireUser();

  if (!NOMBRE_VALIDO.test(archivo)) {
    return { ok: false as const, error: "Ese archivo no se puede usar" };
  }

  await mandarALaBandeja({
    archivo,
    tipo,
    bytes: Number.isFinite(bytes) ? bytes : 0,
    texto,
    creadoPor: usuario.name,
  });

  revalidatePath("/sistema/bandeja");
  revalidatePath("/sistema");

  /*
    Se va a la bandeja, no a los pedidos.

    Es la única confirmación honesta de que llegó: se ve la imagen
    sentada ahí, esperando. Y si quien compartió está en la tablet —que
    también puede pasar— ya está donde tenía que ir.
  */
  redirect("/sistema/bandeja");
}
