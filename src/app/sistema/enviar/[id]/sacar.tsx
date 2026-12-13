"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Share2, MessageCircle, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useKiosco } from "@/lib/kiosco";
import type { EnvioParaMandar } from "@/lib/envios-al-telefono";
import { marcarEnviadoAction, mensajeVigenteAction } from "../actions";

/**
 * Los tres botones que sacan el mensaje del teléfono.
 *
 * ── Por qué tres y no uno ──
 *
 * Porque son tres caminos con dueños distintos.
 *
 * «Compartir…» abre el menú de Android y sirve para todo: WhatsApp,
 * Instagram, Telegram, un correo. Es el único que puede llevar la imagen
 * adjunta, y el único que exige que lo dispare un dedo — Android no abre
 * ese menú si la llamada no cuelga de un toque, y esa es la razón de que
 * aquí no haya ningún `await` antes de llamarlo.
 *
 * «WhatsApp al cliente» va directo al chat correcto sin pasar por el
 * menú, que es dos toques menos y, sobre todo, cero posibilidades de
 * mandarle a la persona equivocada el mensaje de otra. Solo aparece si
 * tenemos el número.
 *
 * «Copiar» es la salida de emergencia: la clienta escribe por Instagram,
 * o el menú de compartir no ofrece lo que hace falta.
 *
 * ── Qué significa la marca de «enviado» ──
 *
 * Que se sacó de esta pantalla, no que llegó. Los tres botones la ponen,
 * incluido copiar, porque ninguno de los tres puede saber más: el menú de
 * Android no devuelve a dónde fue, y nadie copia un mensaje para no
 * mandarlo. Prometer «entregado» sería mentir en el único sitio donde
 * alguien iría a comprobarlo.
 */
export function SacarElMensaje({ envio }: { envio: EnvioParaMandar }) {
  const [copiado, setCopiado] = useState(false);
  const enKiosco = useKiosco();

  const hayTexto = envio.texto.trim().length > 0;
  const waUrl = envio.telefono
    ? `https://wa.me/${envio.telefono}${hayTexto ? `?text=${encodeURIComponent(envio.texto)}` : ""}`
    : `https://wa.me/?text=${encodeURIComponent(envio.texto)}`;

  /*
    Se apunta sin esperar.

    Igual que en el resto del sistema: esperar la respuesta del servidor
    antes de abrir WhatsApp convertiría el `window.open` en algo que ya no
    cuelga del toque, y el navegador lo bloquearía por emergente. Si el
    apunte falla se pierde una marca; al revés, se perdería el mensaje.
  */
  function anotar() {
    void marcarEnviadoAction(envio.id);
  }

  /**
   * El menú de compartir de Android.
   *
   * Nada de `await` antes de `navigator.share`: Android solo abre ese
   * menú si la llamada sale del mismo gesto que la provocó, y cualquier
   * espera en medio rompe esa cadena. Por eso la imagen, si la hay, se
   * pide y se adjunta DENTRO de la promesa que ya arrancó — y si tarda,
   * tarda el menú, no se pierde.
   */
  async function vigente() {
    if (!envio.orderId) return true;
    try {
      if (await mensajeVigenteAction(envio.id)) return true;
      toast.error("El pedido cambió. Vuelve a preparar el mensaje.");
    } catch {
      toast.error("No se pudo verificar el pedido. Revisa la conexión.");
    }
    return false;
  }

  async function compartir() {
    if (!(await vigente())) return;
    const datos: ShareData = { text: envio.texto };

    const promesa = envio.archivo
      ? (async () => {
          try {
            const res = await fetch(`/api/envio/${envio.id}/imagen`);
            if (!res.ok) throw new Error("no se pudo leer la imagen");
            const blob = await res.blob();
            const nombre = envio.archivo!.split("/").pop() ?? "imagen";
            const archivo = new File([blob], nombre, {
              type: envio.tipo ?? blob.type,
            });
            /*
              `canShare` y no la esperanza: hay teléfonos que comparten
              texto pero no archivos, y pasarle un archivo a los que no
              pueden hace que falle todo el compartir, texto incluido.
              Mejor mandar solo el texto que no mandar nada.
            */
            if (navigator.canShare?.({ files: [archivo] })) {
              return { ...datos, files: [archivo] } as ShareData;
            }
          } catch {
            // Sin imagen, pero con el mensaje: es lo que importa.
          }
          return datos;
        })()
      : Promise.resolve(datos);

    promesa
      .then((d) => navigator.share(d))
      .then(() => anotar())
      .catch((e: unknown) => {
        /*
          Cancelar el menú lanza AbortError, y eso no es un fallo: es
          alguien que cambió de idea. Decirle «no se pudo compartir» por
          haberse arrepentido sería acusarlo de un error que no cometió.
        */
        if (e instanceof DOMException && e.name === "AbortError") return;
        toast.error("No se pudo abrir el menú de compartir", {
          description: "Prueba con el botón de WhatsApp o copia el texto.",
        });
      });
  }

  async function copiar() {
    if (!(await vigente())) return;
    try {
      await navigator.clipboard.writeText(envio.texto);
      setCopiado(true);
      anotar();
      toast.success("Mensaje copiado");
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  return (
    <div className="space-y-4">
      {/* El mensaje, tal cual va a salir */}
      <div className="rounded-2xl border bg-card p-4">
        <p className="mb-2 text-xs text-muted-foreground">El mensaje</p>
        {hayTexto ? (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
            {envio.texto}
          </p>
        ) : (
          <p className="text-sm italic text-muted-foreground">
            Sin texto: esto solo abre el chat.
          </p>
        )}

        {envio.archivo && (
          <div className="mt-3 border-t pt-3">
            <p className="mb-2 text-xs text-muted-foreground">Va con esta imagen</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/envio/${envio.id}/imagen`}
              alt="Imagen que acompaña al mensaje"
              className="mx-auto max-h-64 rounded-md border bg-white object-contain"
            />
          </div>
        )}
      </div>

      {enKiosco ? (
        /*
          En la tablet se dice, no se esconde.

          Aquí se puede llegar: basta con tocar el enlace de la lista. Y si
          los botones estuvieran y no hicieran nada, la conclusión sería
          «esto está roto» — cuando lo que pasa es que esta pantalla es del
          teléfono. Decirlo convierte un fallo aparente en una instrucción.
        */
        <div className="rounded-2xl border border-dashed bg-muted/30 p-4 text-sm leading-relaxed">
          <p className="font-medium">Esto se manda desde el teléfono.</p>
          <p className="mt-1 text-muted-foreground">
            En la tablet no hay WhatsApp ni menú de compartir. El aviso ya
            salió: busca en el teléfono la notificación «Mensaje listo para
            enviar». Si hace falta, aquí abajo puedes copiar el texto.
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full"
            onClick={copiar}
            disabled={!hayTexto}
          >
            {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copiado ? "Copiado" : "Copiar el texto"}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {/*
            Botones altos a propósito: esto se toca con el pulgar, de pie,
            probablemente con la otra mano ocupada.
          */}
          <Button
            type="button"
            className="h-14 w-full text-base"
            onClick={compartir}
            disabled={!hayTexto && !envio.archivo}
          >
            <Share2 className="size-5" /> Compartir…
          </Button>

          {envio.telefono && (
            <Button
              onClick={async () => {
                if (!(await vigente())) return;
                anotar();
                window.location.assign(waUrl);
              }}
              className="h-14 w-full bg-green-600 text-base text-white hover:bg-green-700"
            >
                <MessageCircle className="size-5" />
                WhatsApp a {envio.cliente?.split(" ")[0] ?? "la clienta"}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            className="h-12 w-full"
            onClick={copiar}
            disabled={!hayTexto}
          >
            {copiado ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copiado ? "Copiado" : "Copiar texto"}
          </Button>
        </div>
      )}
    </div>
  );
}
