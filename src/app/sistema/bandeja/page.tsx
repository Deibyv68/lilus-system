import { Pestanas } from "./pestanas";
import { Acuse, ArchivoParaTablet } from "./acuse";
import { estadosPuente } from "@/lib/estados-puente";
import { Inbox } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/page-header";
import { pendientesEnBandeja, DIAS_EN_BANDEJA } from "@/lib/bandeja";
import { ListaDeBandeja } from "./lista";
import { CuentaDeBandeja } from "@/components/aviso-de-bandeja";

export const dynamic = "force-dynamic";

export const metadata = { title: "Bandeja" };

/**
 * Los comprobantes que llegaron al teléfono y esperan pedido.
 *
 * ── Para quién es esta pantalla ──
 *
 * Para la tablet del mostrador. El teléfono recibe la captura por
 * WhatsApp y la empuja aquí con un toque; el trabajo de decir de quién es
 * se hace aquí, en grande, con el teclado al lado para buscar por nombre.
 *
 * En un teléfono también se ve bien —no hay nada que lo impida— pero no
 * es para lo que existe: si estás en el teléfono, la pantalla de elegir
 * pedido ya te sale al compartir y no hace falta pasar por aquí.
 *
 * ── Por qué los pedidos se cargan aquí y no al asignar ──
 *
 * Porque quien asigna lo hace en tanda, de tres en tres, y pedir la lista
 * de pedidos cada vez metería una espera en medio de cada asignación.
 * Treinta pedidos son cuatro kilobytes.
 */
export default async function Bandeja() {
  const [pendientes, pedidos] = await Promise.all([
    pendientesEnBandeja(),
    prisma.order.findMany({
      /* Los mismos que ofrece la pantalla de compartir, por lo mismo que
         explica allí: cancelados fuera, y los últimos treinta. */
      where: { status: { not: "CANCELLED" } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 30,
      select: {
        id: true,
        shippingAddressId: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        customer: { select: { name: true } },
        comprobantes: { select: { aceptado: true, montoConfirmado: true } },
      },
    }),
  ]);

  const estados = await estadosPuente("tablet", pendientes.map(p => p.id));
  return (
    <>
      {/* Le pasa al menú la cuenta de verdad: ver la nota en el componente. */}
      <CuentaDeBandeja n={pendientes.length} />

      <PageHeader
        title="Bandeja"
        description={
          pendientes.length === 0
            ? "Aquí llegan ubicaciones, comprobantes y archivos del teléfono."
            : `${pendientes.length} pendiente${pendientes.length === 1 ? "" : "s"} por asignar.`
        }
      />

      <Pestanas />
      <ArchivoParaTablet />
      <Acuse lado="tablet" ids={pendientes.map(p => p.id)} />
      {pendientes.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
          <Inbox className="mx-auto mb-3 size-10 text-muted-foreground/40" />
          <p className="font-medium">La bandeja está vacía</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Envía una foto, un PDF o una ubicación desde el teléfono.
          </p>
        </div>
      ) : (
        <ListaDeBandeja
          estados={estados}
          pendientes={pendientes}
          dias={DIAS_EN_BANDEJA}
          pedidos={pedidos.map((p) => ({
            id: p.id,
            conDireccion: !!p.shippingAddressId,
            orderNumber: p.orderNumber,
            status: p.status,
            total: p.total,
            createdAt: p.createdAt.toISOString(),
            cliente: p.customer.name,
            comprobantes: p.comprobantes,
          }))}
        />
      )}
    </>
  );
}
