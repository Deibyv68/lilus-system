import { NextResponse } from "next/server";
import { denyIfAnonymous } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { pendientesEnBandeja } from "@/lib/bandeja";

export const dynamic = "force-dynamic";

/**
 * «Dame el que acaba de llegar, y con qué pedidos puedo casarlo.»
 *
 * ── Por qué es una ruta aparte de /pendientes ──
 *
 * Porque las dos preguntas tienen ritmos opuestos. `/pendientes` se llama
 * cada diez segundos para siempre, así que tiene que costar casi nada: un
 * conteo y una fecha. Esta se llama cuando de verdad llegó algo —unas
 * cuantas veces al día— y entonces sí puede traer la lista de pedidos.
 *
 * Juntarlas habría significado mandar treinta pedidos ocho mil veces al
 * día para que ocho mil veces no sirvieran de nada.
 *
 * ── Por qué el más nuevo y no el más viejo ──
 *
 * Porque el emergente sale justo cuando uno entra, y lo que esa persona
 * espera ver es lo que acaba de compartir desde el teléfono, no un
 * comprobante de anteayer que nadie asignó. Los viejos se van resolviendo
 * detrás, uno por uno, a medida que se cierra cada emergente.
 */
export async function GET() {
  const denegado = await denyIfAnonymous();
  if (denegado) return denegado;

  const [pendientes, pedidos] = await Promise.all([
    pendientesEnBandeja(),
    prisma.order.findMany({
      /* Los mismos que ofrecen la bandeja y la pantalla de compartir. */
      where: { status: { not: "CANCELLED" } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 30,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        customer: { select: { name: true } },
        comprobantes: { select: { aceptado: true, montoConfirmado: true } },
      },
    }),
  ]);

  return NextResponse.json(
    {
      pendiente: pendientes[0] ?? null,
      /* Cuántos quedan no se manda desde aquí: lo lleva la insignia, que
         el reloj de /api/bandeja/pendientes mantiene al día. Mandarlo
         también desde aquí serían dos números que pueden discrepar. */
      pedidos: pedidos.map((p) => ({
        id: p.id,
        orderNumber: p.orderNumber,
        status: p.status,
        total: p.total,
        createdAt: p.createdAt.toISOString(),
        cliente: p.customer.name,
        comprobantes: p.comprobantes,
      })),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
