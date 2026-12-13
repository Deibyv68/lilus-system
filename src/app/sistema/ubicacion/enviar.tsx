"use client";

import { useRef, useState, useTransition } from "react";
import { CircleCheck, TabletSmartphone } from "lucide-react";
import { MapaMini } from "../pedidos/[id]/mapa-mini";
import { Button } from "@/components/ui/button";
import { useBandeja } from "@/components/aviso-de-bandeja";
import type { UbicacionRecibida } from "@/lib/ubicacion-bandeja";
import { mandarUbicacionAction } from "./actions";

export function EnviarUbicacion({ punto }: { punto: UbicacionRecibida }) {
  const solicitud = useRef("");
  const [enviando, iniciar] = useTransition();
  const [enviada, confirmar] = useState(false);
  const [error, avisar] = useState("");
  const { comprobarYa } = useBandeja();

  function enviar() {
    iniciar(async () => {
      avisar("");
      try {
        solicitud.current ||= crypto.randomUUID();
        const r = await mandarUbicacionAction(punto, solicitud.current);
        if (!r.ok) return avisar(r.error ?? "No se pudo enviar.");
        confirmar(true);
        comprobarYa();
      } catch {
        avisar("No se pudo confirmar el envío. Revisa la conexión y vuelve a intentarlo.");
      }
    });
  }

  return (
    <section className="space-y-4 rounded-2xl border bg-card px-4 pb-4 pt-1">
      <MapaMini lat={punto.lat} lng={punto.lng} etiqueta="Ubicación recibida" />
      <div className="space-y-1">
        {punto.calle && <p className="font-medium">{punto.calle}</p>}
        <p className="font-mono text-xs text-muted-foreground">
          {punto.lat.toFixed(5)}, {punto.lng.toFixed(5)}{punto.postal && " · " + punto.postal}
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {enviada ? (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-muted p-3">
          <CircleCheck className="size-6 shrink-0 text-emerald-600" />
          <div>
            <p className="font-medium">Ubicación enviada a la bandeja</p>
            <p className="text-sm text-muted-foreground">Ya puedes asignarla desde la tablet.</p>
          </div>
        </div>
      ) : (
        <Button className="h-12 w-full text-base" disabled={enviando} onClick={enviar}>
          <TabletSmartphone className="size-5" /> {enviando ? "Enviando…" : "Enviar a la tablet"}
        </Button>
      )}
    </section>
  );
}
