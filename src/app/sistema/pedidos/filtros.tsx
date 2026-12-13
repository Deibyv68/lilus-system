"use client";

import { Accordion } from "radix-ui";
import {
  CalendarDays, Check, ChevronDown, CircleDollarSign, ListChecks, Package,
  Search, SlidersHorizontal, Store, Truck, Wallet, X, type LucideIcon,
} from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { etiquetaDeEstado, ESTADOS } from "@/lib/estados-pedido";
import {
  ATAJOS,
  AVANZADO_VACIO,
  ETIQUETA_ATAJO,
  ETIQUETA_COBRO,
  SIN_ORIGEN,
  type Atajo,
  type Avanzado,
  type EstadoDeCobro,
} from "@/lib/filtrar-pedidos";

const COBROS: EstadoDeCobro[] = ["sin", "revisar", "parcial", "completo"];

function rango(desde: string, hasta: string) {
  if (desde && hasta) return desde + " – " + hasta;
  return desde ? "Desde " + desde : hasta ? "Hasta " + hasta : "";
}

export function Filtros({
  seleccionar,
  atajo,
  onAtajo,
  cuentas,
  avanzado,
  onAvanzado,
  origenes,
  transportadoras,
  visibles,
  total,
}: {
  seleccionar?: () => void;
  atajo: Atajo;
  onAtajo: (a: Atajo) => void;
  cuentas: Record<Atajo, number>;
  avanzado: Avanzado;
  onAvanzado: (f: Avanzado) => void;
  origenes: string[];
  transportadoras: string[];
  visibles: number;
  total: number;
}) {
  const cambiar = (parcial: Partial<Avanzado>) => onAvanzado({ ...avanzado, ...parcial });
  const limpiar = () => onAvanzado({ ...AVANZADO_VACIO, texto: avanzado.texto });
  const fecha = (d: string) => d.split("-").reverse().join("/");
  const monto = (n: string) => n.trim() ? "$" + n.trim() : "";
  const origen = (o: string) => o === SIN_ORIGEN ? "Cargado a mano" : o;

  // La búsqueda y el atajo se mantienen al quitar los filtros del panel.
  const grupos = [
    { titulo: "Estado del pedido", icono: Package, resumen: avanzado.estados.map(etiquetaDeEstado).join(", "),
      quitar: () => cambiar({ estados: [] }),
      contenido: <Opciones valores={ESTADOS} elegidos={avanzado.estados} etiqueta={etiquetaDeEstado}
        elegir={estados => cambiar({ estados })} /> },
    { titulo: "Cobro", icono: Wallet, resumen: avanzado.cobros.map(c => ETIQUETA_COBRO[c]).join(", "),
      quitar: () => cambiar({ cobros: [] }),
      contenido: <Opciones valores={COBROS} elegidos={avanzado.cobros} etiqueta={c => ETIQUETA_COBRO[c]}
        elegir={cobros => cambiar({ cobros })} /> },
    { titulo: "Fecha del pedido", icono: CalendarDays, resumen: rango(fecha(avanzado.desde), fecha(avanzado.hasta)),
      quitar: () => cambiar({ desde: "", hasta: "" }),
      contenido: <Intervalo fecha desde={avanzado.desde} hasta={avanzado.hasta}
        cambiar={(desde, hasta) => cambiar({ desde, hasta })} /> },
    { titulo: "Total del pedido", icono: CircleDollarSign, resumen: rango(monto(avanzado.min), monto(avanzado.max)),
      quitar: () => cambiar({ min: "", max: "" }),
      contenido: <Intervalo desde={avanzado.min} hasta={avanzado.max}
        cambiar={(min, max) => cambiar({ min, max })} /> },
    { titulo: "Transportadora", icono: Truck, resumen: avanzado.transportadoras.join(", "),
      oculto: transportadoras.length < 2, quitar: () => cambiar({ transportadoras: [] }),
      contenido: <Opciones valores={transportadoras} elegidos={avanzado.transportadoras}
        elegir={elegidas => cambiar({ transportadoras: elegidas })} /> },
    { titulo: "Origen del pedido", icono: Store, resumen: avanzado.origenes.map(origen).join(", "),
      oculto: origenes.length < 2, quitar: () => cambiar({ origenes: [] }),
      contenido: <Opciones valores={origenes} elegidos={avanzado.origenes} etiqueta={origen}
        elegir={elegidos => cambiar({ origenes: elegidos })} /> },
  ];
  const activos = grupos.filter(g => g.resumen);
  const resultados = visibles + (visibles === 1 ? " pedido" : " pedidos");

  return (
    <div className="mb-4 space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            enterKeyHint="search"
            placeholder="Buscar pedidos"
            aria-label="Buscar por nombre, número de pedido, teléfono, cédula o ciudad"
            value={avanzado.texto}
            onChange={e => cambiar({ texto: e.target.value })}
            className="h-11 rounded-xl bg-muted/30 pl-9 pr-9 shadow-none [&::-webkit-search-cancel-button]:hidden"
          />
          {avanzado.texto && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => cambiar({ texto: "" })}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button type="button" variant={activos.length ? "default" : "outline"} className="h-11 gap-1.5 rounded-xl shadow-none">
              <SlidersHorizontal /> Filtros
              {activos.length > 0 && <span className="rounded-full bg-background/20 px-1.5 text-xs tabular-nums">{activos.length}</span>}
            </Button>
          </SheetTrigger>
          <SheetContent showCloseButton={false}
            className="h-auto w-full max-w-[480px] gap-0 sm:max-w-[480px] [html[data-lilus-barra]_&]:top-[28px] [html[data-lilus-barra]_&]:bottom-[var(--lilus-abajo,0px)]">
            <div className="flex shrink-0 items-center justify-between border-b py-3 pl-5 pr-3">
              <SheetTitle>Filtros de pedidos</SheetTitle>
              <SheetDescription className="sr-only">Combina criterios. La lista se actualiza al elegirlos.</SheetDescription>
              <SheetClose asChild>
                <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Cerrar filtros"><X /></Button>
              </SheetClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
              <Accordion.Root type="single" collapsible className="divide-y">
                {grupos.filter(g => !g.oculto || g.resumen).map(g => (
                  <Seccion key={g.titulo} titulo={g.titulo} icono={g.icono} resumen={g.resumen}>
                    {g.contenido}
                  </Seccion>
                ))}
              </Accordion.Root>
            </div>
            <div className="flex shrink-0 items-center gap-3 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button type="button" variant="ghost" className="h-11" disabled={!activos.length} onClick={limpiar}>Limpiar</Button>
              <SheetClose asChild>
                <Button type="button" className="h-11 flex-1 rounded-xl" aria-live="polite">Ver {resultados}</Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
        {seleccionar && (
          <Button type="button" variant="ghost" className="h-11 min-w-11 rounded-xl max-sm:px-0"
            aria-label="Seleccionar varios" title="Seleccionar varios" onClick={seleccionar}>
            <ListChecks className="size-5" /><span className="hidden sm:inline">Seleccionar varios</span>
          </Button>
        )}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Filtros rápidos">
        {ATAJOS.filter(a => cuentas[a] > 0 || a === atajo).map(a => (
          <button key={a} type="button" aria-pressed={atajo === a} onClick={() => onAtajo(a)}
            className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background">
            {ETIQUETA_ATAJO[a]}<span className="tabular-nums opacity-70">{cuentas[a]}</span>
          </button>
        ))}
      </div>
      {(activos.length > 0 || avanzado.texto.trim()) && (
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="text-xs tabular-nums text-muted-foreground">{visibles} de {total} {total === 1 ? "pedido" : "pedidos"}</span>
          {activos.map(g => (
            <button key={g.titulo} type="button" onClick={g.quitar} title={g.resumen}
              aria-label={`Quitar ${g.titulo} · ${g.resumen}`}
              className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg bg-muted px-3 text-xs hover:bg-accent">
              <span className="max-w-56 truncate">{g.resumen}</span><X className="size-3.5 shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Seccion({ titulo, icono: Icono, resumen, children }: {
  titulo: string; icono: LucideIcon; resumen: string; children: React.ReactNode;
}) {
  return (
    <Accordion.Item value={titulo}>
      <Accordion.Header>
        <Accordion.Trigger className="group flex min-h-14 w-full items-center gap-3 py-3 text-left text-sm font-medium">
          <Icono className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1">{titulo}
            {resumen && <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">{resumen}</span>}
          </span>
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className="pb-4">{children}</Accordion.Content>
    </Accordion.Item>
  );
}

function Opciones<T extends string>({ valores, elegidos, etiqueta, elegir }: {
  valores: readonly T[]; elegidos: T[]; etiqueta?: (valor: T) => string; elegir: (lista: T[]) => void;
}) {
  return <div className="grid gap-1">
    {valores.map(v => {
      const activo = elegidos.includes(v);
      return <button type="button" key={v} aria-pressed={activo}
        onClick={() => elegir(activo ? elegidos.filter(x => x !== v) : [...elegidos, v])}
        className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted/60 aria-pressed:bg-muted">
        <span className={`grid size-4 shrink-0 place-items-center rounded border ${activo ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50"}`}>
          {activo && <Check className="size-3" />}
        </span>
        {etiqueta ? etiqueta(v) : v}
      </button>;
    })}
  </div>;
}

function Intervalo({ fecha, desde, hasta, cambiar }: {
  fecha?: boolean; desde: string; hasta: string; cambiar: (desde: string, hasta: string) => void;
}) {
  return <div className={fecha ? "grid gap-3" : "grid grid-cols-2 gap-3"}>
    {["Desde", "Hasta"].map((titulo, i) => (
      <label key={titulo} className="grid min-w-0 gap-1 text-xs text-muted-foreground">
        {titulo}
        <Input type={fecha ? "date" : "text"} inputMode={fecha ? undefined : "decimal"}
          placeholder={fecha ? undefined : "$ 0,00"}
          value={i ? hasta : desde}
          onChange={e => i ? cambiar(desde, e.target.value) : cambiar(e.target.value, hasta)}
          className="h-11 min-w-0 text-foreground" />
      </label>
    ))}
  </div>;
}
