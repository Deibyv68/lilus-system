"use client";

import { useState, type ReactNode } from "react";
import { ElegirPedido, type PedidoParaElegir } from "@/components/elegir-pedido";
import { MapaMini } from "@/app/sistema/pedidos/[id]/mapa-mini";
import { Switch } from "@/components/ui/switch";

/**
 * Elegir a qué pedido va la ubicación que llegó.
 *
 * La lista es la misma que la del comprobante compartido. Lo propio es lo
 * de arriba: el mapa y lo que el mapa dice que hay ahí.
 *
 * ── Por qué se enseña el punto antes ──
 *
 * Enseñar dónde cae ANTES de pegarlo evita el error que más caro sale:
 * asignarle a un pedido la casa de otra clienta, y descubrirlo cuando el
 * paquete ya salió.
 *
 * ── Por qué la dirección se pregunta y no se impone ──
 *
 * La primera versión solo guardaba el punto, y eso estaba mal: quien
 * comparte una ubicación casi siempre lo hace porque la dirección
 * escrita no sirve. Pero reemplazarla sin preguntar tampoco vale: «De
 * las Alondras y De los Quindes» es como se llama el sitio para quien
 * vive ahí, y OpenStreetMap puede devolver la avenida grande de al lado,
 * que es correcta y no sirve para llegar.
 *
 * Así que se enseña lo que dice el mapa y se deja decidir, con el
 * interruptor encendido: quien llega hasta aquí viene buscando justo eso.
 *
 * ── Por qué se reparte en dos, igual que el comprobante ──
 *
 * Porque es la misma pregunta con otra cosa delante: mirar lo que llegó
 * y decir de quién es. El comprobante ya se reparte así —la captura de
 * pie a un lado y la lista al otro en horizontal, una encima de otra en
 * vertical— y la tablet del mostrador vive en horizontal. Metido todo en
 * una columna, el mapa salía del tamaño de un sello y la lista empezaba
 * fuera de la pantalla: había que desplazarse para descubrir que debajo
 * había algo que elegir.
 */
export function ElegirDondeVaLaUbicacion({
  lat,
  lng,
  calleDelMapa,
  postalDelMapa,
  pedidos,
  asignar,
  cabecera,
}: {
  lat: number;
  lng: number;
  /** «Principal y Secundaria», si el mapa supo decirlo. */
  calleDelMapa: string | null;
  postalDelMapa: string | null;
  pedidos: PedidoParaElegir[];
  asignar: (id: string, reemplazar: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** La cabecera del diálogo, que va en la columna de la lista. */
  cabecera?: ReactNode;
}) {
  const [reemplazar, setReemplazar] = useState(true);

  /*
    Lo que se decide del punto: si la calle que dice el mapa reemplaza a
    la escrita, y las coordenadas para quien quiera comprobarlas.

    Va debajo del mapa en los dos giros, así que se escribe una vez y se
    pinta en los dos paneles. Solo uno está visible cada vez.
  */
  const decidir = (
    <div className="space-y-2.5">
      {calleDelMapa ? (
        <label className="flex items-start gap-3 rounded-md border bg-background px-3 py-2.5">
          <Switch
            checked={reemplazar}
            onCheckedChange={setReemplazar}
            className="mt-0.5"
          />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block">
              Poner esta dirección:{" "}
              <strong className="font-medium">{calleDelMapa}</strong>
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {reemplazar
                ? "Reemplaza la que está escrita en el pedido."
                : "Se guarda solo el punto; la dirección escrita no se toca."}
            </span>
          </span>
        </label>
      ) : (
        <p className="rounded-md border bg-background px-3 py-2.5 text-xs text-muted-foreground">
          El mapa no supo el nombre de la calle de este punto. Se guarda
          solo la ubicación.
        </p>
      )}

      <p className="text-center font-mono text-2xs text-muted-foreground">
        {lat.toFixed(5)}, {lng.toFixed(5)}
        {postalDelMapa && ` · ${postalDelMapa}`}
      </p>
    </div>
  );

  return (
    <>
      {/* De pie a la izquierda. Solo en horizontal; en vertical no
          aparece y manda el de aquí abajo. */}
      <div className="hidden w-80 shrink-0 flex-col gap-3 border-r bg-muted/30 p-3 min-[900px]:landscape:flex">
        <p className="shrink-0 text-xs text-muted-foreground">
          La ubicación que llegó
        </p>
        <MapaMini
          estirado
          lat={lat}
          lng={lng}
          etiqueta="Ubicación recibida"
        />
        <div className="shrink-0">{decidir}</div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {cabecera}

        {/* A todo lo ancho bajo la cabecera. Se esconde solo en
            horizontal, donde manda el de pie. */}
        <div className="shrink-0 space-y-3 border-b bg-muted/30 p-3 min-[900px]:landscape:hidden">
          <div className="flex h-[34dvh] min-h-[10rem] flex-col">
            <MapaMini
              estirado
              lat={lat}
              lng={lng}
              etiqueta="Ubicación recibida"
            />
          </div>
          {decidir}
        </div>

        <ElegirPedido
          variante="columna"
          pedidos={pedidos}
          onElegir={(id) => asignar(id, reemplazar)}
        />
      </div>
    </>
  );
}
