"use client";

import { Smartphone } from "lucide-react";
import { useEnviarAlTelefono } from "@/lib/enviar-al-telefono";

/**
 * El número de WhatsApp de una clienta, como camino al chat.
 *
 * ── Por qué no es un enlace y punto ──
 *
 * Porque en la tablet del mostrador un `wa.me` no lleva al chat: lleva a
 * la web de WhatsApp pidiendo que se escanee un código QR de una cuenta
 * que vive en el teléfono. Era el único de los cinco botones de WhatsApp
 * del sistema que no mandaba ningún mensaje —solo abre la conversación—
 * y por eso se quedó fuera la primera vez.
 *
 * Pero es el mismo problema: alguien lo toca, no pasa nada útil, y la
 * conclusión es que el sistema está roto.
 *
 * ── Qué manda al teléfono si no hay mensaje ──
 *
 * El número, y nada más. Al teléfono le llega un recado sin texto y la
 * pantalla de enviar lo dice así: «esto solo abre el chat». Es el único
 * caso en que el puente no lleva un mensaje, y es a propósito: lo que se
 * está pidiendo es empezar una conversación, no continuar una.
 */
export function AbrirChat({
  numero,
  cliente,
}: {
  /** Tal como está guardado, para enseñarlo: 09…  */
  numero: string;
  cliente: string;
}) {
  const { enKiosco, enviando, enviar } = useEnviarAlTelefono();

  /*
    El 0 de delante se cambia por el 593.

    WhatsApp quiere el número con código de país y sin el cero nacional.
    Es la misma cuenta que hacía el enlace de antes; se mantiene tal cual
    para no cambiar a qué chat se llega.
  */
  const paraWhatsApp = `593${numero.replace(/^0/, "")}`;

  if (enKiosco) {
    return (
      <button
        type="button"
        disabled={enviando}
        onClick={() =>
          void enviar({ texto: "", telefono: paraWhatsApp, cliente })
        }
        className="inline-flex items-center gap-1.5 text-primary tabular-nums disabled:opacity-60"
      >
        {numero}
        <Smartphone className="size-3.5" aria-label="Abrir el chat en el teléfono" />
      </button>
    );
  }

  return (
    <a
      href={`https://wa.me/${paraWhatsApp}`}
      target="_blank"
      rel="noreferrer"
      className="text-primary tabular-nums"
    >
      {numero}
    </a>
  );
}
