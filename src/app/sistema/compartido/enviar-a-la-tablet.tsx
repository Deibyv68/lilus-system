"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { TabletSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mandarALaBandejaAction } from "./actions";

/**
 * El comprobante que acaba de llegar compartido, y el botón de mandarlo.
 *
 * ── Por qué aquí no se elige el pedido ──
 *
 * Porque esta pantalla solo se ve en el teléfono. A ella se llega desde
 * el menú de compartir de Android, y el kiosco del mostrador no lo tiene:
 * es un Chromium a pantalla completa sin más apps detrás. O sea que quien
 * está mirando esto tiene el chat de la clienta a medio leer, el teléfono
 * en una mano y treinta segundos.
 *
 * Elegir entre treinta pedidos ahí era la parte mala de un camino que por
 * lo demás funciona: nombres pequeños, desplazarse, y no equivocarse. Y
 * era además trabajo repetido, porque el mismo pedido hay que elegirlo en
 * la tablet cuando el comprobante llega por cualquier otro lado.
 *
 * Así que el teléfono hace solo lo que solo el teléfono puede hacer
 * —recibir la imagen y pasarla— y la tablet hace el resto, en grande,
 * con el emergente que salta solo y el buscador al lado.
 *
 * ── Qué queda entonces ──
 *
 * Dos cosas, y nada más: ver que la imagen es la correcta —en el salto
 * desde otra app es fácil mandar la foto equivocada, el chat tiene
 * veinte— y un botón.
 */
export function EnviarALaTablet({
  archivo,
  tipo,
  bytes,
  texto,
}: {
  archivo: string;
  tipo: string;
  bytes: number;
  texto?: string;
}) {
  const [mandando, empezar] = useTransition();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-muted/30 p-3">
        <p className="mb-2 text-xs text-muted-foreground">
          Lo que compartiste
        </p>
        {tipo === "application/pdf" ? (
          <p className="rounded-md border bg-background px-3 py-10 text-center text-sm">
            Comprobante en PDF
          </p>
        ) : (
          /*
            Grande y entera: es lo único que hay que mirar en esta
            pantalla, y mirarla es la única forma de no mandar la captura
            equivocada. `max-h` en `dvh` para que en un teléfono bajo no
            empuje el botón fuera del borde.
          */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/compartido/${archivo}`}
            alt="Comprobante compartido"
            className="mx-auto max-h-[55dvh] w-auto rounded-md border bg-white object-contain"
          />
        )}
      </div>

      {/*
        Un botón solo, y del tamaño de un dedo.

        No hay segunda opción que ofrecer: en el teléfono no se elige
        pedido, y «cancelar» ya lo hace el botón de atrás del propio
        teléfono, que es donde la mano ya está.
      */}
      <Button
        type="button"
        size="lg"
        className="h-12 w-full text-base"
        disabled={mandando}
        onClick={() =>
          empezar(async () => {
            const r = await mandarALaBandejaAction(archivo, tipo, bytes, texto);
            // Si va bien, la acción redirige a la bandeja y esto no se ve.
            if (r && !r.ok) toast.error(r.error);
          })
        }
      >
        <TabletSmartphone className="size-5" />
        {mandando ? "Enviando…" : "Enviar a la tablet"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        En la tablet salta solo, con la lista de pedidos al lado para decir
        de quién es.
      </p>
    </div>
  );
}
