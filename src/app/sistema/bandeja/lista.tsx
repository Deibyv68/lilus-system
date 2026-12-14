"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { FileText, Trash2, Link2, ZoomIn } from "lucide-react";
import { cn } from "@/lib/utils";
import { useKiosco } from "@/lib/kiosco";
import { ElegirDondeVaLaUbicacion } from "../ubicacion/elegir";
import { LienzoDeMapa } from "@/app/sistema/pedidos/[id]/mapa-mini";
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
import {
  ComprobanteArriba,
  ComprobanteEnGrande,
} from "@/components/comprobante-en-miniatura";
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
              /*
                El mapa es la miniatura, por lo mismo que la foto lo es
                del comprobante: la pregunta que hay que contestar está
                dentro.

                Antes había un alfiler gris y dos líneas de coordenadas.
                «-0,20112, -78,48901» no le dice a nadie si el punto cayó
                en el barrio correcto, así que había que abrir cada
                tarjeta para enterarse. Con el mapa, de un vistazo se sabe
                cuál es cuál, y la que cayó en otra ciudad salta sola.
              */
              <button
                type="button"
                className="group relative h-56 w-full border-b bg-muted"
                onClick={() => setAsignando(p)}
                disabled={trabajando}
                aria-label={`Elegir el pedido de la ubicación ${p.ubicacion.calle || "recibida"}`}
              >
                <LienzoDeMapa lat={p.ubicacion.lat} lng={p.ubicacion.lng} />
                {/*
                  La capa de encima se come el toque del mapa.

                  Sin ella Leaflet se queda el gesto y el botón no llega a
                  dispararse: un mapa que no abre nada.
                */}
                <span className="absolute inset-0 transition-colors group-hover:bg-black/5" />
                {/*
                  La calle, encima del mapa y legible sobre cualquier
                  tesela: el degradado la separa del dibujo sin taparlo.

                  Arriba y no abajo porque abajo a la derecha va la
                  atribución de OpenStreetMap, que no se puede quitar y
                  se montaba justo encima de las coordenadas.
                */}
                <span className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 via-black/45 to-transparent px-3 pb-6 pt-2 text-left">
                  <span className="block text-2xs text-white/80">
                    Ubicación recibida
                  </span>
                  <span className="line-clamp-2 text-sm font-medium text-white">
                    {p.ubicacion.calle || "Punto en el mapa"}
                  </span>
                  <span className="block font-mono text-2xs text-white/70">
                    {p.ubicacion.lat.toFixed(5)}, {p.ubicacion.lng.toFixed(5)}
                  </span>
                </span>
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
            "flex w-[calc(100%-1.5rem)] max-w-none flex-col gap-0 overflow-hidden p-0",
            "sm:max-w-none min-[821px]:w-full min-[821px]:max-w-xl!",
            /*
              En horizontal, lo que llegó de pie a la izquierda y la lista
              a su lado — el mismo reparto que el emergente.

              Vale para las dos cosas que caen en la bandeja: la captura
              del comprobante y el mapa de la ubicación. La pregunta es la
              misma, mirar y decir de quién es.
            */
            "min-[900px]:landscape:max-w-4xl! min-[900px]:landscape:flex-row",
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
          /* Con el visor abierto, escape cierra el visor y nada más: los
             dos escuchan la tecla y si no, se cerraría todo de golpe. */
          onEscapeKeyDown={(e) => {
            if (mirando) {
              e.preventDefault();
              setMirando(null);
            }
          }}
        >
          {asignando?.ubicacion ? (
            <ElegirDondeVaLaUbicacion
                key={asignando.id}
                lat={asignando.ubicacion.lat}
                lng={asignando.ubicacion.lng}
                calleDelMapa={asignando.ubicacion.calle}
                postalDelMapa={asignando.ubicacion.postal}
                pedidos={pedidos.filter((p) => p.conDireccion)}
                cabecera={
                  <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
                    <DialogTitle className="text-base leading-tight">
                      ¿De qué pedido es esta ubicación?
                    </DialogTitle>
                    <DialogDescription className="truncate text-xs">
                      {asignando.ubicacion.calle ??
                        "El mapa no supo el nombre de la calle."}
                    </DialogDescription>
                    {/* Quién la mandó y cuándo, igual que en el
                        comprobante. */}
                    <p className="truncate text-2xs text-muted-foreground">
                      {asignando.creadoPor
                        ? `${asignando.creadoPor} · ${formatDateTime(asignando.createdAt)}`
                        : formatDateTime(asignando.createdAt)}
                      {" · solo salen los pedidos con dirección"}
                    </p>
                  </DialogHeader>
                }
                asignar={async (orderId, reemplazar) => {
                  const r = await asignarPendienteAction(
                    asignando.id,
                    orderId,
                    reemplazar
                  );
                  if (r.ok) {
                    setAsignando(null);
                    toast.success("Ubicación asignada al pedido");
                    comprobarYa();
                  }
                  return r;
                }}
              />
          ) : (
            asignando && (
              <>
                {/* La imagen a toda altura. Solo en horizontal; en
                    vertical no aparece y manda la de aquí abajo. */}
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
                    {/* Quién lo mandó y cuándo, en los dos giros. */}
                    <p className="truncate text-2xs text-muted-foreground">
                      {asignando.creadoPor
                        ? `${asignando.creadoPor} · ${formatDateTime(asignando.createdAt)}`
                        : formatDateTime(asignando.createdAt)}
                      {" · toca la imagen para ampliarla"}
                    </p>
                  </DialogHeader>

                  {/* En vertical, la imagen a todo lo ancho bajo la
                      cabecera. Se esconde sola en horizontal. */}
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
            )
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
