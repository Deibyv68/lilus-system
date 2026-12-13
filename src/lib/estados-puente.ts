import "server-only";
import { prisma } from "./prisma";

export type Lado = "telefono" | "tablet";
const prefijo = (lado: Lado) => "puente:acuse:" + lado + ":";

export async function estadosPuente(lado: Lado, ids: string[]): Promise<Record<string, string>> {
  const inicio = prefijo(lado);
  const filas = await prisma.setting.findMany({ where: { key: { in: ids.map(id => inicio + id) } } });
  return Object.fromEntries(filas.map(f => [f.key.slice(inicio.length), f.value]));
}

// Un acuse solo se registra desde la pantalla receptora visible, nunca al precargar la ruta.
export async function acusar(lado: Lado, ids: string[], abierto: boolean) {
  const filtro = { id: { in: ids } };
  const filas = lado === "tablet"
    ? await prisma.comprobantePendiente.findMany({ where: filtro, select: { id: true } })
    : await prisma.envioPendiente.findMany({ where: filtro, select: { id: true } });
  const previos = await estadosPuente(lado, ids);
  const faltan = filas.filter(f => !previos[f.id] || (abierto && previos[f.id] !== "Abierto"));
  if (!faltan.length) return false;
  await prisma.$transaction(faltan.map(({ id }) => {
    const key = prefijo(lado) + id;
    return prisma.setting.upsert({ where: { key },
      create: { key, value: abierto ? "Abierto" : "Recibido" },
      update: abierto ? { value: "Abierto" } : {},
    });
  }));
  return true;
}

export async function limpiarAcuses(lado: Lado, dias: number) {
  await prisma.setting.deleteMany({ where: {
    key: { startsWith: prefijo(lado) }, updatedAt: { lt: new Date(Date.now() - dias * 86400000) },
  } });
}
