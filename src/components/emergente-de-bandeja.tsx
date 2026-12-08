"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PreviewLightbox } from "@/components/preview-lightbox";
import {
  ComprobanteArriba,
  ComprobanteEnGrande,
} from "@/components/comprobante-en-miniatura";
import { ElegirPedido, type PedidoParaElegir } from "@/components/elegir-pedido";
import { useBandeja } from "@/components/aviso-de-bandeja";
import { useKiosco } from "@/lib/kiosco";
import { formatDateTime } from "@/lib/format";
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
 * ── Cómo se reparte el alto ──
 *
 * En columna, y con una sola zona que se desplaza: la lista de pedidos.
 *
 * No es gratuito. En la tablet (800 × 1280) la primera versión medía 1177
 * px de alto y no cabía; al tocar el buscador salía el teclado y el
 * diálogo se iba por arriba, así que se buscaba el pedido sin ver qué
 * comprobante se estaba asignando. Ahora el alto está tapado contra el de
 * la pantalla y lo que se encoge es lo único que puede encogerse.
 *
 * El tope se mide distinto según dónde esté. En el kiosco, el bloque que
 * contiene a los `fixed` es el `<body>`, que ya viene descontando la
 * barra y el teclado, así que `100%` es justo el hueco visible. Fuera del
 * kiosco no hay tal cosa y hay que preguntarle a la ventana con `dvh`.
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
  const [mirando, setMirando] = useState(false);

  const contenido = useRef<HTMLDivElement>(null);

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
      setMirando(false);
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
    setMirando(false);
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

  /*
    Lo que vino escrito con la imagen, en una línea bajo el título.

    WhatsApp suele poner ahí el nombre de quien mandó la captura, que es
    media respuesta a la única pregunta de esta pantalla. Estaba debajo
    de la imagen, o sea a mitad del diálogo y por debajo del pliegue en
    cuanto salía el teclado: justo donde no se lee.
  */
  const pista = [
    pendiente.texto ? `“${pendiente.texto}”` : null,
    quedan > 0 ? `queda${quedan === 1 ? "" : "n"} ${quedan} más` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <Dialog
        open
        onOpenChange={(abierto) => {
          if (!abierto) dejarloParaDespues();
        }}
      >
        <DialogContent
          ref={contenido}
          className={cn(
            /*
              En vertical angosto ocupa casi todo el ancho. Una caja
              centrada de 576 px dentro de una pantalla de 800 deja la
              lista de pedidos en una columna estrecha con los nombres
              cortados, y márgenes gordos a los lados que no hacen nada.
            */
            "flex w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden p-0",
            "sm:max-w-none min-[821px]:w-full min-[821px]:max-w-xl!",
            /*
              En horizontal, dos columnas y más ancho.

              Una tablet apaisada tiene alto de sobra y ancho contado, y
              una captura de banco es exactamente al revés. Puesta de pie
              a la izquierda se lee sin abrir nada y, de paso, la lista de
              pedidos se queda con toda la altura en vez de empezar por
              debajo de una miniatura.
            */
            "min-[900px]:landscape:max-w-4xl! min-[900px]:landscape:flex-row",
            enKiosco
              ? "max-h-[calc(100%-2rem)]"
              : "max-h-[calc(100dvh-2rem)]"
          )}
          /*
            Sin teclado al abrir.

            Radix enfoca lo primero que encuentra. En una tablet, si eso
            acaba siendo el buscador, el teclado sube solo y se come media
            pantalla antes de que nadie haya mirado la imagen. Así que con
            dedo el foco va al propio diálogo —escape y tabulador siguen
            yendo donde deben— y con ratón, al buscador.
          */
          onOpenAutoFocus={(e) => {
            const tactil =
              enKiosco ||
              (typeof window !== "undefined" &&
                window.matchMedia?.("(pointer: coarse)").matches);
            e.preventDefault();
            if (!tactil) {
              /* Con ratón sí conviene el buscador listo para escribir:
                 sin esto el foco cae en la miniatura y teclear no hace
                 nada. */
              const campo = contenido.current?.querySelector(
                "[data-buscador='pedidos']"
              );
              if (campo instanceof HTMLElement) {
                campo.focus({ preventScroll: true });
                return;
              }
            }
            contenido.current?.focus({ preventScroll: true });
          }}
          /*
            Un toque fuera no lo cierra.

            En una tablet de mostrador, el dedo aterriza donde aterriza.
            Lo que esta pantalla pide —decir de quién es un pago— no
            puede desaparecer por un roce; para irse están el botón de
            «Después» y la tecla de escape, que son decisiones y no
            accidentes.
          */
          onPointerDownOutside={(e) => e.preventDefault()}
          /* Con el visor abierto, escape cierra el visor y nada más: los
             dos escuchan la tecla y si no, se cerraría todo de golpe. */
          onEscapeKeyDown={(e) => {
            if (mirando) {
              e.preventDefault();
              setMirando(false);
            }
          }}
        >
          {paso === "tirar" ? (
            <div className="p-5">
              <DialogHeader className="pr-8">
                <DialogTitle>¿Descartar este comprobante?</DialogTitle>
                <DialogDescription>
                  Se borra la imagen y no hay vuelta atrás. Hazlo solo si llegó
                  por error o es la captura equivocada — si es de un pedido,
                  mejor asígnalo.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-5 flex-col gap-2 sm:flex-row">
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
            </div>
          ) : (
            <>
              {/* La imagen a toda altura. Solo en horizontal; en vertical
                  no aparece y manda la miniatura de siempre. */}
              <ComprobanteEnGrande
                imagen={imagen}
                esPdf={esPdf}
                onVer={() => setMirando(true)}
              />

              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Cabecera, clavada arriba: es lo que dice qué estás
                  mirando, y es lo primero que se perdía al subir el
                  teclado. */}
              <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
                <DialogTitle className="text-base leading-tight">
                  Llegó un comprobante
                </DialogTitle>
                <DialogDescription className="truncate text-xs">
                  {pista || "Dime de qué pedido es."}
                </DialogDescription>
                {/* Quién lo mandó y cuándo, en los dos giros. Estaba al
                    lado de la miniatura, y la miniatura ya no existe: la
                    imagen ocupa ahora el ancho entero y no deja hueco a
                    su derecha para letra pequeña. */}
                <p className="truncate text-2xs text-muted-foreground">
                  {pendiente.creadoPor
                    ? `${pendiente.creadoPor} · ${formatDateTime(pendiente.createdAt)}`
                    : formatDateTime(pendiente.createdAt)}
                  {" · toca la imagen para ampliarla"}
                </p>
              </DialogHeader>

              {/* En vertical, la imagen a todo lo ancho y debajo de la
                  cabecera. Se esconde sola en horizontal, donde manda la
                  de pie de aquí arriba. */}
              <ComprobanteArriba
                imagen={imagen}
                esPdf={esPdf}
                onVer={() => setMirando(true)}
              />

              {/* Buscador clavado, lista con su propio scroll. */}
              <ElegirPedido
                /*
                  Una `key` por comprobante, y no es cosmética.

                  El buscador guarda lo que se escribió dentro de
                  `ElegirPedido`. Al encadenar, el siguiente comprobante
                  aparecía con el nombre del anterior todavía puesto y la
                  lista filtrada a ese único pedido — o sea, el pago de
                  una clienta delante del pedido de otra, a un toque de
                  asignarse mal. Cambiando la `key`, React lo monta de
                  cero y el buscador sale vacío, como la primera vez.
                */
                key={id}
                variante="columna"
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
              />

              {/*
                Las dos salidas, pequeñas y abajo del todo.

                Pequeñas a propósito: lo que hay que hacer con esto es
                asignarlo, y el buscador de arriba ya es el camino grande.
                Pero tienen que estar — sin «Después» el emergente sería
                una trampa cuando entra alguien a la tienda, y sin
                «Descartar» una captura que llegó por error obligaría a ir
                a la bandeja a mano.
              */}
              <DialogFooter className="shrink-0 flex-row justify-between gap-2 border-t px-4 py-2">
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
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <PreviewLightbox
        open={mirando}
        onClose={() => setMirando(false)}
        imageUrl={imagen}
        pdfUrl={esPdf ? imagen : undefined}
        title="Comprobante recibido"
      />
    </>
  );
}
