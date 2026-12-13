import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { prisma } from "./prisma";
import { guardar, leer, borrar } from "./almacen";
import { avisarPorPush, type AvisoPush } from "./avisos-push";
import { MOTIVO_ENLACE } from "./destino-kiosco";

/**
 * Mensajes que la tablet prepara y el teléfono manda.
 *
 * ── El reparto ──
 *
 * Escribir el mensaje es trabajo de pantalla grande: hay que mirar el
 * pedido, el estado, la guía, lo que falta por cobrar. Sacarlo es trabajo
 * de teléfono: ahí están WhatsApp, Instagram y la conversación.
 *
 * La tablet no puede hacer la segunda parte ni acercándose. En el kiosco
 * un `wa.me` abre la web de WhatsApp pidiendo un código QR —y la cuenta
 * está en el teléfono— y `navigator.share` no tiene menú al que llamar.
 * Antes de esto, ese botón en la tablet simplemente no servía para nada.
 *
 * ── Qué viaja y qué no ──
 *
 * El recado entero vive en la base; el push es solo el aviso. Eso es a
 * propósito: un aviso se pierde —el teléfono sin datos, la notificación
 * barrida sin mirar— y si el mensaje existiera únicamente dentro del
 * aviso, se perdería con él. Guardado, lo único que se pierde es el
 * atajo, y para eso está la lista de /sistema/enviar.
 *
 * La excepción es el botón de WhatsApp de la propia notificación, que sí
 * lleva el texto dentro, armado como dirección de `wa.me`. No tiene otra
 * forma de funcionar: el trabajador de servicio no puede leer la base, y
 * si tuviera que preguntar antes de abrir WhatsApp ya no sería un toque.
 * Es una copia del mensaje, no la fuente; la fuente sigue en la base.
 */

/**
 * Lo que vive un recado antes de barrerse.
 *
 * Siete días, bastante menos que los treinta de la bandeja, y por una
 * razón: un mensaje de estado de pedido caduca de verdad. «Tu pedido ya
 * salió» mandado nueve días tarde es peor que no mandarlo. Si lleva una
 * semana ahí sin que nadie lo saque, ya no hay que sacarlo.
 */
export const DIAS_DE_ENVIO = 7;

const TOPE = 40;

// ──────────────────────────────────────────────────────────
// La imagen, cuando la hay
// ──────────────────────────────────────────────────────────

/*
  Bajo su propio prefijo y no con los comprobantes.

  Un comprobante es un documento bancario que se guarda porque es la
  prueba de un pago. Esto es una imagen de paso que se borra en una
  semana. Mezclarlas haría que cualquier limpieza de una tocara a la
  otra, y una de las dos no se puede perder.
*/
function clave(archivo: string): string {
  return `envios/${path.basename(archivo)}`;
}

const TIPOS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** 8 MB, lo mismo que un comprobante: es el tope de lo que un teléfono manda sin pelear. */
export const TAMANO_MAXIMO = 8 * 1024 * 1024;

export async function guardarImagenDeEnvio(
  file: File
): Promise<{ archivo: string; tipo: string }> {
  const extension = TIPOS[file.type];
  if (!extension) throw new Error("Solo se puede adjuntar una imagen o un PDF");
  if (file.size === 0) throw new Error("El archivo llegó vacío");
  if (file.size > TAMANO_MAXIMO) throw new Error("El archivo pesa más de 8 MB");

  // El nombre lo pone el servidor, como en todo lo que se guarda aquí: un
  // nombre que viene de fuera puede traer `../`.
  const archivo = `${randomUUID()}.${extension}`;
  await guardar(clave(archivo), new Uint8Array(await file.arrayBuffer()), file.type);
  return { archivo, tipo: file.type };
}

export async function leerImagenDeEnvio(archivo: string) {
  return leer(clave(archivo));
}

// ──────────────────────────────────────────────────────────
// Los recados
// ──────────────────────────────────────────────────────────

export type EnvioParaMandar = {
  id: string;
  texto: string;
  archivo: string | null;
  tipo: string | null;
  telefono: string | null;
  orderId: string | null;
  cliente: string | null;
  motivo: string | null;
  creadoPor: string | null;
  enviadoAt: string | null;
  createdAt: string;
};

function aEnvio(f: {
  id: string;
  texto: string;
  archivo: string | null;
  tipo: string | null;
  telefono: string | null;
  orderId: string | null;
  cliente: string | null;
  motivo: string | null;
  creadoPor: string | null;
  enviadoAt: Date | null;
  createdAt: Date;
}): EnvioParaMandar {
  return {
    ...f,
    enviadoAt: f.enviadoAt?.toISOString() ?? null,
    createdAt: f.createdAt.toISOString(),
  };
}

/**
 * El aviso que se le manda al teléfono por un recado.
 *
 * Aparte de `crearEnvio` porque es lo único de aquí que se puede
 * comprobar sin tocar la base ni mandar nada: son todo decisiones sobre
 * un texto —qué entra en las dos líneas, si el botón de WhatsApp cabe— y
 * son justo las que se rompen en silencio.
 */
export function avisoDeEnvio(
  id: string,
  p: {
    texto: string;
    telefono?: string | null;
    cliente?: string | null;
    motivo?: string | null;
  }
): AvisoPush {
  /*
    El cuerpo del aviso es un adelanto, no el mensaje.

    Caben dos líneas en una notificación de Android, así que se pone para
    quién es y por dónde empieza — lo justo para saber si hay que sacarlo
    ahora o después de comer. La primera línea del mensaje suele ser el
    saludo, que no dice nada, así que se salta lo que esté en blanco.
  */
  const adelanto =
    p.texto
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)[1] ?? p.texto.trim().split("\n")[0] ?? "";

  const cuerpo = [
    p.cliente ? `Para ${p.cliente}` : "Sin destinatario guardado",
    adelanto.slice(0, 90),
  ]
    .filter(Boolean)
    .join(" · ");

  /*
    Los botones de la notificación: el atajo que convierte esto en un toque.

    ── Por qué hace falta un atajo ──

    El camino largo es: suena el aviso, se toca, abre la pantalla del
    recado, se toca «WhatsApp al cliente», abre el chat. Tres toques y dos
    pantallas para mandar un mensaje que ya estaba escrito.

    Lo que la gente espera al tocar un aviso es que el aviso ya sepa qué
    quería. Y casi siempre sí lo sabe: hay un número guardado y el mensaje
    va a WhatsApp. Ese caso cabe en un botón, y desde la pantalla de
    bloqueo lleva al chat correcto con el texto puesto.

    ── Por qué la dirección se arma aquí y no en el teléfono ──

    Porque el trabajador de servicio no puede consultar la base: vive
    fuera de la página y lo único que tiene es lo que venga en el sobre.
    Si tuviera que pedir el recado antes de abrir WhatsApp, abriría una
    ventana en medio —que es justo la pantalla que estamos evitando— o
    haría una consulta que puede fallar sin red.

    ── Y lo que no cabe ──

    Un mensaje muy largo dentro de una dirección puede pasarse de los 4 KB
    que admite un push, y pasarse significa que el aviso no llega. Así que
    se mide: si no cabe, se manda el aviso de siempre, sin botones, y el
    teléfono abre la pantalla donde el mensaje entero está guardado. Un
    toque más, pero llega.
  */
  const hayTexto = p.texto.trim().length > 0;
  const wa = p.telefono
    ? `https://wa.me/${p.telefono}${hayTexto ? `?text=${encodeURIComponent(p.texto)}` : ""}`
    : null;

  const extra =
    wa && Buffer.byteLength(wa, "utf8") < 3400
      ? { wa, sacado: `/api/envio/${id}/sacado` }
      : undefined;

  /* «WhatsApp a Carmen» cabe en un botón de Android; el nombre completo
     no, y recortado a la mitad se lee peor que sin nombre. */
  const nombreCorto = p.cliente?.trim().split(/\s+/)[0] ?? null;

  /*
    Un enlace no es un mensaje, y no se anuncia como tal.

    Los enlaces del kiosco se dejan por este mismo camino —son algo que
    la tablet prepara y el teléfono recoge— pero no hay cliente ni texto
    que mandar: lo que hay es una dirección que abrir. Decir «mensaje
    listo para enviar» y enseñar un adelanto del texto sería describir
    otra cosa.
  */
  const esEnlace = p.motivo === MOTIVO_ENLACE;

  return {
    titulo: esEnlace ? "Enlace de LILUS" : "📤 Mensaje listo para enviar",
    cuerpo: esEnlace ? "Abre la bandeja para ver el enlace." : cuerpo,
    url: `/sistema/enviar/${id}`,
    acciones: extra
      ? [
          {
            accion: "whatsapp",
            titulo: nombreCorto
              ? `WhatsApp a ${nombreCorto}`
              : "WhatsApp al cliente",
          },
          { accion: "otra", titulo: "Otra app" },
        ]
      : undefined,
    extra,
    /*
      Grupo propio por recado, y no uno común.

      Dos avisos con la misma etiqueta se reemplazan. Para tres ventas
      seguidas eso está bien —con ver que hay ventas basta— pero aquí
      cada aviso es un mensaje distinto que hay que sacar, y uno tapando
      al otro es un mensaje que no sale.
    */
    grupo: `enviar-${id}`,
  };
}

/**
 * Dejar un mensaje para que el teléfono lo mande, y avisarle.
 *
 * El aviso sale por Web Push y solo por ahí. No va también por Firebase
 * como los avisos de venta, porque ese camino lleva a la app de Android,
 * que tiene sus propias pantallas y no conoce `/sistema/enviar/<id>`: el
 * aviso llegaría y al tocarlo no habría nada.
 *
 * Que el aviso falle no tumba nada. El recado ya está guardado y se ve en
 * la lista; lo único que se pierde es el atajo.
 */
export async function crearEnvio(p: {
  /**
   * El `updatedAt` del pedido cuando se armó el mensaje.
   *
   * Si llega, se comprueba contra la base antes de guardar: entre que la
   * tablet compone el recado y alguien lo manda pueden pasar minutos, y
   * en ese rato el pedido puede haber cambiado de estado o de dirección.
   * Mandar el texto viejo sería decirle al cliente algo que ya no es
   * cierto.
   */
  version?: string;
  texto: string;
  archivo?: string | null;
  tipo?: string | null;
  telefono?: string | null;
  orderId?: string | null;
  cliente?: string | null;
  motivo?: string | null;
  creadoPor?: string | null;
}): Promise<{ id: string }> {
  const fila = await prisma.$transaction(async (tx) => {
    if (p.orderId && p.version) {
      const pedido = await tx.order.findUnique({
        where: { id: p.orderId },
        select: { updatedAt: true },
      });
      if (!pedido || pedido.updatedAt.toISOString() !== p.version)
        throw new Error("El pedido cambió mientras se preparaba el mensaje.");
    }
    return tx.envioPendiente.create({
      data: {
        /*
          Nunca por detrás de la versión del pedido.

          El reloj de la tablet y el de la laptop no van al segundo, y si
          el recado quedara fechado antes que el pedido que lo motivó, la
          lista lo ordenaría encima de cosas más viejas y el aviso de
          «algo nuevo» no lo vería pasar.
        */
        createdAt: new Date(
          Math.max(Date.now(), p.version ? Date.parse(p.version) : 0)
        ),
        texto: p.texto,
        archivo: p.archivo ?? null,
        tipo: p.tipo ?? null,
        telefono: p.telefono ?? null,
        orderId: p.orderId ?? null,
        cliente: p.cliente ?? null,
        motivo: p.motivo ?? null,
        creadoPor: p.creadoPor ?? null,
      },
      select: { id: true },
    });
  });

  try {
    await avisarPorPush(avisoDeEnvio(fila.id, p));
  } catch (e) {
    console.error("[enviar] No se pudo avisar al teléfono:", e);
  }

  return fila;
}

export async function envioPorId(id: string): Promise<EnvioParaMandar | null> {
  const fila = await prisma.envioPendiente.findUnique({ where: { id } });
  return fila ? aEnvio(fila) : null;
}

/**
 * Los de siempre: sin mandar primero, los nuevos arriba.
 *
 * El orden de `enviadoAt` ascendente pone los nulos delante, que es justo
 * lo que hace falta: lo que está sin mandar es lo único que pide algo.
 * (En SQLite los nulos van primero en ascendente, así que no hace falta
 * pedirlo aparte — y el `nulls:` de Prisma no lo soporta en SQLite.)
 */
export async function enviosRecientes(): Promise<EnvioParaMandar[]> {
  const filas = await prisma.envioPendiente.findMany({
    orderBy: [{ enviadoAt: "asc" }, { createdAt: "desc" }],
    take: TOPE,
  });
  return filas.map(aEnvio);
}

export async function enviosSinMandar(): Promise<number> {
  return prisma.envioPendiente.count({ where: { enviadoAt: null } });
}

/**
 * Apuntar que ya salió.
 *
 * Se llama al tocar cualquiera de los botones de la pantalla del teléfono
 * —compartir, WhatsApp, copiar— porque los tres sacan el mensaje de la
 * pantalla y ninguno de los tres puede confirmar que de verdad se mandó:
 * el menú de compartir no devuelve nada útil y copiar es un paso previo.
 *
 * O sea que esto significa «se sacó», no «se entregó». Es la misma
 * honestidad que el historial del pedido, donde dice «mensaje preparado».
 */
export async function marcarEnviado(id: string): Promise<boolean> {
  const cambio = await prisma.envioPendiente.updateMany({
    where: { id, enviadoAt: null },
    data: { enviadoAt: new Date() },
  });
  /*
    Devuelve si ESTA llamada fue la que lo marcó.

    El mismo recado se marca desde dos sitios —el botón de la pantalla y
    el del propio aviso en el teléfono— y los dos pueden llegar. El
    `where` con `enviadoAt: null` hace que solo uno cuente; saber cuál
    evita que el segundo recargue la lista y mueva lo que se está
    mirando.
  */
  return cambio.count > 0;
}

/** Barrer los viejos, con su imagen si la llevaban. */
export async function limpiarEnvios(): Promise<number> {
  const limite = new Date(Date.now() - DIAS_DE_ENVIO * 24 * 60 * 60 * 1000);

  const viejos = await prisma.envioPendiente.findMany({
    where: { createdAt: { lt: limite } },
    select: { id: true, archivo: true },
  });
  if (viejos.length === 0) return 0;

  await prisma.envioPendiente.deleteMany({
    where: { id: { in: viejos.map((v) => v.id) } },
  });

  for (const viejo of viejos) {
    if (!viejo.archivo) continue;
    try {
      await borrar(clave(viejo.archivo));
    } catch (e) {
      console.error("[enviar] No se pudo borrar una imagen caducada:", e);
    }
  }

  return viejos.length;
}
