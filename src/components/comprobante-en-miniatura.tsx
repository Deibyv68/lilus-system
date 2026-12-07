"use client";

import { FileText, ZoomIn } from "lucide-react";
import { formatDateTime } from "@/lib/format";

/**
 * El comprobante que se está asignando: pequeño, al lado del texto.
 *
 * ── Por qué una miniatura y no la imagen ──
 *
 * Porque una captura de banco no se lee a ningún tamaño que quepa en un
 * diálogo: la letra con el nombre de quien pagó es diminuta y hay que
 * abrirla igual. Puesta en grande ocupaba un tercio de la pantalla para
 * no contestar la pregunta, y empujaba la lista de pedidos —que es el
 * trabajo— fuera del borde inferior.
 *
 * Así que la miniatura sirve para dos cosas: reconocer que es la que
 * llegó, y ser el botón para verla de verdad.
 *
 * ── Por qué está compartida ──
 *
 * Porque hay dos sitios donde se asigna un comprobante —el emergente que
 * salta en la tablet y la lista de la bandeja— y son el mismo acto. Si se
 * escribe dos veces, se arregla una sola.
 */
export function ComprobanteEnMiniatura({
  imagen,
  esPdf,
  creadoPor,
  createdAt,
  onVer,
}: {
  imagen: string;
  esPdf: boolean;
  creadoPor?: string | null;
  createdAt: string;
  onVer: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b bg-muted/30 px-4 py-2.5">
      <button
        type="button"
        onClick={onVer}
        className="group relative h-[150px] w-[108px] shrink-0 overflow-hidden rounded-md border bg-white"
        aria-label="Ver el comprobante en grande"
      >
        {esPdf ? (
          <span className="flex size-full flex-col items-center justify-center gap-1 bg-muted/40">
            <FileText className="size-7 text-muted-foreground" />
            <span className="text-2xs font-medium">PDF</span>
          </span>
        ) : (
          /*
            Con <img> y no con next/image, por lo mismo que en la bandeja:
            el optimizador pide la imagen desde el servidor, sin la cookie
            de sesión, y esa ruta le responde 404.
          */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imagen}
            alt="Comprobante recibido"
            /*
              Recortada por arriba, no encogida entera. En una captura de
              banco lo que identifica el pago —el logo, el monto, el
              nombre— está en el tercio de arriba; el resto es el pie
              legal. Con `contain` se veía la hoja completa, ilegible.
            */
            className="size-full object-cover object-top"
          />
        )}
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-2xs text-white">
          <ZoomIn className="size-3" /> Ver
        </span>
      </button>

      <div className="min-w-0 text-sm leading-snug">
        <p className="font-medium">Comprobante recibido</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {creadoPor
            ? `${creadoPor} · ${formatDateTime(createdAt)}`
            : formatDateTime(createdAt)}
        </p>
        <p className="mt-1.5 text-2xs text-muted-foreground">
          Toca la imagen para verla en grande.
        </p>
      </div>
    </div>
  );
}
