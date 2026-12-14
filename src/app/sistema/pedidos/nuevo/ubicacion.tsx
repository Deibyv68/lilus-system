"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  Link2,
  MapPin,
  X,
  Check,
  Smartphone,
  Eye,
  ArrowLeft,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MapaDireccion } from "@/components/tienda/mapa-direccion";
import { LienzoDeMapa } from "@/app/sistema/pedidos/[id]/mapa-mini";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useBandeja } from "@/components/aviso-de-bandeja";
import { enlaceDeMaps, type Punto } from "@/lib/punto-de-maps";
import {
  aplicarPunto,
  type Direccion,
  type PuntoElegido,
} from "@/lib/ubicacion-a-direccion";
import { resolverEnlaceDeMapsAction } from "./resolver-maps";
import {
  ubicacionesEnBandejaAction,
  type UbicacionPendiente,
} from "./ubicaciones-en-bandeja";

/**
 * Dónde queda, en un pedido cargado a mano.
 *
 * ── Por qué falta aquí y no en la web ──
 *
 * Quien compra en la tienda marca su punto en un mapa. Quien compra por
 * WhatsApp dicta sus calles, y «de las Alondras y de los Quindes» describe
 * un sitio real que ningún repartidor va a encontrar. El pedido manual
 * nacía sin punto, y era justo el que más lo necesitaba.
 *
 * ── Dos caminos, porque llegan de dos formas ──
 *
 * Pegar el enlace: es lo que hace la mayoría — abre Maps, marca su casa y
 * comparte. Un toque, y el punto es el que ella misma eligió, que es más
 * fiable que cualquier interpretación de sus calles.
 *
 * Marcar en el mapa: para cuando describe por dónde vive sin mandar nada.
 *
 * Llegó del teléfono: la clienta mandó su ubicación por WhatsApp, se
 * abrió «con LILUS» desde el teléfono y quedó esperando en la bandeja.
 * Antes solo se podía pegar a un pedido que ya existiera, y el caso
 * normal es el contrario — la manda mientras se está cargando el pedido.
 *
 * Los tres son opcionales. Escribir las calles a mano sigue bastando,
 * como hasta ahora: esto añade, no obliga.
 *
 * ── Y rellena la dirección, no solo el punto ──
 *
 * Marcar en el mapa trae también la calle, la provincia y el cantón,
 * igual que en la tienda. La decisión de qué se pisa y qué se respeta es
 * literalmente la misma función: `aplicarPunto`.
 */
export function Ubicacion({
  punto,
  direccion,
  onCambiar,
  pendienteElegida,
  onElegirPendiente,
}: {
  punto: Punto | null;
  /** Lo que hay escrito ahora, para saber qué se puede pisar. */
  direccion: Direccion;
  onCambiar: (d: Direccion) => void;
  /** Cuál de la bandeja se está usando, para marcarla al guardar. */
  pendienteElegida?: string | null;
  onElegirPendiente?: (id: string | null) => void;
}) {
  /*
    Qué calle puso el mapa la última vez.

    Sirve para distinguir «esto lo escribió ella» de «esto lo puso el
    mapa»: lo primero no se toca nunca, lo segundo se reemplaza al mover
    el punto. Va en una ref y no en estado porque no cambia lo que se
    pinta — solo lo que se decide la próxima vez.
  */
  const calleDelMapa = useRef<string | null>(null);
  const [enlace, setEnlace] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mapaAbierto, setMapaAbierto] = useState(false);
  const [listaAbierta, setListaAbierta] = useState(false);
  const [resolviendo, empezar] = useTransition();

  /*
    Las que llegaron del teléfono.

    Se piden al montar el paso y cada vez que cambia la cuenta de la
    bandeja — que el panel ya consulta cada diez segundos para la
    insignia del menú. Así, si la clienta manda su ubicación con el
    pedido a medio cargar, aparece sola sin recargar la página.
  */
  const { pendientes } = useBandeja();
  const [llegadas, setLlegadas] = useState<UbicacionPendiente[]>([]);

  useEffect(() => {
    let vigente = true;
    ubicacionesEnBandejaAction()
      .then((l) => {
        if (vigente) setLlegadas(l);
      })
      .catch(() => {
        /* Que no se puedan leer no rompe el paso: quedan las otras dos
           formas de poner el punto. */
      });
    return () => {
      vigente = false;
    };
  }, [pendientes]);

  function usarLlegada(u: UbicacionPendiente, ajuste?: PuntoElegido) {
    setListaAbierta(false);
    setError(null);

    empezar(async () => {
      /*
        El cantón no viene del teléfono, así que se pregunta.

        Lo que se comparte desde el móvil es `lat`, `lng`, la calle y el
        postal: ni provincia ni cantón. Y del cantón depende la zona, y
        de la zona el costo del envío — sin esto, un pedido a Manta
        cargado desde una ubicación de la bandeja seguía cobrando la
        tarifa de Quito.

        Se le pregunta al mismo sitio que el enlace pegado, pasándole el
        par de coordenadas: `leerPunto` lo entiende suelto, así que no
        hace falta una acción nueva ni un camino aparte que pudiera dar
        otra respuesta para el mismo punto.

        Si el marcador se movió a mano, el ajuste ya trae todo eso del
        mapa y no hay nada que preguntar.
      */
      let punto: PuntoElegido = ajuste ?? {
        lat: u.lat,
        lng: u.lng,
        calle: u.calle || undefined,
        postal: u.postal || undefined,
        recibioRespuesta: true,
      };

      if (!ajuste) {
        const r = await resolverEnlaceDeMapsAction(`${u.lat},${u.lng}`);
        /*
          Si el mapa no contesta, se queda lo que mandó el teléfono.

          Nominatim y Overpass tienen turnos y a veces dicen que no. El
          punto y la calle son buenos igual; lo único que se pierde es
          que la zona se deduzca sola, y el desplegable sigue ahí.
        */
        if (r.ok && r.lugar) {
          punto = {
            lat: u.lat,
            lng: u.lng,
            calle: r.lugar.calle || u.calle || undefined,
            lugares: r.lugar.lugares,
            provincia: r.lugar.provincia || undefined,
            postal: r.lugar.postal || u.postal || undefined,
            recibioRespuesta: true,
          };
        }
      }

      const r2 = aplicarPunto(punto, direccion, calleDelMapa.current);
      calleDelMapa.current = r2.calleDelMapa;
      onCambiar(r2.direccion);
      onElegirPendiente?.(u.id);
    });
  }

  /*
    Quitar el punto desata también la de la bandeja.

    Si no, se quitaría el punto de la pantalla pero el pedido seguiría
    marcando esa ubicación como usada al guardarse, y desaparecería de la
    bandeja sin haber servido para nada.
  */
  const quitarPunto = useCallback(() => {
    onCambiar({ ...direccion, lat: null, lng: null });
    onElegirPendiente?.(null);
  }, [direccion, onCambiar, onElegirPendiente]);

  function pegar() {
    setError(null);
    empezar(async () => {
      const r = await resolverEnlaceDeMapsAction(enlace);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      /*
        Pegar un enlace hace lo mismo que tocar el mapa.

        El enlace solo trae coordenadas, así que el servidor busca además
        el nombre del sitio y lo manda junto. Se pasa por `aplicarPunto`,
        la misma función que usa el mapa y que usa la tienda — si aquí se
        decidiera otra cosa, un punto daría un cantón al pegarlo y otro
        al tocarlo.

        `recibioRespuesta` va según si se supo algo del sitio: es lo que
        distingue «el mapa dijo que no hay calle» de «ni se preguntó», y
        de eso depende si se borra una calle vieja o se respeta.
      */
      const r2 = aplicarPunto(
        {
          lat: r.punto.lat,
          lng: r.punto.lng,
          calle: r.lugar?.calle || undefined,
          lugares: r.lugar?.lugares,
          provincia: r.lugar?.provincia || undefined,
          postal: r.lugar?.postal || undefined,
          recibioRespuesta: r.lugar !== null,
        },
        direccion,
        calleDelMapa.current
      );
      calleDelMapa.current = r2.calleDelMapa;
      onCambiar(r2.direccion);
      setEnlace("");
      setMapaAbierto(true);
    });
  }

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Punto en el mapa</p>
        <span className="text-xs text-muted-foreground">Opcional</span>
      </div>

      {punto ? (
        <div className="flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <Check className="size-4 shrink-0 text-emerald-600" />
            <a
              href={enlaceDeMaps(punto)}
              target="_blank"
              rel="noreferrer"
              className="truncate font-mono text-xs hover:underline"
            >
              {punto.lat.toFixed(5)}, {punto.lng.toFixed(5)}
            </a>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 px-2 text-xs"
            onClick={quitarPunto}
          >
            <X className="size-3.5" /> Quitar
          </Button>
        </div>
      ) : null}

      {/* Preguntarle el cantón al mapa tarda unos segundos y mientras
          tanto no cambia nada en pantalla. Sin esto parece que el botón
          no hizo nada y se toca otra vez. */}
      {resolviendo && (
        <p className="text-2xs text-muted-foreground">
          Buscando la calle y el cantón de ese punto…
        </p>
      )}

      {/* Que se sepa de dónde salió: al guardar, esa ubicación se va de
          la bandeja, y conviene verlo antes y no después. */}
      {punto && pendienteElegida && (
        <p className="flex items-center gap-1.5 text-2xs text-muted-foreground">
          <Smartphone className="size-3" />
          Vino del teléfono. Al guardar el pedido sale de la bandeja.
        </p>
      )}

      {!punto && (
        <>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={enlace}
                onChange={(e) => setEnlace(e.target.value)}
                placeholder="Pega el enlace de Google Maps que te mandó"
                className="pl-9"
                inputMode="url"
                /*
                  Enter pega en vez de mandar el pedido: este campo está
                  dentro del formulario grande, y dar a Enter aquí crearía
                  el pedido a medio llenar.
                */
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    pegar();
                  }
                }}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={pegar}
              disabled={resolviendo || !enlace.trim()}
            >
              {resolviendo ? "Leyendo…" : "Usar"}
            </Button>
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
        </>
      )}

      {/*
        Las que llegaron del teléfono, detrás de un botón.

        Sueltas en la página eran un bloque de filas que aparecía solo,
        encima del campo del enlace, en un paso que ya es largo. Y la
        mayoría de los pedidos no tienen ninguna esperando: enseñar el
        hueco todos los días por el caso de algunos es al revés.

        El número va en el botón porque es lo único que hace falta saber
        desde fuera: si hay algo que mirar o no.
      */}
      {llegadas.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 w-full justify-start"
          onClick={() => setListaAbierta(true)}
        >
          <Smartphone className="size-4" />
          Ubicaciones de la bandeja
          <span className="ml-auto rounded-full bg-primary px-1.5 text-2xs font-semibold text-primary-foreground">
            {llegadas.length}
          </span>
        </Button>
      )}

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 w-full justify-start px-2 text-xs"
        onClick={() => setMapaAbierto((v) => !v)}
      >
        <MapPin className="size-3.5" />
        {mapaAbierto
          ? "Cerrar el mapa"
          : punto
            ? "Mover el punto en el mapa"
            : "O marcarlo en el mapa"}
      </Button>

      <DialogoDeUbicaciones
        abierto={listaAbierta}
        onCerrar={() => setListaAbierta(false)}
        llegadas={llegadas}
        onUsar={usarLlegada}
      />

      {/*
        El mapa se monta solo al abrirlo.

        Leaflet trae sus tiles al montarse y pesa; cargarlo en cada pedido
        nuevo —cuando la mayoría se resuelven con el enlace pegado— sería
        gastar datos de la casa en algo que casi nadie mira.
      */}
      {mapaAbierto && (
        <MapaDireccion
          tema="panel"
          valorInicial={punto}
          onElegir={(u) => {
            const r = aplicarPunto(u, direccion, calleDelMapa.current);
            calleDelMapa.current = r.calleDelMapa;
            onCambiar(r.direccion);
          }}
        />
      )}
    </div>
  );
}

/**
 * Las ubicaciones de la bandeja, en una ventana aparte.
 *
 * ── Por qué una ventana y no una lista en la página ──
 *
 * Porque el paso de la dirección ya tiene seis campos, y la mayoría de
 * los pedidos no tienen ninguna ubicación esperando. Un bloque que
 * aparece solo encima del campo del enlace mueve todo lo demás hacia
 * abajo justo cuando alguien estaba a punto de tocarlo.
 *
 * ── Dos pantallas, no una ──
 *
 * La cuadrícula para elegir, y el mapa aparte ocupando la ventana
 * entera.
 *
 * Se intentó meter el mapa dentro de su tarjeta y quedaba mal: en una
 * cuadrícula las dos columnas miden lo mismo, así que abrir un mapa
 * estiraba la fila y dejaba a la tarjeta de al lado con medio palmo de
 * hueco blanco. Y el mapa salía a media anchura, que para decidir si es
 * la casa correcta es justo lo que no sirve.
 *
 * Yendo a pantalla completa el mapa se ve de verdad y la cuadrícula se
 * queda como estaba, esperando a la vuelta.
 */
function DialogoDeUbicaciones({
  abierto,
  onCerrar,
  llegadas,
  onUsar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  llegadas: UbicacionPendiente[];
  onUsar: (u: UbicacionPendiente, ajuste?: PuntoElegido) => void;
}) {
  /** Cuál se está mirando en el mapa. Nula: se está eligiendo. */
  const [viendo, setViendo] = useState<UbicacionPendiente | null>(null);

  /*
    El marcador que alguien movió, por ubicación.

    El mapa invita a moverlo —«puedes mover el punto», dice— y si eso no
    hiciera nada, la ventana prometería algo que no cumple. El ajuste se
    guarda junto a su ubicación y se aplica al usarla: sigue siendo la
    misma fila de la bandeja, solo que afinada.
  */
  const [ajustes, setAjustes] = useState<Record<string, PuntoElegido>>({});

  /* Al cerrar se vuelve a la cuadrícula: si no, la próxima vez que se
     abriera saldría el mapa de la última que se miró. */
  function cerrar() {
    setViendo(null);
    onCerrar();
  }

  const ajuste = viendo ? ajustes[viendo.id] : undefined;

  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && cerrar()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 gap-0.5 border-b px-4 py-3 pr-12 text-left">
          <DialogTitle className="text-base leading-tight">
            {viendo
              ? viendo.calle || "Sin calle — solo el punto"
              : "Ubicaciones de la bandeja"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {viendo
              ? "Toca el mapa para corregir el punto si hace falta."
              : "Llegaron del teléfono y todavía no son de ningún pedido."}
          </DialogDescription>
        </DialogHeader>

        {viendo ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <MapaDireccion
                /* Con `key` para que al pasar de una a otra se vuelva a
                   centrar: Leaflet solo mira el valor inicial al
                   montarse. */
                key={viendo.id}
                tema="panel"
                sinAccion
                valorInicial={{
                  lat: ajuste?.lat ?? viendo.lat,
                  lng: ajuste?.lng ?? viendo.lng,
                }}
                onElegir={(punto) =>
                  setAjustes((a) => ({ ...a, [viendo.id]: punto }))
                }
              />
              {ajuste && (
                <p className="mt-2 text-2xs font-medium text-amber-600">
                  Punto movido a mano. Se usará el corregido.
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-2 border-t p-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setViendo(null)}
              >
                <ArrowLeft className="size-4" /> Volver a la lista
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => onUsar(viendo, ajuste)}
              >
                <Check className="size-4" /> Usar esta ubicación
              </Button>
            </div>
          </>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {/*
              `items-start` para que una tarjeta no crezca por culpa de
              su vecina: con dos renglones de calle y uno, la corta
              quedaba con un hueco debajo del texto.
            */}
            <ul className="grid items-start gap-3 sm:grid-cols-2">
              {llegadas.map((u) => (
                <li
                  key={u.id}
                  className="flex flex-col overflow-hidden rounded-lg border bg-card"
                >
                  {/*
                    El mapa es la tarjeta, como en la bandeja.

                    Dos calles de Quito escritas se parecen lo bastante
                    como para dudar; dibujadas, no. Y el punto que se ve
                    es el corregido si alguien lo movió, no el que llegó:
                    enseñar el viejo sería enseñar lo que NO se va a
                    guardar.
                  */}
                  <button
                    type="button"
                    className="group relative h-36 w-full border-b bg-muted"
                    onClick={() => setViendo(u)}
                    aria-label={`Ver en el mapa: ${u.calle || "el punto recibido"}`}
                  >
                    <LienzoDeMapa
                      lat={ajustes[u.id]?.lat ?? u.lat}
                      lng={ajustes[u.id]?.lng ?? u.lng}
                    />
                    {/* La capa se come el toque del mapa: si no, Leaflet
                        se lo queda y el botón no se dispara. */}
                    <span className="absolute inset-0 transition-colors group-hover:bg-black/5" />
                    <span className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 via-black/45 to-transparent px-3 pb-6 pt-2 text-left">
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-white">
                        {u.calle || "Sin calle — solo el punto"}
                      </span>
                    </span>
                  </button>

                  <div className="min-w-0 p-3">
                    <p className="truncate text-2xs text-muted-foreground">
                      {u.creadoPor ? `${u.creadoPor} · ` : ""}
                      {new Date(u.createdAt).toLocaleString("es-EC", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                    {u.postal && (
                      <p className="mt-0.5 text-2xs text-muted-foreground">
                        Código postal {u.postal}
                      </p>
                    )}
                    {ajustes[u.id] && (
                      <p className="mt-0.5 text-2xs font-medium text-amber-600">
                        Punto movido a mano
                      </p>
                    )}
                  </div>

                  <div className="mt-auto flex gap-2 border-t p-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setViendo(u)}
                    >
                      <Eye className="size-3.5" /> Ver en el mapa
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1"
                      onClick={() => onUsar(u, ajustes[u.id])}
                    >
                      <Check className="size-3.5" /> Usar esta
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
