import { AbrirEnlace } from "./abrir";
import { MOTIVO_ENLACE } from "@/lib/destino-kiosco";
import { Acuse } from "../../bandeja/acuse";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { envioPorId } from "@/lib/envios-al-telefono";
import { formatDateTime } from "@/lib/format";
import { SacarElMensaje } from "./sacar";

export const dynamic = "force-dynamic";

export const metadata = { title: "Enviar" };

/**
 * Un mensaje que preparó la tablet y toca mandar desde aquí.
 *
 * ── Para quién es esta pantalla ──
 *
 * Para el teléfono de la empresa, y solo para él. Es donde cae la
 * notificación: se toca el aviso y se abre esto, con el mensaje ya
 * escrito y dos botones grandes. El trabajo que queda son dos toques.
 *
 * En la tablet también se abre —nada lo impide— pero ahí los botones no
 * llevan a ninguna parte, que es el motivo de que esta pantalla exista.
 * Se dice en pantalla en vez de esconderlos: esconder el botón del que
 * acabas de recibir aviso es peor que explicar por qué no sirve aquí.
 */
export default async function Enviar({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const envio = await envioPorId(id);
  if (!envio) notFound();
  const enlace = envio.motivo === MOTIVO_ENLACE;

  /*
    El número del pedido se busca aparte.

    El recado guarda el `orderId` sin relación a la tabla de pedidos — a
    propósito, está explicado en el esquema — así que el número hay que
    pedirlo. Si el pedido ya no está, se queda sin enlace y el mensaje se
    manda igual: el recado no depende de él.
  */
  const pedido = envio.orderId
    ? await prisma.order.findUnique({
        where: { id: envio.orderId },
        select: { id: true, orderNumber: true, updatedAt: true },
      })
    : null;

  return (
    <>
      <Acuse lado="telefono" ids={[id]} abierto />
      <PageHeader
        title={enlace ? "Enlace de la tablet" : "Mandar este mensaje"}
        description={
          enlace ? envio.cliente ?? "Comprueba el destino antes de abrirlo." : envio.cliente
            ? `Para ${envio.cliente}${envio.creadoPor ? ` · lo preparó ${envio.creadoPor}` : ""}`
            : "Elige el chat al compartirlo."
        }
      />

      {envio.enviadoAt && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-600/10 px-4 py-3 text-sm">
          <Clock className="size-4 shrink-0 text-emerald-700" />
          <span>
            {enlace ? "Enlace utilizado" : "Mensaje preparado"} · {formatDateTime(envio.enviadoAt)}
          </span>
        </p>
      )}

      {enlace ? <AbrirEnlace id={id} texto={envio.texto} /> : envio.orderId && ["estado", "cobro"].includes(envio.motivo ?? "") &&
        (!pedido || pedido.updatedAt > new Date(envio.createdAt)) ?
        <p role="alert" className="rounded-xl border p-4">El pedido cambió. Prepara un mensaje nuevo desde el pedido.</p> :
        <SacarElMensaje envio={envio} />}

      {pedido && (
        <Button asChild variant="outline" className="mt-4 w-full">
          <Link href={`/sistema/pedidos/${pedido.id}`}>
            <ArrowLeft className="size-4" /> Ver el pedido {pedido.orderNumber}
          </Link>
        </Button>
      )}

      <Button asChild variant="ghost" className="mt-2 w-full">
        <Link href="/sistema/enviar">Volver a la bandeja</Link>
      </Button>
    </>
  );
}
