"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FileText, Trash2, Link2, ZoomIn } from "lucide-react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { useKiosco } from "@/lib/kiosco";
import { ElegirDondeVaLaUbicacion } from "../ubicacion/elegir";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Acuse } from "./acuse";
import { VisorDocumento } from "@/components/visor-documento";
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
  estados,
  pedidos,
  dias,
}: {
  pendientes: PendienteEnBandeja[];
  estados: Record<string, string>;
  pedidos: (PedidoParaElegir & { conDireccion: boolean })[];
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
            {p.ubicacion ? (
              <button type="button" className="flex h-56 w-full flex-col items-center justify-center gap-2 border-b bg-muted/40 p-4 hover:bg-muted"
                onClick={() => setAsignando(p)} disabled={trabajando}>
                <MapPin className="size-9 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Ubicación recibida</span>
                <span className="line-clamp-2 font-medium">{p.ubicacion.calle || "Punto en el mapa"}</span>
                <span className="font-mono text-xs">{p.ubicacion.lat.toFixed(5)}, {p.ubicacion.lng.toFixed(5)}</span>
                <span className="text-xs underline">Ver mapa y elegir pedido</span>
              </button>
            ) : p.tipo === "application/pdf" ? (
              <button
                type="button"
                onClick={() => setMirando(p)}
                className="flex h-56 w-full flex-col items-center justify-center gap-2 border-b bg-muted/40 transition-colors hover:bg-muted"
              >
                <FileText className="size-10 text-muted-foreground" />
                <span className="text-sm font-medium">Documento PDF</span>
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
                  alt="Imagen recibida"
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
                  {estados[p.id] ?? "Pendiente"} · {formatDateTime(p.createdAt)}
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
                  <Link2 className="size-4" /> {p.ubicacion ? "Asignar a un pedido" : "Asignar como pago"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={p.ubicacion ? "Descartar ubicación" : "Descartar comprobante"}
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

      {(mirando || asignando) && <Acuse lado="tablet" ids={[(mirando ?? asignando)!.id]} abierto />}
      <Dialog open={!!mirando} onOpenChange={open => { if (!open) setMirando(null); }}>
        <DialogContent className="sm:max-w-3xl max-h-[88dvh] overflow-y-auto">
          <DialogTitle>Archivo recibido</DialogTitle>
          <DialogDescription>Comprueba el contenido antes de asignarlo como pago.</DialogDescription>
          {mirando && <VisorDocumento url={`/api/compartido/${mirando.archivo}`} />}
        </DialogContent>
      </Dialog>

      {/* Elegir el pedido */}
      <Dialog
        open={asignando !== null}
        onOpenChange={(abierto) => !abierto && setAsignando(null)}
      >
        <DialogContent
          ref={contenido}
          className={cn(
            "max-w-lg overflow-y-auto",
            /*
              `dvh` y no `vh`, y en el kiosco el alto del contenedor.

              En la tablet la barra del navegador aparece y desaparece:
              con `vh` el diálogo se mide contra la pantalla entera y los
              botones de abajo quedan debajo de la barra, fuera de
              alcance. En modo kiosco no hay barra, pero sí un
              contenedor, y ahí lo que vale es su alto.
            */
            enKiosco ? "max-h-[calc(100%-2rem)]" : "max-h-[calc(100dvh-2rem)]"
          )}
          /* Sin teclado al abrir: en la tablet subía solo y tapaba media
             pantalla antes de que nadie hubiera mirado lo que llegó. */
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
        >
          <DialogHeader>
            <DialogTitle>¿De qué pedido es?</DialogTitle>
            <DialogDescription>
              Busca por nombre de la clienta o por número de pedido.
            </DialogDescription>
          </DialogHeader>

          {asignando?.ubicacion ? (
            <ElegirDondeVaLaUbicacion
              key={asignando.id}
              lat={asignando.ubicacion.lat}
              lng={asignando.ubicacion.lng}
              calleDelMapa={asignando.ubicacion.calle}
              postalDelMapa={asignando.ubicacion.postal}
              pedidos={pedidos.filter(p => p.conDireccion)}
              asignar={async (orderId, reemplazar) => {
                const r = await asignarPendienteAction(asignando.id, orderId, reemplazar);
                if (r.ok) {
                  setAsignando(null);
                  toast.success("Ubicación asignada al pedido");
                  comprobarYa();
                }
                return r;
              }}
            />
          ) : asignando && (
            <ElegirPedido
              pedidos={pedidos}
              onElegir={async (orderId) => {
                const r = await asignarPendienteAction(asignando.id, orderId);
                if (r.ok) {
                  setAsignando(null);
                  toast.success("Comprobante asignado");
                  comprobarYa();
                }
                return r;
              }}
              encabezado={
                asignando.tipo === "application/pdf" ? undefined : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/compartido/${asignando.archivo}`}
                    alt="Comprobante que se está asignando"
                    className="mx-auto max-h-48 rounded-md border bg-white object-contain"
                  />
                )
              }
            />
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
            <DialogTitle>{tirando?.ubicacion ? "¿Descartar esta ubicación?" : "¿Descartar este comprobante?"}</DialogTitle>
            <DialogDescription>
              Se eliminará de la bandeja sin asignar a ningún pedido. Esta acción no se puede deshacer.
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
