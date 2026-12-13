"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { registrarMensajeAction } from "./registrar-mensaje";
import { MessageCircle, Copy, ExternalLink, Share2, Smartphone } from "lucide-react";
import { useEnviarAlTelefono } from "@/lib/enviar-al-telefono";
import {
  buildStatusMessage,
  buildTrackingUrl,
  normalizePhoneForWhatsApp,
  pickWhatsAppPhone,
  statusShareLabel,
  type OrderStatus,
  type ShareableOrder,
} from "@/lib/share-message";

export function ShareButton({
  orderId, version,
  order,
  status,
  customerPhone,
  customerContactPhone,
  carrierTrackingTemplate,
}: {
  orderId: string; version: string;
  order: ShareableOrder;
  status: OrderStatus;
  customerPhone: string | null;
  customerContactPhone: string | null;
  carrierTrackingTemplate: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { enKiosco, enviando, enviar } = useEnviarAlTelefono();

  const enrichedOrder: ShareableOrder = {
    ...order,
    trackingUrl: buildTrackingUrl(
      carrierTrackingTemplate,
      order.trackingNumber
    ),
  };
  const message = buildStatusMessage(enrichedOrder, status);

  // Elegir el teléfono para WhatsApp: contactPhone > phone
  const targetPhone = pickWhatsAppPhone(customerContactPhone, customerPhone);
  const waPhone = normalizePhoneForWhatsApp(targetPhone);
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;

  /*
    Se anota que el mensaje se preparó, sin esperar la respuesta.

    Si se esperara al servidor antes de abrir WhatsApp, la ventana ya no
    colgaría del clic y el navegador la bloquearía por emergente. Así
    que el apunte va por su lado: si falla, se pierde una línea del
    historial; al revés, se perdería el mensaje.
  */
  function anotar() {
    void registrarMensajeAction(orderId, "estado");
  }

  function clickShare() {
    /*
      En la tablet del mostrador este botón no abre WhatsApp: lo manda al
      teléfono.

      Antes abría `wa.me` en el Chromium del kiosco, que lleva a la web de
      WhatsApp pidiendo que se escanee un código QR — con la cuenta en el
      teléfono, en otra habitación. O sea que el botón estaba y no servía.

      Tampoco hace falta el diálogo de «sin teléfono»: haya número o no,
      el recado sale igual y el chat se elige allá, donde están los chats.
      El apunte del historial lo pone el teléfono al sacarlo de verdad.
    */
    if (enKiosco) {
      void enviar({
        texto: message,
        telefono: waPhone,
        orderId,
        cliente: order.customerName,
        motivo: "estado", version,
      });
      return;
    }

    if (waPhone) {
      // Tiene teléfono → abre WhatsApp directo al chat
      anotar();
      window.open(waUrl, "_blank", "noopener");
    } else {
      /*
        Abrir el diálogo todavía no es preparar nada: desde ahí se puede
        cerrar sin copiar ni abrir WhatsApp. Se anota en los dos botones
        de dentro, que son los que sí sacan el mensaje de la pantalla.
      */
      setOpen(true);
    }
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      anotar();
      toast.success("Mensaje copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  }

  function openWhatsApp() {
    anotar();
    window.open(waUrl, "_blank", "noopener");
  }

  return (
    <>
      {/*
        La etiqueta dice lo que va a pasar, y en la tablet lo que pasa es
        otra cosa. Prometer «avisar al cliente» cuando lo que ocurre es
        que suena un teléfono en otra habitación sería mentir justo en el
        sitio que se toca.
      */}
      <Button
        type="button"
        className="w-full bg-green-600 hover:bg-green-700 text-white"
        onClick={clickShare}
        disabled={enviando}
      >
        {enKiosco ? (
          <>
            <Smartphone className="size-4" /> Enviar al teléfono
          </>
        ) : (
          <>
            <Share2 className="size-4" /> {statusShareLabel(status)}
          </>
        )}
      </Button>

      {/* Dialog solo aparece si no hay teléfono guardado */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="size-5 text-green-600" />
              Compartir pedido
            </DialogTitle>
            <DialogDescription>
              No hay teléfono del cliente registrado. Puedes copiar el mensaje
              o abrir WhatsApp Web para pegarlo manualmente.
            </DialogDescription>
          </DialogHeader>

          <Textarea
            readOnly
            value={message}
            className="font-mono text-xs h-64 resize-none"
            onFocus={(e) => e.currentTarget.select()}
          />

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={copyMessage}>
              <Copy className="size-4" /> Copiar
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={openWhatsApp}
            >
              <ExternalLink className="size-4" /> Abrir WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
