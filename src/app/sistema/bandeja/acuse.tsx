"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useKiosco } from "@/lib/kiosco";
import type { Lado } from "@/lib/estados-puente";
import { compartirArchivo, confirmarLectura } from "./actions";

export function Acuse({ lado, ids, abierto = false }: { lado: Lado; ids: string[]; abierto?: boolean }) {
  const router = useRouter();
  const kiosco = useKiosco();
  const lista = JSON.stringify(ids);
  useEffect(() => {
    const receptor = lado === "tablet" ? kiosco : !kiosco;
    if (!receptor || lista === "[]") return;
    let activo = true;
    function confirmar() {
      if (document.visibilityState !== "visible") return;
      void confirmarLectura(lado, JSON.parse(lista), abierto).then(cambio => {
        if (cambio && activo) router.refresh();
      }).catch(() => {});
    }
    const espera = setTimeout(confirmar, 100);
    document.addEventListener("visibilitychange", confirmar);
    return () => {
      activo = false;
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", confirmar);
    };
  }, [kiosco, lado, lista, abierto, router]);
  return null;
}

export function ArchivoParaTablet() {
  const ref = useRef<HTMLInputElement>(null);
  const [ocupado, empezar] = useTransition();
  const kiosco = useKiosco();
  if (kiosco) return null;
  return <div className="mb-4">
    <Button variant="outline" disabled={ocupado} onClick={() => ref.current?.click()}>
      {ocupado ? "Enviando…" : "Enviar foto o PDF a la tablet"}
    </Button>
    <input ref={ref} hidden type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
      onChange={e => {
        const archivo = e.target.files?.[0];
        if (!archivo) return;
        e.target.value = "";
        if (archivo.size > 8 * 1024 * 1024) return void toast.error("El archivo supera los 8 MB.");
        const datos = new FormData();
        datos.set("archivo", archivo);
        empezar(async () => {
          try {
            const r = await compartirArchivo(datos);
            if (r.error) toast.error(r.error);
            else toast.success("Archivo en la bandeja de la tablet");
          } catch { toast.error("No se pudo enviar el archivo."); }
        });
      }} />
  </div>;
}
