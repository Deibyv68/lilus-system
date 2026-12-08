"use client";

import { FileText, ZoomIn } from "lucide-react";

/**
 * El comprobante que se está asignando, en los dos sitios donde se asigna.
 *
 * ── Por qué está compartido ──
 *
 * Porque hay dos pantallas que hacen lo mismo —el emergente que salta en
 * la tablet y la lista de la bandeja— y son el mismo acto. Si se escribe
 * dos veces, se arregla una sola.
 *
 * ── Por qué dos piezas y no una ──
 *
 * Porque una captura de banco es alta y estrecha, y la pantalla cambia de
 * forma según cómo esté la tablet. En horizontal se planta de pie a la
 * izquierda, con la lista de pedidos al lado. En vertical se pone arriba
 * y la lista debajo. En las dos sale entera y lo bastante grande para
 * leerla sin tocar nada.
 */

/**
 * Vertical: el comprobante arriba, entero y centrado.
 *
 * ── Por qué entero y no recortado ──
 *
 * Porque un comprobante se mira para creérselo, y creérselo es ver la
 * hoja completa: el banco arriba, el monto, el nombre, y abajo el número
 * de comprobante y la cuenta de destino. Enseñar solo la mitad de arriba
 * se lee mejor —cabe más grande— pero obliga a abrir el visor justo
 * cuando hay una duda, que es la única vez que importa.
 *
 * ── Lo que cuesta ──
 *
 * Que baja de tamaño. Una captura de teléfono mide 1080 × 2160: metida
 * entera manda el alto, y el ancho sale a la mitad de ese alto. En la
 * tablet de 1280 la banda se queda con unos 675 px y la imagen va a 337
 * × 675 — lejos del 70 % que daría recortarla, pero tres veces la
 * miniatura de 108 px que había antes; a esa escala se leen el monto, el
 * nombre, el número de comprobante y hasta la cuenta de destino.
 *
 * Pide `75dvh` y no `100dvh` porque el reparto del alto en un flex no es
 * literal: lo que la lista de pedidos no puede dar, lo cede esta banda.
 * Pedir más de esto deja de hacer crecer la imagen y solo le quita
 * pedidos de vista a la lista.
 *
 * ── Por qué se encoge ──
 *
 * Porque debajo hay un buscador, y al tocarlo sube el teclado y se lleva
 * media pantalla. Si esta banda no cediera, se llevaría por delante la
 * lista y el pie del diálogo. Pide `60dvh` y baja hasta `12rem` si hace
 * falta; por debajo de eso ya no se leería y es mejor dejar sitio a lo
 * otro.
 */
export function ComprobanteArriba({
  imagen,
  esPdf,
  onVer,
}: {
  imagen: string;
  esPdf: boolean;
  onVer: () => void;
}) {
  return (
    <div className="relative flex h-[75dvh] min-h-[12rem] shrink items-stretch justify-center overflow-hidden border-b bg-muted/40 min-[900px]:landscape:hidden">
      <button
        type="button"
        onClick={onVer}
        className="group relative cursor-zoom-in overflow-hidden"
        aria-label="Ver el comprobante en grande"
      >
        {esPdf ? (
          <span className="flex h-full w-[18rem] flex-col items-center justify-center gap-2 bg-muted/40 px-4 text-center">
            <FileText className="size-10 text-muted-foreground" />
            <span className="text-sm font-medium">Comprobante en PDF</span>
            <span className="text-2xs text-muted-foreground">
              Tócalo para abrirlo
            </span>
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
              `h-full w-auto`: manda el alto y el ancho sale solo, que es
              lo que deja ver la hoja entera sin deformarla. El tope de
              ancho es para la foto apaisada que también llega alguna vez
              —una pantalla de ordenador, un recibo fotografiado de
              lado—, que si no se comería la banda a lo ancho.
            */
            className="h-full w-auto max-w-full object-contain"
          />
        )}
      </button>

      {/*
        El aviso de que se puede ampliar, siempre puesto y no al pasar el
        ratón: aquí quien mira es un dedo, y un dedo no hace hover. Va en
        la esquina de la banda y no sobre la imagen, que ahora se enseña
        entera justamente para no taparle nada.
      */}
      <span className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-background/85 px-2 py-1 text-2xs text-muted-foreground">
        <ZoomIn className="size-3" /> Toca para ampliarla
      </span>
    </div>
  );
}

/**
 * Horizontal: el mismo comprobante, de pie y a toda la altura.
 *
 * ── Para qué ──
 *
 * Para que en una tablet en horizontal no haga falta abrir nada. Ahí
 * sobra alto —setecientos y pico píxeles— y lo que falta es ancho, que
 * es justo al revés de lo que pide una captura de banco: alta y
 * estrecha. Puesta de pie a la izquierda ocupa un sitio que de todas
 * formas iba a quedar vacío, y el monto y el nombre se leen sin tocar
 * nada.
 *
 * Tocarla abre el visor igual, que es donde se lee la letra pequeña del
 * pie —el número de comprobante— que a este tamaño todavía queda justa.
 */
export function ComprobanteEnGrande({
  imagen,
  esPdf,
  onVer,
}: {
  imagen: string;
  esPdf: boolean;
  onVer: () => void;
}) {
  return (
    <div className="hidden shrink-0 items-stretch border-r bg-muted/30 p-3 min-[900px]:landscape:flex">
      <button
        type="button"
        onClick={onVer}
        className="group relative flex cursor-zoom-in items-center justify-center overflow-hidden rounded-md border bg-white"
        aria-label="Ver el comprobante en grande"
      >
        {esPdf ? (
          <span className="flex h-full w-[16rem] flex-col items-center justify-center gap-2 bg-muted/40 px-4 text-center">
            <FileText className="size-10 text-muted-foreground" />
            <span className="text-sm font-medium">Comprobante en PDF</span>
            <span className="text-2xs text-muted-foreground">
              Tócalo para abrirlo
            </span>
          </span>
        ) : (
          /*
            `h-full w-auto`: manda el alto y el ancho sale solo.

            Así una captura de teléfono se planta de pie y ocupa todo lo
            que el diálogo le deje, y una foto apaisada —que también
            llega alguna— no se estira a lo ancho sin fin: para eso está
            el tope.
          */
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imagen}
            alt="Comprobante recibido"
            className="h-full w-auto max-w-[26rem] object-contain"
          />
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/55 py-1 text-2xs text-white opacity-0 transition-opacity group-hover:opacity-100">
          <ZoomIn className="size-3" /> Ampliar
        </span>
      </button>
    </div>
  );
}
