"use client";

import { useEffect, useRef, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { PDFDocumentProxy } from "pdfjs-dist";

export function VisorDocumento({ url }: { url: string }) {
  const [imagen, setImagen] = useState("");
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pagina, cambiar] = useState(1);
  const [error, fallo] = useState(false);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const impresion = useRef<HTMLIFrameElement>(null);
  const [archivo, guardar] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    let recurso = "";
    let destruir: (() => void) | undefined;
    async function cargar() {
      const r = await fetch(url, { signal: ctrl.signal, redirect: "error" });
      if (!r.ok) throw Error();
      const blob = await r.blob();
      if (ctrl.signal.aborted) return;
      if (!/^image\/(png|jpeg|webp|gif|avif|heic)$/.test(blob.type) && blob.type !== "application/pdf") throw Error();
      recurso = URL.createObjectURL(blob);
      guardar(recurso);
      if (blob.type !== "application/pdf") return setImagen(recurso);
      const lib = await import("pdfjs-dist");
      if (ctrl.signal.aborted) return;
      const worker = new Worker(new URL("./lector-pdf.worker.ts", import.meta.url), { type: "module" });
      const motor = lib.PDFWorker.create({ port: worker });
      const tarea = lib.getDocument({ url: recurso, worker: motor });
      destruir = () => { void tarea.destroy().finally(() => { motor.destroy(); worker.terminate(); }); };
      const doc = await tarea.promise;
      if (!ctrl.signal.aborted) setPdf(doc);
    }
    cargar().catch(() => { if (!ctrl.signal.aborted) fallo(true); });
    return () => { ctrl.abort(); destruir?.(); if (recurso) URL.revokeObjectURL(recurso); };
  }, [url]);

  useEffect(() => {
    if (!pdf) return;
    let cancelar = false;
    let parar: (() => void) | undefined;
    pdf.getPage(pagina).then(p => {
      const canvas = lienzo.current;
      if (cancelar || !canvas) return;
      const base = p.getViewport({ scale: 1 });
      const viewport = p.getViewport({ scale: Math.min(3, 2200 / Math.max(base.height, base.width)) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const tarea = p.render({ canvas, viewport });
      parar = () => tarea.cancel();
      return tarea.promise;
    }).catch(() => { if (!cancelar) fallo(true); });
    return () => { cancelar = true; parar?.(); };
  }, [pdf, pagina]);

  if (error) return <p role="alert">No se pudo mostrar el archivo. Puedes enviarlo al teléfono.</p>;
  if (!pdf && !imagen) return <p role="status">Cargando archivo…</p>;
  return <>
    <TransformWrapper key={pagina} centerOnInit>
      {({zoomIn,zoomOut}) => <>
        <TransformComponent wrapperStyle={{width:"100%",height:"48dvh",background:"#eee"}}>
          {pdf ? <canvas ref={lienzo} className="max-w-[80vw] max-h-[48dvh]" /> :
            // eslint-disable-next-line @next/next/no-img-element
            <img alt="Archivo recibido" src={imagen} className="max-w-[80vw] max-h-[48dvh]" onError={() => fallo(true)} />}
        </TransformComponent>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button variant="outline" aria-label="Alejar" onClick={() => zoomOut()}>−</Button>
          <Button variant="outline" aria-label="Acercar" onClick={() => zoomIn()}>+</Button>
          {pdf && pdf.numPages > 1 && <>
            <Button variant="outline" disabled={pagina <= 1} onClick={() => cambiar(pagina-1)}>Anterior</Button>
            {pagina} / {pdf.numPages}
            <Button variant="outline" disabled={pagina >= pdf.numPages} onClick={() => cambiar(pagina+1)}>Siguiente</Button>
          </>}
          <Button variant="outline" onClick={() => {
            try { impresion.current?.contentWindow?.print(); }
            catch { toast.error("Este navegador no permite imprimir el archivo."); }
          }}>Imprimir</Button>
        </div>
      </>}
    </TransformWrapper>
    <iframe ref={impresion} title="Impresión del documento" src={archivo} className="absolute h-0 w-0 border-0" tabIndex={-1} />
  </>;
}
