"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Inbox, Check, MapPin, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useBandeja } from "@/components/aviso-de-bandeja";
import { LienzoDeMapa } from "./mapa-mini";
import {
  comprobantesEnBandejaAction,
  engancharDeLaBandejaAction,
  engancharUbicacionDeLaBandejaAction,
  type ComprobanteEnBandeja,
} from "./de-la-bandeja";
import {
  ubicacionesEnBandejaAction,
  type UbicacionPendiente,
} from "../nuevo/ubicaciones-en-bandeja";

function cuando(iso: string) {
  return new Date(iso).toLocaleString("es-EC", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/* ───────────────────────── Comprobantes ───────────────────────── */

/**
 * Traer al pedido comprobantes que ya están en la bandeja.
 *
 * ── Por qué se pueden elegir varios ──
 *
 * Porque un pedido se paga a plazos más veces de las que parece: la
 * mitad al encargar y la otra mitad al despachar son dos capturas del
 * mismo pedido. De una en una también se puede, pero son dos vueltas por
 * la misma lista para algo que ya se decidió al abrirla.
 */
export function ComprobantesDeLaBandeja({
  orderId,
  hayAlguno,
}: {
  orderId: string;
  /** Si el pedido ya tiene comprobantes, el botón lo dice de otro modo. */
  hayAlguno: boolean;
}) {
  const router = useRouter();
  const { comprobarYa } = useBandeja();
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [lista, setLista] = useState<ComprobanteEnBandeja[] | null>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [trabajando, empezar] = useTransition();

  function abrir() {
    setAbierto(true);
    setElegidos([]);
    setCargando(true);
    comprobantesEnBandejaAction()
      .then(setLista)
      .finally(() => setCargando(false));
  }

  function alternar(id: string) {
    setElegidos((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));
  }

  function poner() {
    empezar(async () => {
      const r = await engancharDeLaBandejaAction(elegidos, orderId);
      if (r.puestos > 0) {
        toast.success(
          r.puestos === 1
            ? "Comprobante asignado"
            : `${r.puestos} comprobantes asignados`,
          {
            description: r.error
              ? `Alguno no se pudo: ${r.error}`
              : "Se están leyendo. Recarga en unos segundos.",
          }
        );
        setAbierto(false);
        comprobarYa();
        router.refresh();
        return;
      }
      toast.error(r.error ?? "No se pudo asignar");
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="w-full justify-center gap-2 border-dashed text-xs font-normal text-muted-foreground"
        onClick={abrir}
      >
        <Inbox className="size-3.5" />
        {hayAlguno
          ? "Traer otro de la bandeja"
          : "Traer el comprobante de la bandeja"}
      </Button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
            <DialogTitle className="text-base leading-tight">
              Comprobantes de la bandeja
            </DialogTitle>
            <DialogDescription className="text-xs">
              Toca los que sean de este pedido. Puedes elegir más de uno si
              pagó en partes.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {cargando ? (
              <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Buscando…
              </p>
            ) : !lista?.length ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No hay nada esperando en la bandeja.
              </p>
            ) : (
              <ul className="grid items-start gap-3 sm:grid-cols-3">
                {lista.map((c) => {
                  const puesto = elegidos.includes(c.id);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => alternar(c.id)}
                        aria-pressed={puesto}
                        className={cn(
                          "group relative w-full overflow-hidden rounded-lg border text-left transition-colors",
                          puesto
                            ? "border-primary ring-2 ring-primary"
                            : "hover:border-primary/50"
                        )}
                      >
                        <div className="flex h-40 w-full items-center justify-center bg-white">
                          {c.tipo === "application/pdf" ? (
                            <span className="flex flex-col items-center gap-1 text-muted-foreground">
                              <FileText className="size-8" />
                              <span className="text-2xs">Documento PDF</span>
                            </span>
                          ) : (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={`/api/compartido/${c.archivo}`}
                              alt="Comprobante en la bandeja"
                              className="size-full object-contain"
                            />
                          )}
                        </div>

                        {/*
                          La marca de elegido, arriba a la izquierda: a la
                          derecha es donde cae el pulgar al apoyar la
                          tablet y donde el visor pone su lupa.
                        */}
                        <span
                          className={cn(
                            "absolute left-2 top-2 flex size-6 items-center justify-center rounded-full border-2 transition-colors",
                            puesto
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-white/80 bg-black/30"
                          )}
                        >
                          {puesto && <Check className="size-3.5" />}
                        </span>

                        <span className="block border-t px-2.5 py-2">
                          {c.texto && (
                            <span className="line-clamp-1 text-2xs text-foreground">
                              “{c.texto}”
                            </span>
                          )}
                          <span className="block truncate text-2xs text-muted-foreground">
                            {c.creadoPor ? `${c.creadoPor} · ` : ""}
                            {cuando(c.createdAt)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t p-3 sm:justify-between">
            <span className="self-center text-xs text-muted-foreground">
              {elegidos.length === 0
                ? "Ninguno elegido"
                : elegidos.length === 1
                  ? "1 elegido"
                  : `${elegidos.length} elegidos`}
            </span>
            <Button
              type="button"
              onClick={poner}
              disabled={elegidos.length === 0 || trabajando}
            >
              <Check className="size-4" />
              {trabajando
                ? "Asignando…"
                : elegidos.length > 1
                  ? `Asignar los ${elegidos.length}`
                  : "Asignar a este pedido"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ───────────────────────── Ubicación ───────────────────────── */

/**
 * Poner la ubicación del mapa en un pedido ya creado.
 *
 * ── Por qué después y no solo al crearlo ──
 *
 * Porque el orden real no es el del formulario. Se carga el pedido
 * mientras la clienta sigue escribiendo, y la ubicación llega después —
 * a veces al día siguiente, cuando alguien le pregunta por dónde queda.
 * Sin esto, ese punto solo se podía pegar desde la bandeja, que es la
 * pantalla a la que no se va cuando ya tienes el pedido abierto delante.
 */
export function UbicacionDeLaBandeja({
  orderId,
  yaTiene,
}: {
  orderId: string;
  /** Si el pedido ya tiene punto, lo que se ofrece es cambiarlo. */
  yaTiene: boolean;
}) {
  const router = useRouter();
  const { comprobarYa } = useBandeja();
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [lista, setLista] = useState<UbicacionPendiente[] | null>(null);
  const [reemplazar, setReemplazar] = useState(true);
  const [trabajando, empezar] = useTransition();

  function abrir() {
    setAbierto(true);
    setCargando(true);
    ubicacionesEnBandejaAction()
      .then(setLista)
      .finally(() => setCargando(false));
  }

  function usar(u: UbicacionPendiente) {
    empezar(async () => {
      const r = await engancharUbicacionDeLaBandejaAction(
        u.id,
        orderId,
        reemplazar && !!u.calle
      );
      if (!r.ok) {
        toast.error(r.error ?? "No se pudo poner");
        return;
      }
      toast.success("Ubicación puesta en el pedido");
      setAbierto(false);
      comprobarYa();
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 w-full gap-2 text-xs font-normal"
        onClick={abrir}
      >
        <MapPin className="size-3.5" />
        {yaTiene ? "Cambiar el punto del mapa" : "Poner el punto del mapa"}
      </Button>

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
            <DialogTitle className="text-base leading-tight">
              Ubicaciones de la bandeja
            </DialogTitle>
            <DialogDescription className="text-xs">
              Llegaron del teléfono y todavía no son de ningún pedido.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {cargando ? (
              <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Buscando…
              </p>
            ) : !lista?.length ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No hay ubicaciones esperando en la bandeja.
              </p>
            ) : (
              <>
                <label className="mb-3 flex items-start gap-3 rounded-md border bg-muted/30 px-3 py-2.5">
                  <Switch
                    checked={reemplazar}
                    onCheckedChange={setReemplazar}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block">
                      Poner también la dirección que dice el mapa
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {reemplazar
                        ? "Reemplaza la que está escrita en el pedido."
                        : "Se guarda solo el punto; la dirección escrita no se toca."}
                    </span>
                  </span>
                </label>

                <ul className="grid items-start gap-3 sm:grid-cols-2">
                  {lista.map((u) => (
                    <li
                      key={u.id}
                      className="flex flex-col overflow-hidden rounded-lg border bg-card"
                    >
                      <div className="relative h-36 w-full border-b bg-muted">
                        <LienzoDeMapa lat={u.lat} lng={u.lng} />
                        <span className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 via-black/45 to-transparent px-3 pb-6 pt-2">
                          <span className="line-clamp-2 text-sm font-medium leading-snug text-white">
                            {u.calle || "Sin calle — solo el punto"}
                          </span>
                        </span>
                      </div>

                      <div className="min-w-0 p-3">
                        <p className="truncate text-2xs text-muted-foreground">
                          {u.creadoPor ? `${u.creadoPor} · ` : ""}
                          {cuando(u.createdAt)}
                        </p>
                        {u.postal && (
                          <p className="mt-0.5 text-2xs text-muted-foreground">
                            Código postal {u.postal}
                          </p>
                        )}
                      </div>

                      <div className="mt-auto border-t p-2">
                        <Button
                          type="button"
                          size="sm"
                          className="w-full"
                          disabled={trabajando}
                          onClick={() => usar(u)}
                        >
                          <Check className="size-3.5" /> Usar esta
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
