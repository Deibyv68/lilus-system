"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { QrCode, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useKiosco } from "@/lib/kiosco";
import { destinoSeguro, documentoInterno, nombreDestino, MOTIVO_ENLACE } from "@/lib/destino-kiosco";
import { enviarAlTelefonoAction, generarQrAction } from "@/app/sistema/enviar/actions";
import { VisorDocumento } from "./visor-documento";

export function EnlacesKiosco() {
  const activo = useKiosco();
  const router = useRouter();
  const ruta = usePathname();
  const [url, mostrar] = useState<string | null>(null);

  useEffect(() => {
    if (!activo) return;
    function interceptar(valor: string, ventana: boolean) {
      let u: URL;
      try { u = new URL(valor, location.href); }
      catch { toast.error("Enlace inválido."); return true; }
      const local = u.origin === location.origin;
      const interna = local && /^\/(sistema|login)(\/|$)/.test(u.pathname);
      if (interna) {
        if (ventana) router.push(u.pathname + u.search + u.hash);
        return ventana;
      }
      const destino = destinoSeguro(local ? u.pathname + u.search + u.hash : u.href);
      if (destino) mostrar(destino);
      else toast.error("El kiosco no puede abrir este tipo de enlace.");
      return true;
    }
    function pulsar(e: MouseEvent) {
      const a = e.composedPath().find((n): n is HTMLAnchorElement => n instanceof HTMLAnchorElement);
      if (!a?.hasAttribute("href")) return;
      const ventana = !!(a.target && a.target !== "_self") || e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1;
      if (!interceptar(a.href, ventana)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    function menu(e: Event) {
      if (e.target instanceof Element && e.target.closest("a[href]")) e.preventDefault();
    }
    function salir(e: SubmitEvent) {
      if (!(e.target instanceof HTMLFormElement)) return;
      const boton = e.submitter;
      const url = boton?.getAttribute("formaction") || e.target.action;
      // React usa una acción javascript: de reserva para sus formularios hidratados.
      if (url.startsWith("javascript:throw new Error(")) return;
      const target = boton?.getAttribute("formtarget") || e.target.target;
      let local = false;
      try { local = new URL(url, location.href).origin === location.origin; } catch { /* inválida */ }
      if (!local || (target && target !== "_self")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        toast.error("No se pueden enviar formularios fuera del kiosco.");
      }
    }
    const abrir = window.open;
    window.open = (valor) => {
      if (valor) interceptar(String(valor), true);
      return null;
    };
    window.addEventListener("click", pulsar, true);
    window.addEventListener("auxclick", pulsar, true);
    window.addEventListener("contextmenu", menu, true);
    window.addEventListener("submit", salir, true);
    return () => {
      window.open = abrir;
      window.removeEventListener("click", pulsar, true);
      window.removeEventListener("auxclick", pulsar, true);
      window.removeEventListener("contextmenu", menu, true);
      window.removeEventListener("submit", salir, true);
    };
  }, [activo, router]);

  if (!activo || !url) return null;
  const id = ruta.match(/^\/sistema\/pedidos\/([^/]+)/)?.[1];
  return <Destino key={url} url={url} pedido={id && !["nuevo", "lote"].includes(id) ? id : undefined}
    cerrar={() => mostrar(null)} />;
}

function Destino({ url, pedido, cerrar }: { url: string; pedido?: string; cerrar: () => void }) {
  const [qr, setQr] = useState("");
  const [ocupado, trabajar] = useState(false);
  const documento = documentoInterno(url);
  const numero = pedido && document.querySelector<HTMLElement>("[data-numero-pedido]")?.dataset.numeroPedido;
  async function ejecutar(codigo: boolean) {
    trabajar(true);
    try {
      if (codigo) {
        const imagen = await generarQrAction(new URL(url, location.href).href);
        if (!imagen) return void toast.error("No se pudo generar el QR. Prueba a enviarlo al teléfono.");
        setQr(imagen);
      } else {
        const r = await enviarAlTelefonoAction({ texto: url, motivo: MOTIVO_ENLACE, orderId: pedido });
        if (!r.ok) return void toast.error(r.error);
        toast.success("Enlace preparado", { description: "En el teléfono, abre Bandeja → Al teléfono." });
        cerrar();
      }
    } catch { toast.error("No se pudo preparar el enlace. Vuelve a intentarlo."); }
    finally { trabajar(false); }
  }
  return (
    <Dialog open onOpenChange={v => { if (!v && !ocupado) cerrar(); }}>
      <DialogContent className={`max-h-[88dvh] overflow-auto ${documento ? "sm:max-w-3xl" : ""}`}>
        <DialogTitle>{documento ? "Vista previa" : "Abrir en el teléfono"}</DialogTitle>
        <DialogDescription className="break-all">
          {nombreDestino(url)}{numero && " · Pedido " + numero}
          {!url.startsWith("/") && <span className="block max-h-24 overflow-y-auto mt-1">{url}</span>}
          {url.startsWith("/api/") && <span className="block">Se requiere una sesión de LILUS en el teléfono.</span>}
        </DialogDescription>
        {qr ? <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Escanea para abrir el enlace" className="mx-auto w-64 max-w-full bg-white p-3" />
          <p className="mt-2 text-sm">Escanea con la cámara del teléfono.</p>
        </div> : documento && <VisorDocumento url={url} />}
        <div className="flex flex-wrap gap-2">
          <Button disabled={ocupado} onClick={() => ejecutar(false)}><Smartphone /> Enviar al teléfono</Button>
          <Button variant="outline" disabled={ocupado} onClick={() => qr ? setQr("") : ejecutar(true)}>
            <QrCode /> {qr ? "Ocultar QR" : "Mostrar código QR"}
          </Button>
          <Button variant="ghost" disabled={ocupado} onClick={cerrar}>{documento ? "Cerrar" : "Cancelar"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
