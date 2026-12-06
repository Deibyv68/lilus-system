"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ElegirPedido, type PedidoParaElegir } from "@/components/elegir-pedido";
import { useBandeja } from "@/components/aviso-de-bandeja";
import { useKiosco } from "@/lib/kiosco";
import type { PendienteEnBandeja } from "@/lib/bandeja";
import {
  asignarPendienteAction,
  descartarPendienteAction,
} from "@/app/sistema/bandeja/actions";

/**
 * El emergente de la tablet: llegó un comprobante, dile de quién es.
 *
 * ── Por qué una pantalla entera y no un aviso ──
 *
 * Porque la tablet del mostrador no está haciendo otra cosa. Vive con el
 * panel abierto en la misma página durante horas, y lo único que de
 * verdad le pasa en el día es esto: entra una captura de pago y hay que
 * decir a qué pedido corresponde.
 *
 * Un toast en una esquina está pensado para no molestar a quien está
 * trabajando. Aquí no hay a quién no molestar — hay una pantalla en un
 * mostrador y alguien que pasa por delante. Un aviso discreto que se va
 * solo a los quince segundos es, en esa pantalla, un aviso que no existió.
 *
 * ── Por qué trae el buscador dentro ──
 *
 * Porque si no, esto sería un cartel. El trabajo entero son dos cosas:
 * mirar la imagen y encontrar el pedido. Las dos caben aquí, así que el
 * comprobante se resuelve sin salir del sitio donde apareció: ni navegar,
 * ni volver, ni perder de vista cuál era.
 *
 * ── Por qué encadena ──
 *
 * Porque llegan de dos en dos: alguien mira el chat después de un rato y
 * comparte las tres capturas que se habían acumulado. Resuelto uno, se
 * pide el siguiente y el emergente se queda; cuando no quedan, se cierra
 * solo. Sin esto, el segundo quedaría tapado detrás del primero y nadie
 * sabría que estaba ahí.
 *
 * ── Y en el teléfono ──
 *
 * Aquí no sale. En el teléfono quien comparte el comprobante ya pasa por
 * la pantalla de elegir pedido, y encima es casi siempre la misma persona
 * que lo acaba de mandar: plantarle una pantalla encima sería avisarle de
 * algo que acaba de hacer. Ahí el aviso es el toast de `aviso-de-bandeja`.
 */

type Siguiente = {
  pendiente: PendienteEnBandeja | null;
  pedidos: PedidoParaElegir[];
};

export function EmergenteDeBandeja() {
  const { llamada, pendientes, comprobarYa } = useBandeja();
  const enKiosco = useKiosco();
  const router = useRouter();

  const [datos, setDatos] = useState<Siguiente | null>(null);
  const [paso, setPaso] = useState<"elegir" | "tirar">("elegir");
  const [trabajando, setTrabajando] = useState(false);

  /*
    ¿Hay uno en pantalla ahora mismo? En un ref y puesto desde un efecto,
    por lo mismo que en el proveedor: lo lee el efecto de la llamada, y
    meterlo en sus dependencias lo dispararía al abrir y al cerrar.
  */
  const hayUno = useRef(false);
  useEffect(() => {
    hayUno.current = datos?.pendiente != null;
  }, [datos]);

  /** Pedir el que toca. Si no queda ninguno, se cierra. */
  const traer = useCallback(async () => {
    try {
      const res = await fetch("/api/bandeja/siguiente", { cache: "no-store" });
      if (!res.ok) return;
      const d: Siguiente = await res.json();
      setPaso("elegir");
      setDatos(d.pendiente ? d : null);
    } catch {
      /*
        Sin ruido, como en el proveedor: esto falla cuando se cae el wifi
        del local, y para eso está la insignia. Lo que se pierde es el
        emergente de esta vez, no el comprobante.
      */
    }
  }, []);

  useEffect(() => {
    if (!enKiosco) return;
    /* En el primer pintado `llamada` vale 0: no ha llegado nada todavía,
       solo se está montando la página. Abrir aquí el emergente haría que
       la tablet se encontrara con uno cada vez que alguien recarga. */
    if (llamada === 0) return;

    /*
      Si ya hay uno en pantalla, no se toca.

      Cambiar el comprobante que alguien tiene delante a media búsqueda
      es lo peor que podría hacer esta pantalla: el nombre que acaba de
      escribir dejaría de corresponder a la imagen. El que entró espera
      su turno, y el «quedan N» del título ya lo está contando.
    */
    if (hayUno.current) return;
    void traer();
  }, [llamada, enKiosco, traer]);

  const pendiente = datos?.pendiente ?? null;
  if (!pendiente || !datos) return null;

  /*
    Cuántos esperan detrás de este.

    Sale de la cuenta de la insignia y no de la que vino con el
    comprobante, porque la insignia es la que está viva: la refresca el
    mismo reloj que abre esta pantalla y cada acción que se hace aquí. La
    del `fetch` era exacta al traerlo y se queda vieja en cuanto entra
    otro — y entran de dos en dos.
  */
  const quedan = Math.max(0, pendientes - 1);
  const esPdf = pendiente.tipo === "application/pdf";
  const imagen = `/api/compartido/${pendiente.archivo}`;
  /* Sacado aquí fuera porque TypeScript no se lleva lo que ya sabe de
     `pendiente` al cuerpo de una función declarada: para él, esa función
     podría llamarse antes del `return null` de arriba. */
  const id = pendiente.id;

  /** Cerrar y no seguir la cadena: la insignia se queda puesta. */
  function dejarloParaDespues() {
    setDatos(null);
    comprobarYa();
  }

  function descartar() {
    setTrabajando(true);
    void (async () => {
      const r = await descartarPendienteAction(id);
      setTrabajando(false);
      if (!r.ok) {
        toast.error(r.error ?? "No se pudo descartar");
        setPaso("elegir");
        return;
      }
      toast.success("Descartado");
      comprobarYa();
      router.refresh();
      await traer();
    })();
  }

  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) dejarloParaDespues();
      }}
    >
      <DialogContent
        className="max-h-[92vh] max-w-xl overflow-y-auto"
        /*
          Un toque fuera no lo cierra.

          En una tablet de mostrador, el dedo aterriza donde aterriza. Lo
          que esta pantalla pide —decir de quién es un pago— no puede
          desaparecer por un roce; para irse están el botón de «Después» y
          la tecla de escape, que son decisiones y no accidentes.
        */
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        {paso === "tirar" ? (
          <>
            <DialogHeader>
              <DialogTitle>¿Descartar este comprobante?</DialogTitle>
              <DialogDescription>
                Se borra la imagen y no hay vuelta atrás. Hazlo solo si llegó
                por error o es la captura equivocada — si es de un pedido,
                mejor asígnalo.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                onClick={() => setPaso("elegir")}
                disabled={trabajando}
              >
                Mejor no
              </Button>
              <Button
                variant="destructive"
                onClick={descartar}
                disabled={trabajando}
              >
                <Trash2 className="size-4" /> Sí, descartar
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Llegó un comprobante</DialogTitle>
              <DialogDescription>
                Dime de qué pedido es. Busca por nombre de la clienta o por
                número.
                {quedan > 0 &&
                  ` Después de este queda${quedan === 1 ? "" : "n"} ${quedan} más.`}
              </DialogDescription>
            </DialogHeader>

            <ElegirPedido
              /*
                Una `key` por comprobante, y no es cosmética.

                El buscador guarda lo que se escribió dentro de
                `ElegirPedido`. Al encadenar, el siguiente comprobante
                aparecía con el nombre del anterior todavía puesto y la
                lista filtrada a ese único pedido — o sea, el pago de una
                clienta delante del pedido de otra, a un toque de
                asignarse mal. Cambiando la `key`, React lo monta de cero
                y el buscador sale vacío, como la primera vez.
              */
              key={id}
              pedidos={datos.pedidos}
              onElegir={async (orderId) => {
                const r = await asignarPendienteAction(id, orderId);
                if (r.ok) {
                  toast.success("Comprobante asignado");
                  comprobarYa();
                  /* La bandeja de detrás, si estaba abierta, y el pedido. */
                  router.refresh();
                  /* Y el siguiente, que es lo que hace que esto encadene. */
                  await traer();
                }
                return r;
              }}
              encabezado={
                <div className="space-y-2">
                  {esPdf ? (
                    <div className="flex flex-col items-center gap-2 rounded-md border bg-muted/40 py-8">
                      <FileText className="size-10 text-muted-foreground" />
                      <span className="text-sm font-medium">
                        Comprobante en PDF
                      </span>
                    </div>
                  ) : (
                    /*
                      Con <img> y no con next/image, por lo mismo que en la
                      bandeja: el optimizador pide la imagen desde el
                      servidor, sin la cookie de sesión, y esa ruta le
                      responde 404.
                    */
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imagen}
                      alt="Comprobante recibido"
                      className="mx-auto max-h-64 rounded-md border bg-white object-contain"
                    />
                  )}

                  {/*
                    El texto que venía con lo compartido, si venía alguno.

                    Vale la pena enseñarlo aquí y no solo en la bandeja:
                    WhatsApp suele poner el nombre de quien mandó la
                    imagen, y eso es media respuesta a la única pregunta
                    de esta pantalla antes de mirar la captura.
                  */}
                  {pendiente.texto && (
                    <p className="line-clamp-2 text-center text-xs italic text-muted-foreground">
                      “{pendiente.texto}”
                    </p>
                  )}
                </div>
              }
            />

            {/*
              Las dos salidas, pequeñas y abajo.

              Pequeñas a propósito: lo que hay que hacer con esto es
              asignarlo, y el buscador de arriba ya es el camino grande.
              Pero tienen que estar — sin «Después» el emergente sería una
              trampa cuando entra alguien a la tienda, y sin «Descartar»
              una captura que llegó por error obligaría a ir a la bandeja
              a mano.
            */}
            <DialogFooter className="flex-row justify-between gap-2 border-t pt-3">
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setPaso("tirar")}
                disabled={trabajando}
              >
                <Trash2 className="size-4" /> Descartar
              </Button>
              <Button variant="outline" size="sm" onClick={dejarloParaDespues}>
                Después
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
