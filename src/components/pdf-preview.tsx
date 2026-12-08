"use client";

import { useEffect, useState } from "react";
import { Loader2, FileWarning, ExternalLink, ZoomIn } from "lucide-react";
import { PrinterDot } from "./printer-dot";
import { PreviewLightbox } from "./preview-lightbox";

/**
 * Muestra el preview de un PDF como imagen PNG. La PNG se genera en el
 * servidor renderizando el PDF real, así es 1:1 lo que va a imprimirse.
 *
 * Al hacer click/tap en la imagen se abre un lightbox a pantalla completa
 * con zoom y pan (gestos pinch en móvil, scroll en desktop).
 *
 * ── De qué tamaño se enseña ──
 *
 * Lo manda el lado corto de la pantalla, y cambia según cómo esté la
 * tablet.
 *
 * En vertical sobra ancho: la etiqueta se estira hasta `maxWidth` o hasta
 * el borde de la tarjeta, lo que llegue antes. Una etiqueta de envío 4×6
 * a 440 px son unos 110 puntos por pulgada — el nombre, la dirección y el
 * teléfono se leen sentado.
 *
 * En horizontal el ancho es de sobra pero el alto está contado (640 px
 * útiles en la tablet), así que manda el alto: la etiqueta se pone de pie
 * ocupando `landscapeHeight` —o el 60 % de la pantalla, lo que sea menos—
 * y el ancho sale solo del propio papel. Para eso quien la usa la pone a
 * un lado y deja los botones al otro.
 *
 * Antes era un número de píxeles y ya: 180 px de ancho para una 4×6, o
 * sea una estampilla. Se veía que había algo impreso y nada más, y para
 * comprobar un nombre había que abrir el visor en cada paso de los seis.
 */
export function PdfPreview({
  url,
  label,
  aspectRatio = "1 / 1",
  maxWidth = 220,
  landscapeHeight = 360,
}: {
  url: string;
  label?: string;
  aspectRatio?: string;
  /** Ancho máximo en vertical. El alto sale del `aspectRatio`. */
  maxWidth?: number;
  /** Alto en horizontal. Ahí manda el alto y el ancho sale solo. */
  landscapeHeight?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [cacheKey, setCacheKey] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setError(false);
    setCacheKey((c) => c + 1);
  }, [url]);

  const pngUrl = (() => {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}format=png&_t=${cacheKey}`;
  })();

  return (
    <>
      {/* En horizontal el marco se aprieta: cada píxel que no gasta el
          borde se lo lleva la etiqueta. */}
      <div className="relative rounded-lg border p-4 bg-muted/30 min-[900px]:landscape:p-3">
        <div className="absolute top-3 right-3 z-10">
          <PrinterDot />
        </div>

        {label && (
          <p className="text-xs font-medium text-muted-foreground mb-3 pr-6 min-[900px]:landscape:mb-2">
            Vista previa · {label}
          </p>
        )}

        <button
          type="button"
          onClick={() => loaded && !error && setLightboxOpen(true)}
          disabled={!loaded || error}
          /*
            El tamaño va por variables y no en el `style`, porque lo de
            `style` gana siempre y aquí hace falta que una media query
            pueda cambiarlo. En vertical: todo el ancho que haya, con
            tope. En horizontal: alto fijo y ancho automático.
          */
          className="relative mx-auto block w-full max-w-[var(--ancho-previa)] bg-white dark:bg-zinc-100 shadow-sm rounded-sm overflow-hidden disabled:cursor-not-allowed cursor-zoom-in group min-[900px]:landscape:h-[var(--alto-previa)] min-[900px]:landscape:w-auto min-[900px]:landscape:max-w-full"
          style={
            {
              "--ancho-previa": `${maxWidth}px`,
              /*
                El tope en píxeles es el que pide el papel; el `dvh` es
                el que manda cuando la pantalla es baja. En la tablet
                apaisada hay 640 px de alto y la cabecera se lleva casi
                200: sin esta mitad, la previa sola pasaría del borde y
                los botones quedarían debajo del pliegue, que es lo
                contrario de lo que esta pantalla busca.
              */
              "--alto-previa": `min(${landscapeHeight}px, 60dvh)`,
              aspectRatio,
            } as React.CSSProperties
          }
          aria-label="Ampliar previa"
        >
          {!loaded && !error && (
            <div className="absolute inset-0 flex items-center justify-center bg-muted">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
              <FileWarning className="size-6 text-muted-foreground" />
              <p className="text-3xs text-muted-foreground leading-tight">
                No se pudo generar el preview
              </p>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="text-3xs text-primary inline-flex items-center gap-1 underline"
              >
                <ExternalLink className="size-3" /> Abrir PDF
              </a>
            </div>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={cacheKey}
                src={pngUrl}
                alt={label ?? "preview"}
                className="w-full h-full object-contain block"
                onLoad={() => setLoaded(true)}
                onError={() => setError(true)}
              />
              {/* Indicador "tocar para ampliar" — visible solo cuando carga */}
              {loaded && (
                <div className="absolute bottom-1.5 right-1.5 size-7 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity">
                  <ZoomIn className="size-3.5" />
                </div>
              )}
            </>
          )}
        </button>

        <p className="text-3xs text-muted-foreground text-center mt-2 min-[900px]:landscape:mt-1.5">
          Toca la imagen para ampliar
        </p>
      </div>

      <PreviewLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        imageUrl={pngUrl}
        pdfUrl={url}
        title={label}
      />
    </>
  );
}
