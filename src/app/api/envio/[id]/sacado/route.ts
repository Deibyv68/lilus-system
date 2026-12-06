import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { marcarEnviado } from "@/lib/envios-al-telefono";
import { anotarEvento } from "@/lib/historial-pedido";
import { esClaseDeMensaje } from "@/lib/eventos-pedido";

export const dynamic = "force-dynamic";

/**
 * «Este mensaje ya salió» — dicho por el trabajador de servicio.
 *
 * ── Por qué una ruta y no la acción de siempre ──
 *
 * Porque quien avisa aquí no es una pantalla. Cuando alguien toca el
 * botón de WhatsApp en la notificación, el teléfono abre WhatsApp y nunca
 * pasa por una página de LILUS: no hay componente que pueda llamar a
 * `marcarEnviadoAction`. Lo único que queda corriendo es el trabajador de
 * servicio, y eso solo sabe hacer `fetch`.
 *
 * Hace lo mismo que la acción —la marca y la línea en el historial del
 * pedido— porque es el mismo hecho contado desde otro sitio. Si esto no
 * lo anotara, el historial tendría agujeros justo en los días en que todo
 * funcionó bien y nadie tuvo que abrir ninguna pantalla.
 *
 * ── Qué pasa si falla ──
 *
 * El recado se queda en «por mandar» habiendo salido. Es el error barato
 * de los dos: alguien lo ve en la lista y, como mucho, manda el mensaje
 * dos veces. El contrario —darlo por mandado sin que saliera— deja a una
 * clienta esperando sin que nadie se entere.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const usuario = await currentUser();
  if (!usuario) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const envio = await prisma.envioPendiente.findUnique({
    where: { id },
    select: { orderId: true, motivo: true, enviadoAt: true },
  });
  if (!envio) return new NextResponse(null, { status: 404 });

  /* Ya estaba marcado: se contesta bien y no se anota otra línea. El
     mismo aviso se puede tocar dos veces, y dos «mensaje preparado»
     seguidos en el historial dirían que se mandó dos veces. */
  if (envio.enviadoAt) return NextResponse.json({ ok: true });

  await marcarEnviado(id);

  if (envio.orderId) {
    const clase =
      envio.motivo && esClaseDeMensaje(envio.motivo) ? envio.motivo : "estado";
    await anotarEvento(envio.orderId, "MENSAJE", { mensaje: clase });
    revalidatePath(`/sistema/pedidos/${envio.orderId}`);
  }

  revalidatePath("/sistema/enviar");
  revalidatePath(`/sistema/enviar/${id}`);

  return NextResponse.json({ ok: true });
}
