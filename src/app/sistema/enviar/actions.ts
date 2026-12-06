"use server";

import { revalidatePath } from "next/cache";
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
  telefono?: string | null;
  orderId?: string | null;
  cliente?: string | null;
  /** «estado», «cobro», «enlace»… los mismos nombres del historial. */
  motivo?: string | null;
};

export async function enviarAlTelefonoAction(p: ParaElTelefono) {
  const usuario = await requireUser();

  const envio = await crearEnvio({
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
export async function marcarEnviadoAction(
  id: string,
  p?: { orderId?: string | null; motivo?: string | null }
) {
  await requireUser();

  await marcarEnviado(id);

  if (p?.orderId) {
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
