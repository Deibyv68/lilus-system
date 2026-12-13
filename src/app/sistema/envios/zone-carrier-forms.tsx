"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { esFormatoGuia, formatoGuia, type FormatoGuia } from "@/lib/formato-guia";
import {
  createZoneAction,
  createCarrierAction,
  guardarFormatoGuiaAction,
  deleteZoneAction,
  deleteCarrierAction,
} from "./actions";
import { Trash2, Plus } from "lucide-react";

type Item = { id: string; name: string };

function TipoGuia({ nombre, valor, cambiar, pendiente }: {
  nombre: string; valor: FormatoGuia; cambiar: (valor: FormatoGuia) => void; pendiente: boolean;
}) {
  return (
    <select
      aria-label={`Formato de guía de ${nombre}`}
      className="h-11 w-full rounded-md border bg-background px-2 text-sm"
      value={valor}
      disabled={pendiente}
      onChange={e => {
        if (esFormatoGuia(e.target.value)) cambiar(e.target.value);
      }}
    >
      <option value="numerica">Solo números</option>
      <option value="mixta">Letras y números</option>
    </select>
  );
}

export function ZoneCarrierForms({
  zones,
  carriers,
}: {
  zones: Item[];
  carriers: (Item & { formato: FormatoGuia })[];
}) {
  const router = useRouter();
  const [zoneName, setZoneName] = useState("");
  const [carrierName, setCarrierName] = useState("");
  const [elegido, elegir] = useState<FormatoGuia | null>(null);
  const formato = elegido ?? formatoGuia(carrierName);
  const [isPending, startTransition] = useTransition();

  function addZone() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("name", zoneName);
      const res = await createZoneAction(fd);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setZoneName("");
      router.refresh();
    });
  }

  function addCarrier() {
    startTransition(async () => {
      const fd = new FormData();
      fd.set("name", carrierName);
      fd.set("formatoGuia", formato);
      const res = await createCarrierAction(fd);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setCarrierName("");
      elegir(null);
      router.refresh();
    });
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Zonas de envío</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-1">
            {zones.map((z) => (
              <li
                key={z.id}
                className="flex items-center justify-between text-sm py-1.5 px-2 rounded hover:bg-muted"
              >
                <span>{z.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      try {
                        await deleteZoneAction(z.id);
                        router.refresh();
                      } catch {
                        toast.error("No se puede eliminar (está en uso)");
                      }
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Input
              placeholder="Ej: Costa, Sierra…"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
            />
            <Button
              type="button"
              onClick={addZone}
              disabled={isPending || !zoneName.trim()}
            >
              <Plus className="size-4" /> Agregar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Transportadoras</CardTitle>
          <p className="text-sm text-muted-foreground">
            El formato de la guía determina qué teclado se abre al registrar un envío.
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-1">
            {carriers.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between text-sm py-1.5 px-2 rounded hover:bg-muted"
              >
                <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2 sm:items-center">
                  <span className="break-words">{c.name}</span>
                  <TipoGuia nombre={c.name} valor={c.formato} pendiente={isPending}
                    cambiar={valor => startTransition(async () => {
                      try {
                        const res = await guardarFormatoGuiaAction(c.id, valor);
                        if (!res.ok) return void toast.error(res.error);
                        toast.success("Formato de guía guardado");
                        router.refresh();
                      } catch {
                        toast.error("No se pudo guardar el formato de guía.");
                      }
                    })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      try {
                        await deleteCarrierAction(c.id);
                        router.refresh();
                      } catch {
                        toast.error("No se puede eliminar (está en uso)");
                      }
                    })
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="grid gap-2 border-t pt-3">
            <Input
              placeholder="Ej: Tramaco, Laar…"
              value={carrierName}
              disabled={isPending}
              onChange={(e) => setCarrierName(e.target.value)}
            />
            <label className="grid gap-1 text-sm">
              Formato de guía
              <TipoGuia nombre="la nueva transportadora" valor={formato} pendiente={isPending} cambiar={elegir} />
            </label>
            <Button
              type="button"
              onClick={addCarrier}
              disabled={isPending || !carrierName.trim()}
            >
              <Plus className="size-4" /> Agregar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
