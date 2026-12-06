import { NextResponse } from "next/server";
import { currentUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { leerImagenDeEnvio } from "@/lib/envios-al-telefono";

export const dynamic = "force-dynamic";

/**
 * La imagen que acompaña a un mensaje por mandar.
 *
 * ── Por qué por el id del recado y no por el nombre del archivo ──
 *
 * Porque así no hay nombre de archivo que adivinar ni que validar: se
 * pide el recado, y el recado dice cuál es su imagen. El nombre lo puso
 * el servidor y nunca sale a la calle.
 *
 * ── Quién puede ──
 *
 * Solo con sesión del panel. La imagen puede ser cualquier cosa que se
 * vaya a mandar a una clienta, y eso no se sirve a quien acierte una
 * dirección.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const usuario = await currentUser();
  // 404 y no 403, igual que las otras rutas de archivos: un 403
  // confirmaría que ahí hay algo.
  if (!usuario) return new NextResponse(null, { status: 404 });

  const { id } = await params;
  const envio = await prisma.envioPendiente.findUnique({
    where: { id },
    select: { archivo: true, tipo: true },
  });
  if (!envio?.archivo) return new NextResponse(null, { status: 404 });

  const encontrado = await leerImagenDeEnvio(envio.archivo);
  if (!encontrado) return new NextResponse(null, { status: 404 });

  return new NextResponse(encontrado.bytes as unknown as BodyInit, {
    headers: {
      "content-type": envio.tipo ?? encontrado.tipo,
      "content-length": String(encontrado.tamano),
      "cache-control": "no-store, private",
      "content-disposition": "inline",
    },
  });
}
