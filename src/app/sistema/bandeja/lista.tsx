"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FileText, Trash2, Link2, ZoomIn } from "lucide-react";
import { cn } from "@/lib/utils";
import { useKiosco } from "@/lib/kiosco";
import {
  ComprobanteArriba,
  ComprobanteEnGrande,
} from "@/components/comprobante-en-miniatura";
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
import { ElegirPedido, type PedidoParaElegir } from "@/components/elegir-pedido";
import { useBandeja } from "@/components/aviso-de-bandeja";
import { formatDateTime } from "@/lib/format";
import type { PendienteEnBandeja } from "@/lib/bandeja";
import { asignarPendienteAction, descartarPendienteAction } from "./actions";

/**
 * La bandeja: lo que llegó, en grande, para darle pedido.
 *
 * ── Por qué las miniaturas son grandes ──
 *
 * Porque la pregunta que hay que contestar está escrita dentro de la
 * imagen. Un comprobante de banco lleva el nombre de quien pagó en letra
 * pequeña, y una miniatura de las de siempre obliga a abrir cada una para
 * saber cuál es cuál. Grandes, casi siempre se lee el nombre sin tocar
 * nada, y el visor queda para cuando la foto salió torcida.
 *
 * ── Por qué el pedido se elige en un diálogo ──
 *
 * Porque son dos listas y no pueden estar en pantalla a la vez: la de
 * comprobantes que esperan y la de pedidos donde ponerlos. Puestas una al
 * lado de la otra en una tablet de 800 px de ancho, las dos quedan
 * estrechas y la de pedidos pierde el buscador de vista.
 */
export function ListaDeBandeja({
  pendientes,
  pedidos,
  dias,
}: {
  pendientes: PendienteEnBandeja[];
  pedidos: PedidoParaElegir[];
  dias: number;
}) {
  /* Cuál se está mirando a pantalla completa, cuál se está asignando y
     cuál se está a punto de tirar. Tres cosas distintas, tres estados: un
     solo «seleccionado» acabaría abriendo el visor al querer descartar. */
  const [mirando, setMirando] = useState<PendienteEnBandeja | null>(null);
  const [asignando, setAsignando] = useState<PendienteEnBandeja | null>(null);
  const [tirando, setTirando] = useState<PendienteEnBandeja | null>(null);
  const [trabajando, empezar] = useTransition();
  const enKiosco = useKiosco();
  const contenido = useRef<HTMLDivElement>(null);

  /*
    La insignia del menú se entera sola cada diez segundos, pero eso aquí
    no vale: quien acaba de asignar un comprobante mira el menú y lo ve
    todavía en rojo. Se le pide la cuenta a la vuelta de cada acción, que
    es cuando se sabe que cambió.
  */
  const { comprobarYa } = useBandeja();

  function descartar(p: PendienteEnBandeja) {
    empezar(async () => {
      const r = await descartarPendienteAction(p.id);
      setTirando(null);
      if (r.ok) {
        toast.success("Descartado");
        comprobarYa();
      } else {
        toast.error(r.error ?? "No se pudo descartar");
      }
    });
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {pendientes.map((p) => (
          <li
            key={p.id}
            className="flex flex-col overflow-hidden rounded-2xl border bg-card"
          >
            {/*
              La imagen es el botón de abrir el visor.

              Toda ella, no un icono en una esquina: en una pantalla táctil
              el gesto natural sobre una foto es tocarla, y acertarle a un
              icono de 16 px con el dedo no lo es.
            */}
            {p.tipo === "application/pdf" ? (
              <button
                type="button"
                onClick={() => setMirando(p)}
                className="flex h-56 w-full flex-col items-center justify-center gap-2 border-b bg-muted/40 transition-colors hover:bg-muted"
              >
                <FileText className="size-10 text-muted-foreground" />
                <span className="text-sm font-medium">Comprobante en PDF</span>
                <span className="text-2xs text-muted-foreground">
                  Toca para abrirlo
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMirando(p)}
                className="group relative h-56 w-full border-b bg-white"
                aria-label="Ver el comprobante en grande"
              >
                {/*
                  Con <img> y no con next/image, por lo mismo que en la
                  pantalla de compartir: el optimizador pide la imagen
                  desde el servidor, sin la cookie de sesión, y esta ruta
                  le responde 404. El navegador sí la lleva.
                */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/compartido/${p.archivo}`}
                  alt="Comprobante recibido"
                  className="size-full object-contain"
                />
                <span className="absolute right-2 top-2 rounded-md bg-black/55 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <ZoomIn className="size-4" />
                </span>
              </button>
            )}

            <div className="flex flex-1 flex-col gap-3 p-3">
              <div className="text-xs text-muted-foreground">
                <p>
                  {formatDateTime(p.createdAt)}
                  {p.creadoPor ? ` · ${p.creadoPor}` : ""}
                </p>
                {/*
                  El texto que venía con lo compartido.

                  WhatsApp a veces pone ahí el nombre de quien mandó la
                  imagen, que es media respuesta a la única pregunta de
                  esta pantalla. Cuando no pone nada, no se enseña nada.
                */}
                {p.texto && (
                  <p className="mt-1 line-clamp-2 italic text-foreground/70">
                    “{p.texto}”
                  </p>
                )}
              </div>

              <div className="mt-auto flex gap-2">
                <Button
                  type="button"
                  className="flex-1"
                  onClick={() => setAsignando(p)}
                  disabled={trabajando}
                >
                  <Link2 className="size-4" /> Asignar a un pedido
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Descartar este comprobante"
                  onClick={() => setTirando(p)}
                  disabled={trabajando}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <p className="mt-6 text-2xs text-muted-foreground">
        Lo que nadie asigne se borra solo a los {dias} días.
      </p>

      <PreviewLightbox
        open={mirando !== null}
        onClose={() => setMirando(null)}
        imageUrl={mirando ? `/api/compartido/${mirando.archivo}` : ""}
        pdfUrl={
          mirando?.tipo === "application/pdf"
            ? `/api/compartido/${mirando.archivo}`
            : undefined
        }
        title="Comprobante recibido"
      />

      {/*
        Elegir el pedido.

        Mismo reparto del alto que el emergente de la tablet, y por el
        mismo motivo: con el teclado abierto en una pantalla de 1280 px,
        un diálogo que crece con su contenido se sale por arriba y se
        acaba buscando el pedido sin ver de qué comprobante se trata.
        Cabecera clavada, miniatura, buscador clavado, y scroll solo en
        la lista.
      */}
      <Dialog
        open={asignando !== null}
        onOpenChange={(abierto) => !abierto && setAsignando(null)}
      >
        <DialogContent
          ref={contenido}
          className={cn(
            "flex w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden p-0",
            "sm:max-w-none min-[821px]:w-full min-[821px]:max-w-xl!",
            /* En horizontal, el mismo reparto que el emergente: la
               captura de pie a la izquierda y la lista a su lado. */
            "min-[900px]:landscape:max-w-4xl! min-[900px]:landscape:flex-row",
            enKiosco ? "max-h-[calc(100%-2rem)]" : "max-h-[calc(100dvh-2rem)]"
          )}
          /* Sin teclado al abrir: en la tablet subía solo y tapaba media
             pantalla antes de que nadie hubiera mirado la imagen. */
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
            /* Y el foco al propio diálogo: sin esto se queda en el botón
               de fuera que lo abrió, que ya está oculto a los lectores. */
            contenido.current?.focus({ preventScroll: true });
          }}
          /* Con el visor abierto, escape cierra el visor y nada más: los
             dos escuchan la tecla y si no, se cerraría todo de golpe. */
          onEscapeKeyDown={(e) => {
            if (mirando) {
              e.preventDefault();
              setMirando(null);
            }
          }}
        >
          {asignando && (
            <>
              {/* La imagen a toda altura. Solo en horizontal; en vertical
                  no aparece y manda la miniatura de siempre. */}
              <ComprobanteEnGrande
                imagen={`/api/compartido/${asignando.archivo}`}
                esPdf={asignando.tipo === "application/pdf"}
                onVer={() => setMirando(asignando)}
              />

              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
                  <DialogTitle className="text-base leading-tight">
                    ¿De qué pedido es?
                  </DialogTitle>
                  <DialogDescription className="truncate text-xs">
                    {asignando.texto
                      ? `“${asignando.texto}”`
                      : "Busca por nombre de la clienta o por número."}
                  </DialogDescription>
                  {/* Quién lo mandó y cuándo, en los dos giros. Estaba
                      al lado de la miniatura, y la miniatura ya no
                      existe: la imagen ocupa ahora el ancho entero y no
                      deja hueco a su derecha para letra pequeña. */}
                  <p className="truncate text-2xs text-muted-foreground">
                    {asignando.creadoPor
                      ? `${asignando.creadoPor} · ${formatDateTime(asignando.createdAt)}`
                      : formatDateTime(asignando.createdAt)}
                    {" · toca la imagen para ampliarla"}
                  </p>
                </DialogHeader>

                {/* En vertical, la imagen a todo lo ancho y debajo de
                    la cabecera. Se esconde sola en horizontal, donde
                    manda la de pie de aquí arriba. */}
                <ComprobanteArriba
                  imagen={`/api/compartido/${asignando.archivo}`}
                  esPdf={asignando.tipo === "application/pdf"}
                  onVer={() => setMirando(asignando)}
                />

                <ElegirPedido
                  variante="columna"
                  pedidos={pedidos}
                  onElegir={async (orderId) => {
                    const r = await asignarPendienteAction(
                      asignando.id,
                      orderId
                    );
                    if (r.ok) {
                      setAsignando(null);
                      toast.success("Comprobante asignado");
                      comprobarYa();
                    }
                    return r;
                  }}
                />
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Descartar */}
      <Dialog
        open={tirando !== null}
        onOpenChange={(abierto) => !abierto && setTirando(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Descartar este comprobante?</DialogTitle>
            <DialogDescription>
              Se borra la imagen y no hay vuelta atrás. Hazlo solo si llegó por
              error o es la captura equivocada — si es de un pedido, mejor
              asígnalo.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              onClick={() => setTirando(null)}
              disabled={trabajando}
            >
              Mejor no
            </Button>
            <Button
              variant="destructive"
              onClick={() => tirando && descartar(tirando)}
              disabled={trabajando}
            >
              <Trash2 className="size-4" /> Sí, descartar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
