"use client";

import { useMemo, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDate } from "@/lib/format";
import { colorDeEstado, etiquetaDeEstado } from "@/lib/estados-pedido";
import { EtiquetaDePago } from "@/components/etiqueta-de-pago";
import { estadoDePago, type ComprobanteParaContar } from "@/lib/pago-del-pedido";

export type PedidoParaElegir = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  cliente: string;
  comprobantes: ComprobanteParaContar[];
};

/**
 * «¿De qué pedido es esto?» — la lista para elegir uno.
 *
 * ── Por qué es compartida ──
 *
 * La usan tres entradas que hacen lo mismo con cosas distintas: el
 * comprobante que llega compartido desde WhatsApp, el que la tablet
 * recibe en su emergente, y la ubicación que llega al abrirla «con»
 * LILUS. En todas, quien llega viene de otra app y lo único que falta es
 * decir a qué pedido pertenece.
 *
 * Escribirla tres veces habría significado tres búsquedas que se
 * comportan distinto, y tres sitios donde arreglar el mismo detalle.
 *
 * ── El buscador ──
 *
 * Treinta pedidos no caben en una pantalla de teléfono. Quien acaba de
 * hablar con la clienta tiene su nombre fresco, así que escribirlo es más
 * rápido que desplazarse buscando el número.
 */
export function ElegirPedido({
  pedidos,
  onElegir,
  encabezado,
  variante = "bloque",
}: {
  pedidos: PedidoParaElegir[];
  /** Devuelve un error si no se pudo. Si va bien, suele redirigir. */
  onElegir: (id: string) => Promise<{ ok: boolean; error?: string } | void>;
  /** Lo que se está a punto de enganchar, para poder verlo antes. */
  encabezado?: React.ReactNode;
  /**
   * Cómo se reparte el alto.
   *
   * `bloque` crece hacia abajo y deja que haga scroll quien lo contenga.
   * Es lo que quieren una página y un diálogo pequeño.
   *
   * `columna` se queda dentro del alto que le den: el buscador se clava
   * arriba y solo la lista se desplaza. Hace falta en la tablet, donde el
   * diálogo entero media 1177 px en una pantalla de 1280 y, con el
   * teclado abierto, el título se iba por encima del borde — se buscaba a
   * ciegas, sin ver qué comprobante se estaba asignando.
   */
  variante?: "bloque" | "columna";
}) {
  const [texto, setTexto] = useState("");
  const [trabajando, empezar] = useTransition();

  /**
   * Primero los que todavía deben plata.
   *
   * Un comprobante que acaba de llegar es, casi siempre, el pago de algo
   * que estaba sin pagar. Ordenar por fecha ponía arriba el pedido más
   * reciente, que es otra cosa — y en una lista de treinta, el que se
   * buscaba quedaba a seis dedazos de distancia.
   *
   * Dentro de cada grupo se respeta el orden que vino, que ya trae su
   * propio criterio de quien hizo la consulta.
   */
  const ordenados = useMemo(() => {
    const debe = (p: PedidoParaElegir) =>
      estadoDePago(p.comprobantes, p.total).cuadra ? 1 : 0;
    return [...pedidos].sort((a, b) => debe(a) - debe(b));
  }, [pedidos]);

  const busca = texto.trim().toLowerCase();
  const visibles = busca
    ? ordenados.filter(
        (p) =>
          p.cliente.toLowerCase().includes(busca) ||
          p.orderNumber.toLowerCase().includes(busca)
      )
    : ordenados;

  const enColumna = variante === "columna";

  const lista = (
    <>
      {visibles.length === 0 && (
        <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Ningún pedido con eso.
        </p>
      )}

      <ul className="space-y-1.5">
        {visibles.map((p) => (
          <li key={p.id}>
            {/*
              Dos líneas y no cuatro.

              La tarjeta llevaba el nombre, el número, el total, dos
              etiquetas y la fecha con hora, cada cosa en su renglón: 128
              px por pedido, o sea cinco pedidos por pantalla en la
              tablet. Lo que de verdad se mira para elegir es el nombre y
              el monto; lo demás es para desempatar cuando una clienta
              tiene dos pedidos abiertos, y para eso basta con que esté.
            */}
            <button
              type="button"
              onClick={() =>
                empezar(async () => {
                  const r = await onElegir(p.id);
                  // Si todo va bien la acción redirige y esto no se ve.
                  if (r && !r.ok) toast.error(r.error ?? "No se pudo");
                })
              }
              disabled={trabajando}
              className="w-full rounded-xl border bg-card px-3 py-2 text-left transition-colors hover:bg-accent disabled:opacity-60"
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate font-medium leading-tight">
                  {p.cliente}
                </p>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatCurrency(p.total)}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-2xs text-muted-foreground">
                <span className="font-mono">{p.orderNumber}</span>
                <span
                  className={`rounded px-1.5 py-px font-medium ${colorDeEstado(p.status)}`}
                >
                  {etiquetaDeEstado(p.status)}
                </span>
                <EtiquetaDePago
                  estado={p.status}
                  total={p.total}
                  comprobantes={p.comprobantes}
                />
                {/* Solo la fecha: la hora no desempata nada y empujaba el
                    resto de la línea a un segundo renglón. */}
                <span className="ml-auto shrink-0">
                  {formatDate(p.createdAt)}
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
    </>
  );

  const buscador = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Busca por nombre o número de pedido"
        data-buscador="pedidos"
        className="pl-9"
        aria-label="Buscar el pedido"
      />
    </div>
  );

  if (enColumna) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {encabezado}
        <div className="shrink-0 px-4 pb-2 pt-3">{buscador}</div>
        {/*
          `min-h-0` no es un adorno: sin él, un hijo de flex se niega a
          encogerse por debajo de su contenido y la lista empuja el
          diálogo entero hasta pasarse de la pantalla, que es exactamente
          el fallo que esto viene a arreglar.
        */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3">{lista}</div>
      </div>
    );
  }

  return (
    <div className={cn("space-y-4")}>
      {encabezado}
      {buscador}
      {lista}
    </div>
  );
}
