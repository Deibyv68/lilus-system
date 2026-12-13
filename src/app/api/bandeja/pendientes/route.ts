import { limpiarAcuses } from "@/lib/estados-puente";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { denyIfAnonymous } from "@/lib/guard";
import { resumenDeBandeja, limpiarBandeja, DIAS_EN_BANDEJA } from "@/lib/bandeja";
import { limpiarEnvios, DIAS_DE_ENVIO } from "@/lib/envios-al-telefono";

export const dynamic = "force-dynamic";

/**
 * «¿Hay algo nuevo en la bandeja?» — la pregunta que hace la tablet.
 *
 * ── Por qué preguntar y no esperar un aviso ──
 *
 * Porque en la tablet no hay quien lo mande. El kiosco es un Chromium de
 * Debian sin servicio de push: nunca va a recibir una notificación, por
 * mucho que el código la envíe. Y sin esto, un comprobante que llega
 * desde el teléfono se quedaría ahí hasta que alguien, por su cuenta,
 * decidiera ir a mirar la bandeja — o sea, hasta que se acordara.
 *
 * Así que la tablet pregunta cada diez segundos. No es elegante, pero es
 * lo que hay, y lo que cuesta es esta consulta: un `count` sobre una
 * tabla con un índice y una fila más. Al lado de cualquier página del
 * panel, nada.
 *
 * ── Por qué no SSE ──
 *
 * Una conexión abierta de forma permanente contra una laptop que hace de
 * servidor, atravesando el túnel de Cloudflare, tiene más formas de
 * romperse en silencio que de funcionar: el túnel corta las conexiones
 * largas, y una conexión muerta que parece viva es peor que no tener
 * nada, porque nadie se entera de que dejó de avisar. Una pregunta que
 * falla se reintenta a los diez segundos y se arregla sola.
 *
 * ── Lo que devuelve ──
 *
 * El número, para la insignia; y la fecha de la última, que es lo que
 * permite cantar solo cuando hay algo nuevo de verdad. Con el número
 * suelto, asignar una y recibir otra daría el mismo total y el aviso se
 * perdería.
 */

/*
  La limpieza se cuelga de aquí.

  No hay cron dentro de la app ni hace falta: esta ruta se llama cada diez
  segundos siempre que alguien tenga el panel abierto, así que es el latido
  más fiable que existe en este sistema. El guardia de abajo lo convierte
  en «una vez por hora» — con el servicio corriendo de forma continua, un
  valor en memoria basta y no hace falta otra tabla para apuntarlo.

  Si el servidor se reinicia, el guardia se olvida y se barre una vez más
  de la cuenta. Barrer dos veces no hace nada: la segunda no encuentra
  nada que barrer.
*/
const CADA = 60 * 60 * 1000;
let ultimaLimpieza = 0;

async function barrerSiToca() {
  const ahora = Date.now();
  if (ahora - ultimaLimpieza < CADA) return;
  ultimaLimpieza = ahora;

  try {
    const [bandeja, envios] = await Promise.all([
      limpiarBandeja(),
      limpiarEnvios(),
      limpiarAcuses("telefono", DIAS_DE_ENVIO),
      limpiarAcuses("tablet", DIAS_EN_BANDEJA),
    ]);
    if (bandeja || envios) {
      console.log(
        `[puente] Barrido: ${bandeja} pendiente(s) y ${envios} envío(s) caducados.`
      );
    }
  } catch (e) {
    // Que la limpieza falle no puede romper la pregunta: lo que se pierde
    // es espacio en disco, y lo que se rompería es el aviso.
    console.error("[puente] Falló el barrido:", e);
  }
}

export async function GET() {
  const denegado = await denyIfAnonymous();
  if (denegado) return denegado;

  const [resumen, salida] = await Promise.all([
    resumenDeBandeja(),
    prisma.envioPendiente.findFirst({ where: { enviadoAt: null }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);

  /*
    Sin esperarlo.

    La respuesta tiene que salir ya: hay alguien contándola cada diez
    segundos y un barrido puede tardar lo que tarde en borrar treinta
    archivos. Lo único que se pierde si el proceso se corta en medio es
    que se barra la hora que viene.
  */
  void barrerSiToca();

  return NextResponse.json({ ...resumen, salida: salida?.createdAt.toISOString() ?? null }, {
    headers: { "cache-control": "no-store" },
  });
}
