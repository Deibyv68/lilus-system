"use client";

import { Button } from "@/components/ui/button";
import { useKiosco } from "@/lib/kiosco";
import { destinoSeguro, nombreDestino } from "@/lib/destino-kiosco";
import { marcarEnviadoAction } from "../actions";
import { toast } from "sonner";

export function AbrirEnlace({ id, texto }: { id: string; texto: string }) {
  const kiosco = useKiosco();
  const url = destinoSeguro(texto);
  if (!url) return <p role="alert">El enlace no es válido.</p>;
  return <div className="space-y-4 rounded-xl border p-4">
    <p className="font-medium">{nombreDestino(url)}</p>
    <p className="break-all text-sm text-muted-foreground">{url}</p>
    {kiosco ? <p>Abre la bandeja en el teléfono para continuar.</p> :
      <Button asChild className="w-full">
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => {
          void marcarEnviadoAction(id).catch(() => toast.error("No se pudo actualizar la bandeja."));
        }}>Abrir enlace</a>
      </Button>}
  </div>;
}
