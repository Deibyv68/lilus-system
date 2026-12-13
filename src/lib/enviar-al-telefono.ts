"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useKiosco } from "@/lib/kiosco";
import {
  enviarAlTelefonoAction,
  type ParaElTelefono,
} from "@/app/sistema/enviar/actions";

/**
 * «En la tablet, este botón manda el mensaje al teléfono.»
 *
 * ── Para qué ──
 *
 * El sistema tiene cinco botones que abren WhatsApp: avisar del estado,
 * pedir lo que falta de un pago, mandar el enlace de un pedido nuevo,
 * escribirle a una clienta desde su ficha. En el teléfono funcionan y hay
 * que dejarlos en paz. En la tablet del mostrador no funcionan ninguno:
 * `wa.me` abre la web de WhatsApp pidiendo un código QR de una cuenta que
 * está en el teléfono, en otra habitación.
 *
 * Esto es la pieza que se mete en medio de los cinco. Devuelve si estamos
 * en la tablet y, si lo estamos, la forma de desviar el mensaje.
 *
 * ── Cómo se usa ──
 *
 *     const { enKiosco, enviando, enviar } = useEnviarAlTelefono();
 *     …
 *     if (enKiosco) {
 *       await enviar({ texto, telefono, orderId, cliente, motivo: "estado" });
 *       return;
 *     }
 *     window.open(waUrl, "_blank", "noopener");
 *
 * Y la etiqueta del botón cambia con `enKiosco`, porque prometer
 * «Avisar al cliente» cuando lo que va a pasar es que suene un teléfono
 * en otra habitación es mentir en el sitio más caro: el que se toca.
 *
 * ── Por qué un hook y no un componente ──
 *
 * Porque los cinco botones son distintos entre sí —uno es un enlace, otro
 * vive dentro de un toast, otro dentro de un diálogo— y lo único que
 * comparten es esta decisión. Un componente que los sustituyera a los
 * cinco tendría que aceptar cinco formas, y entonces no habría ahorrado
 * nada.
 */
export function useEnviarAlTelefono() {
  const enKiosco = useKiosco();
  const [enviando, setEnviando] = useState(false);

  /**
   * Deja el recado y avisa al teléfono. Devuelve si se pudo.
   *
   * El toast es parte del trabajo, no un adorno: quien toca el botón en
   * la tablet no ve nada más pasar —no se abre ninguna ventana, no cambia
   * la pantalla— así que sin esto no tendría forma de saber si funcionó.
   */
  async function enviar(p: ParaElTelefono): Promise<boolean> {
    setEnviando(true);
    try {
      const resultado = await enviarAlTelefonoAction(p);
      if (!resultado.ok) {
        toast.error(resultado.error);
        return false;
      }
      toast.success("Enviado al teléfono ✓", {
        description: "Ahí está el mensaje listo para mandar por WhatsApp.",
      });
      return true;
    } catch {
      /*
        Sin red o sin sesión no se puede ni dejar el recado. Se dice, y se
        ofrece el texto: copiarlo a mano y pasarlo es feo, pero es mejor
        que que la clienta no se entere de nada.
      */
      toast.error("No se pudo avisar al teléfono", {
        description: "Copia el mensaje y mándalo desde el teléfono.",
      });
      return false;
    } finally {
      setEnviando(false);
    }
  }

  return { enKiosco, enviando, enviar };
}
