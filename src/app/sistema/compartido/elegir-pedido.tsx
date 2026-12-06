"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ElegirPedido, type PedidoParaElegir } from "@/components/elegir-pedido";
import { engancharCompartidoAction, mandarALaBandejaAction } from "./actions";

/**
 * Elegir a qué pedido pertenece el comprobante que llegó compartido.
 *
 * La lista vive en `components/elegir-pedido.tsx`, compartida con la
 * ubicación que llega al abrirla «con» LILUS: las dos son la misma
 * pregunta —«¿de qué pedido es esto?»— hecha sobre cosas distintas.
 *
 * Aquí solo queda lo propio: enseñar la imagen antes de engancharla,
 * porque en el salto desde otra app es fácil mandar la foto equivocada —
 * el chat tiene veinte.
 */
export function ElegirPedidoParaComprobante({
  archivo,
  tipo,
  bytes,
  texto,
  pedidos,
}: {
  archivo: string;
  tipo: string;
  bytes: number;
  texto?: string;
  pedidos: PedidoParaElegir[];
}) {
  const [aparcando, empezar] = useTransition();

  return (
    <ElegirPedido
      pedidos={pedidos}
      onElegir={(id) => engancharCompartidoAction(id, archivo, tipo, bytes)}
      encabezado={
        <div className="space-y-3 rounded-xl border bg-muted/30 p-3">
          <div>
            <p className="mb-2 text-xs text-muted-foreground">
              Lo que compartiste
            </p>
            {tipo === "application/pdf" ? (
              <p className="rounded-md border bg-background px-3 py-6 text-center text-sm">
                Comprobante en PDF
              </p>
            ) : (
              /*
                Con <img> y no con next/image: el optimizador pediría la
                imagen desde el servidor, sin la cookie de sesión, y la ruta
                le respondería 404. Aquí la pide el navegador, que sí la lleva.
              */
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/compartido/${archivo}`}
                alt="Comprobante compartido"
                className="mx-auto max-h-64 rounded-md border bg-white object-contain"
              />
            )}
          </div>

          {/*
            La salida de arriba: aparcarlo.

            Va aquí, pegado a la imagen y antes del buscador, porque es la
            decisión que se toma primero: «¿sé de quién es esto?». Quien
            lo sabe sigue bajando y lo elige; quien no, toca esto y suelta
            el teléfono. Ponerlo al final de treinta pedidos sería
            esconderlo justo de quien lo necesita.
          */}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={aparcando}
            onClick={() =>
              empezar(async () => {
                const r = await mandarALaBandejaAction(
                  archivo,
                  tipo,
                  bytes,
                  texto
                );
                // Si va bien, la acción redirige a la bandeja y esto no se ve.
                if (r && !r.ok) toast.error(r.error);
              })
            }
          >
            <Inbox className="size-4" />
            Mandar a la bandeja (elegir pedido después)
          </Button>
        </div>
      }
    />
  );
}
