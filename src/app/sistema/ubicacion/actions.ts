"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { datosUbicacion, guardarUbicacion, type UbicacionRecibida } from "@/lib/ubicacion-bandeja";

export async function mandarUbicacionAction(ubicacion: UbicacionRecibida, solicitud: string) {
  const usuario = await requireUser();
  const punto = datosUbicacion.safeParse(ubicacion);
  if (!punto.success || !/^[a-f0-9-]{36}$/i.test(solicitud)) {
    return { ok: false, error: "Revisa la ubicación y vuelve a compartirla." };
  }
  await guardarUbicacion(prisma, usuario, punto.data, solicitud);
  revalidatePath("/sistema/bandeja");
  return { ok: true };
}
