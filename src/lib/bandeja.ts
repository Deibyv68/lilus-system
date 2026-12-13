import "server-only";
import { TIPO_UBICACION, leerUbicacion, asignarUbicacion, type UbicacionRecibida } from "./ubicacion-bandeja";
import { prisma } from "./prisma";
import { borrarArchivoDeComprobante } from "./comprobantes";
import { anotarArchivoGuardado } from "./anotar-comprobante";

/**
 * La bandeja de comprobantes: lo que llegó al teléfono y espera pedido.
 *
 * ── El camino completo ──
 *
 * 1. La clienta manda la captura por WhatsApp al teléfono de la empresa.
 * 2. Se comparte con LILUS. `/api/compartir` guarda el archivo y lleva a
 *    la pantalla de elegir el pedido.
 * 3. Ahí hay dos salidas: elegir el pedido ya —si se sabe de quién es— o
 *    mandarlo a la bandeja, que es lo que crea la fila de aquí.
 * 4. En la tablet, en grande y con teclado, se le asigna el pedido.
 *
 * El paso 3 es el único nuevo, y existe porque el paso 4 en un teléfono
 * es malo: elegir entre treinta pedidos con el chat a medio leer detrás.
 *
 * ── Qué NO pasa aquí ──
 *
 * El archivo no se vuelve a guardar: ya está en el almacén desde el paso
 * 2, que es el único momento en que el navegador lo tenía en las manos.
 * Esta tabla solo le pone un recordatorio.
 */

/**
 * Lo que vale una pendiente antes de que se barra sola.
 *
 * Treinta días es generoso a propósito. Un comprobante sin asignar es una
 * venta sin cobrar a medio confirmar: si se barre en una semana, un viaje
 * largo o una semana mala y se pierde la prueba de un pago. Ocupan lo que
 * ocupa una captura de pantalla, así que esperar no cuesta nada.
 */
export const DIAS_EN_BANDEJA = 30;

/** Cuántas caben en pantalla antes de que la lista sea ella misma el problema. */
const TOPE = 60;

export type PendienteEnBandeja = {
  id: string;
  archivo: string;
  tipo: string;
  bytes: number;
  ubicacion: UbicacionRecibida | null;
  texto: string | null;
  creadoPor: string | null;
  createdAt: string;
};

/** Las que todavía no son de ningún pedido, las últimas primero. */
export async function pendientesEnBandeja(): Promise<PendienteEnBandeja[]> {
  const filas = await prisma.comprobantePendiente.findMany({
    where: { asignadoA: null },
    orderBy: { createdAt: "desc" },
    take: TOPE,
  });

  return filas.map((f) => ({
    id: f.id,
    archivo: f.archivo,
    tipo: f.tipo,
    bytes: f.bytes,
    ubicacion: f.tipo === TIPO_UBICACION ? leerUbicacion(f.texto) : null,
    texto: f.tipo === TIPO_UBICACION ? null : f.texto,
    creadoPor: f.creadoPor,
    createdAt: f.createdAt.toISOString(),
  }));
}

/**
 * El número para la insignia, y la fecha de la última que entró.
 *
 * La fecha es lo que permite avisar sin repetirse: quien pregunta se
 * queda con la que vio, y solo canta cuando le llega una más nueva. Si se
 * usara solo el número, asignar una y recibir otra daría el mismo total y
 * el aviso no saldría.
 */
export async function resumenDeBandeja(): Promise<{
  pendientes: number;
  ultima: string | null;
  esUbicacion: boolean;
}> {
  const [pendientes, ultima] = await Promise.all([
    prisma.comprobantePendiente.count({ where: { asignadoA: null } }),
    prisma.comprobantePendiente.findFirst({
      where: { asignadoA: null },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, tipo: true },
    }),
  ]);

  return {
    pendientes,
    esUbicacion: ultima?.tipo === TIPO_UBICACION,
    ultima: ultima?.createdAt.toISOString() ?? null,
  };
}

/** Aparcar un archivo ya guardado para asignarlo después. */
export async function mandarALaBandeja(p: {
  archivo: string;
  tipo: string;
  bytes: number;
  texto?: string | null;
  creadoPor?: string | null;
}): Promise<{ id: string }> {
  const fila = await prisma.comprobantePendiente.create({
    data: {
      archivo: p.archivo,
      tipo: p.tipo,
      bytes: p.bytes,
      /*
        El texto se recorta. Viene de otra app —es lo que WhatsApp quiso
        poner en el «compartir»— y no hay nada que impida que sea el
        mensaje entero de una conversación. En pantalla solo se usa como
        pista de una línea.
      */
      texto: p.texto?.trim().slice(0, 300) || null,
      creadoPor: p.creadoPor ?? null,
    },
    select: { id: true },
  });
  return fila;
}

export type Asignado =
  | { ok: true; orderId: string }
  | { ok: false; error: string };

/**
 * Engancharla al pedido elegido.
 *
 * Pasa por `anotarArchivoGuardado`, igual que la pantalla de elegir
 * pedido: es el mismo guardado, la misma fila de ComprobanteDePago y la
 * misma lectura por OCR detrás. Por eso un comprobante que vino por la
 * bandeja no se distingue después de uno que se asignó al momento — y no
 * debería.
 */
export async function asignarPendiente(
  id: string,
  orderId: string,
  reemplazar = false
): Promise<Asignado> {
  const pendiente = await prisma.comprobantePendiente.findUnique({
    where: { id },
    select: { id: true, archivo: true, tipo: true, bytes: true, asignadoA: true },
  });
  if (!pendiente) return { ok: false, error: "Ya no está en la bandeja." };
  if (pendiente.tipo === TIPO_UBICACION)
    return prisma.$transaction(tx => asignarUbicacion(tx, id, orderId, reemplazar === true));
  /*
    Si ya se asignó, no se asigna otra vez.

    Dos personas pueden estar mirando la bandeja a la vez —ese es el
    punto de que exista— y las dos pueden tocar la misma imagen. Sin
    esto, el mismo archivo acabaría colgado de dos pedidos, que es
    exactamente la confusión que un comprobante duplicado produce.
  */
  if (pendiente.asignadoA) {
    return { ok: false, error: "Ese comprobante ya se asignó a un pedido" };
  }

  const pedido = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true },
  });
  if (!pedido) return { ok: false, error: "Ese pedido ya no existe" };

  const r = await anotarArchivoGuardado(pedido.id, {
    archivo: pendiente.archivo,
    tipo: pendiente.tipo,
    bytes: pendiente.bytes,
  });
  if (!r.ok) return { ok: false, error: r.error };

  /*
    Se marca, no se borra.

    Borrar la fila dejaría la bandeja limpia, sí, pero también dejaría sin
    respuesta la pregunta «¿y la captura que mandé anoche?» cuando alguien
    la asignó al pedido equivocado. Marcada, la limpieza se la lleva a los
    treinta días y hasta entonces se puede mirar.
  */
  await prisma.comprobantePendiente.update({
    where: { id: pendiente.id },
    data: { asignadoA: pedido.id },
  });

  return { ok: true, orderId: pedido.id };
}

/**
 * Descartar una que no servía.
 *
 * Aquí sí se borra el archivo: una pendiente sin asignar es la única
 * dueña de su imagen, así que dejarla sería dejar basura que nadie va a
 * encontrar nunca.
 */
export async function descartarPendiente(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const pendiente = await prisma.comprobantePendiente.findUnique({
    where: { id },
    select: { id: true, archivo: true, asignadoA: true },
  });
  if (!pendiente) return { ok: true };
  if (pendiente.asignadoA) {
    return { ok: false, error: "Esa ya está en un pedido: bórrala desde ahí" };
  }

  const borrado = await prisma.comprobantePendiente.deleteMany({ where: { id: pendiente.id, asignadoA: null } });
  if (!borrado.count) return { ok: false, error: "Ya no está pendiente." };
  if (pendiente.archivo) await borrarArchivoDeComprobante(pendiente.archivo);
  return { ok: true };
}

/**
 * Barrer lo viejo.
 *
 * Las asignadas pierden solo su fila: el archivo pasó a ser de la fila de
 * ComprobanteDePago que se creó al engancharlo, y borrarlo dejaría el
 * pedido enseñando un comprobante que no se puede abrir. Las que nunca se
 * asignaron se van con su archivo, porque nadie más lo reclama.
 *
 * Devuelve cuántas se fueron, para el log.
 */
export async function limpiarBandeja(): Promise<number> {
  const limite = new Date(Date.now() - DIAS_EN_BANDEJA * 24 * 60 * 60 * 1000);

  const viejas = await prisma.comprobantePendiente.findMany({
    where: { createdAt: { lt: limite } },
    select: { id: true, archivo: true, asignadoA: true },
  });
  if (viejas.length === 0) return 0;

  await prisma.comprobantePendiente.deleteMany({
    where: { id: { in: viejas.map((v) => v.id) } },
  });

  for (const vieja of viejas) {
    if (vieja.asignadoA || !vieja.archivo) continue;
    try {
      await borrarArchivoDeComprobante(vieja.archivo);
    } catch (e) {
      // Un archivo que no se deja borrar no puede frenar la limpieza del
      // resto. Queda ocupando sitio y se dirá en el log.
      console.error("[bandeja] No se pudo borrar un archivo caducado:", e);
    }
  }

  return viejas.length;
}
