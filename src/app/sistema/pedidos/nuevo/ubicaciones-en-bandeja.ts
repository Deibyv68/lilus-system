"use server";

import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { TIPO_UBICACION, leerUbicacion } from "@/lib/ubicacion-bandeja";

/**
 * Las ubicaciones que llegaron del teléfono y todavía no son de nadie.
 *
 * ── Por qué una acción y no una ruta ──
 *
 * Porque solo la mira el formulario de pedido nuevo, que ya es un
 * componente de cliente dentro del panel. Una ruta de API querría su
 * propio guardia, su propio `no-store` y su propio contrato; una acción
 * hereda la sesión y el tipo de lo que devuelve.
 *
 * ── Por qué solo las ubicaciones ──
 *
 * La bandeja mezcla dos cosas que llegan por la misma puerta: capturas de
 * pago e ubicaciones. En el paso de la dirección, enseñar comprobantes
 * sería ruido — y peor, invitaría a tocarlos donde no se pueden asignar.
 *
 * ── Por qué no se reservan aquí ──
 *
 * Porque el pedido todavía no existe. Elegir una ubicación en este paso
 * solo rellena el formulario; si el pedido no llega a crearse, la
 * ubicación tiene que seguir en la bandeja para la próxima. Se marca como
 * usada al guardar el pedido, que es cuando hay un `orderId` al que
 * atarla. Ver `createOrderAction`.
 */
export type UbicacionPendiente = {
  id: string;
  lat: number;
  lng: number;
  calle: string | null;
  postal: string | null;
  creadoPor: string | null;
  createdAt: string;
};

/** Un tope: si hay más de esto en la bandeja, el problema es otro. */
const TOPE = 20;

export async function ubicacionesEnBandejaAction(): Promise<UbicacionPendiente[]> {
  await requireUser();

  const filas = await prisma.comprobantePendiente.findMany({
    where: { asignadoA: null, tipo: TIPO_UBICACION },
    orderBy: { createdAt: "desc" },
    take: TOPE,
  });

  const salida: UbicacionPendiente[] = [];
  for (const f of filas) {
    /*
      Lo que no se entiende, no se enseña.

      El texto es JSON escrito por otra pantalla y validado al entrar,
      pero una fila vieja de antes de un cambio de formato llegaría aquí
      igual. Enseñar «ubicación rota» no ayuda a nadie en mitad de un
      pedido; la bandeja ya tiene su botón de descartar.
    */
    const punto = leerUbicacion(f.texto);
    if (!punto) continue;
    salida.push({
      id: f.id,
      lat: punto.lat,
      lng: punto.lng,
      calle: punto.calle,
      postal: punto.postal,
      creadoPor: f.creadoPor,
      createdAt: f.createdAt.toISOString(),
    });
  }
  return salida;
}
