import path from "node:path";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { Canvas } from "@napi-rs/canvas";

/*
  Dibujar un PDF para verlo como imagen.

  Esto hablaba con `pdf-to-png-converter`, que es una capa finita sobre
  pdf.js y @napi-rs/canvas —lo mismo que hay aquí abajo— pero que en
  Windows no arranca: le pasa a pdf.js la carpeta de tablas de
  caracteres terminada en `\`, y pdf.js exige `/`. El error es
  «Invalid factory url ... must include trailing slash» y la librería no
  deja cambiar esa ruta. Así que se dibuja a mano y queda igual de corto.
*/

/* Las carpetas de datos que pdf.js puede necesitar según el PDF: tablas
   de caracteres para los PDF asiáticos, las catorce fuentes estándar
   cuando el PDF no las incrusta, los perfiles de color y los
   decodificadores de imagen.

   pdf.js las lee con `fs`, pero valida que terminen en `/` —de ahí el
   `posix` en vez del separador del sistema, que en Windows es `\`.

   Y hay que encontrarlas. `require.resolve` es lo correcto en Node, pero
   dentro de Turbopack devuelve una ruta inventada («[externals]/...»)
   porque el paquete está declarado como externo: si se usa tal cual,
   pdf.js busca las fuentes donde no están y el PDF sale con el texto en
   blanco sin que nada falle. Así que se comprueba que la carpeta exista
   de verdad, y si no, se busca en `node_modules` del proyecto. */
const raizPdfjs = () => {
  const candidatas = [];
  try {
    candidatas.push(
      path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"))
    );
  } catch {
    /* Bajo el empaquetador puede ni resolver; abajo está el plan B. */
  }
  candidatas.push(path.join(process.cwd(), "node_modules", "pdfjs-dist"));
  return candidatas.find((dir) => existsSync(path.join(dir, "cmaps")));
};

const datos = (carpeta: string) => {
  const raiz = raizPdfjs();
  if (!raiz) return undefined;
  return `${path.join(raiz, carpeta).split(path.sep).join("/")}/`;
};

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjs: Pdfjs | undefined;

async function abrir(bytes: Buffer | Uint8Array) {
  pdfjs ??= (await import("pdfjs-dist/legacy/build/pdf.mjs")) as Pdfjs;
  const tarea = pdfjs.getDocument({
    /* Copia: pdf.js rechaza un Buffer de Node («provide binary data as
       Uint8Array»), y además se queda con el array mientras dibuja. */
    data: new Uint8Array(bytes),
    cMapUrl: datos("cmaps"),
    cMapPacked: true,
    standardFontDataUrl: datos("standard_fonts"),
    iccUrl: datos("iccs"),
    wasmUrl: datos("wasm"),
  });
  try {
    return await tarea.promise;
  } catch (error) {
    await tarea.destroy();
    throw error;
  }
}

/* El dibujo en sí. `soloUnaHoja` devuelve null si el PDF trae más de una
   (lo que quiere `pdfAImagen`); sin él se dibuja la primera y basta. */
async function dibujar(
  bytes: Buffer | Uint8Array,
  scale: number,
  soloUnaHoja = false
): Promise<Buffer | null> {
  const doc = await abrir(bytes);
  try {
    if (doc.numPages < 1) throw new Error("PDF sin páginas");
    if (soloUnaHoja && doc.numPages !== 1) return null;
    const pagina = await doc.getPage(1);
    const viewport = pagina.getViewport({ scale });
    const lienzo = new Canvas(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height)
    );
    const contexto = lienzo.getContext("2d");
    try {
      await pagina.render({
        // pdf.js pide los tipos del navegador; @napi-rs/canvas da los suyos,
        // que cumplen lo que de verdad usa para dibujar.
        canvasContext: contexto as unknown as CanvasRenderingContext2D,
        canvas: lienzo as unknown as HTMLCanvasElement,
        viewport,
      }).promise;
      return lienzo.toBuffer("image/png");
    } finally {
      pagina.cleanup();
    }
  } finally {
    await doc.destroy();
  }
}

/**
 * Convierte un Buffer de PDF a PNG (primera página).
 *
 * @param pdfBuffer Buffer con el PDF
 * @param scale Multiplicador del viewport. 2 = doble resolución (recomendado
 *              para que se vea nítido en pantallas Retina sin ser enorme).
 *              Defaults: 2.0
 * @returns Buffer del PNG (primera página)
 */
export async function renderPdfToPng(
  pdfBuffer: Buffer | Uint8Array,
  scale: number = 2.0
): Promise<Buffer> {
  const png = await dibujar(pdfBuffer, scale);
  if (!png) throw new Error("PDF sin páginas");
  return png;
}

/**
 * Lo mismo, pero para cuando el PDF puede no valer: devuelve `null` en vez
 * de lanzar si tiene más de una hoja o si no se puede dibujar.
 *
 * Una hoja sola porque esto es para comprobantes de pago —una captura del
 * banco guardada como PDF—, y de un PDF de varias hojas una imagen de la
 * primera escondería el resto.
 */
export async function pdfAImagen(
  pdfBuffer: Buffer | Uint8Array
): Promise<Buffer | null> {
  try {
    return await dibujar(pdfBuffer, 2, true);
  } catch (e) {
    console.warn(
      "[comprobantes] no se pudo convertir el PDF a imagen, se guarda tal cual:",
      (e as Error).message
    );
    return null;
  }
}
