"use client";

import { EscanearGuia } from "./escanear-guia";
import { formatoInvalido, type FormatoGuia } from "@/lib/formato-guia";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { destinos, correccion, type Movimiento } from "@/lib/flujo-pedido";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ESTADOS, etiquetaDeEstado, type EstadoPedido as Status } from "@/lib/estados-pedido";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

import { updateOrderStatusAction } from "../actions";
import { registrarMensajeAction } from "./registrar-mensaje";
import { formatCurrency } from "@/lib/format";
import {
  buildStatusMessage,
  buildTrackingUrl,
  normalizePhoneForWhatsApp,
  pickWhatsAppPhone,
  type ShareableOrder,
} from "@/lib/share-message";
import { useEnviarAlTelefono } from "@/lib/enviar-al-telefono";

export function StatusSelector({
  version, pagos, reembolsado, correoDisponible,
  id,
  status,
  carrierName,
  formatoGuia,
  existingTracking,
  pedido,
  telefono,
  telefonoContacto,
  plantillaGuia,
  cobro,
}: {
  id: string;
  status: Status;
  version: string;
  correoDisponible: boolean;
  pagos: { id: string; monto: number; metodo: string | null }[];
  reembolsado: boolean;
  carrierName: string | null;
  formatoGuia: FormatoGuia;
  existingTracking: string | null;
  /** Para poder ofrecer el aviso al cliente en el mismo gesto. */
  pedido: ShareableOrder;
  telefono: string | null;
  telefonoContacto: string | null;
  plantillaGuia: string | null;
  /**
   * Lo que dicen los comprobantes de este pedido.
   *
   * Solo para poder preguntar antes de dar por pagado algo que, según los
   * comprobantes, todavía no está cubierto. Nunca para impedirlo: ver más
   * abajo.
   */
  cobro: {
    total: number;
    confirmado: number;
    falta: number;
    porRevisar: number;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { enKiosco, enviar } = useEnviarAlTelefono();
  const [destino, elegir] = useState<Status | null>(null);
  const [avisarCorreccion, avisar] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [tracking, setTracking] = useState(existingTracking ?? "");
  const [metodo, setMetodo] = useState<"Efectivo" | "Transferencia" | null>(null);
  const [monto, setMonto] = useState("");
  const [rectificar, setRectificar] = useState("");
  const cancelado = status === "CANCELLED";
  const devolver = cancelado && destino === "CANCELLED";
  const manual = metodo !== null;
  const pedirMotivo = destino && !manual && (rectificar || correccion(status, destino));
  const envio = destino === "SHIPPED" && !manual && status !== "DELIVERED";
  const guiaInvalida = envio && formatoInvalido(formatoGuia, tracking);
  const opciones = reembolsado ? [] : destinos(status, !cobro.falta);
  const saldo = formatCurrency(cobro.falta);
  function abrir(nuevo: Status, tipo: "normal" | "manual" | "rectificar" = "normal") {
    avisar(false);
    setMotivo("");
    setMonto("");
    setTracking(existingTracking ?? "");
    setRectificar(tipo === "rectificar" ? pagos[0].id : "");
    setMetodo(tipo === "manual" ? "Efectivo" : null);
    elegir(nuevo);
  }
  function ofrecerAviso(nuevoEstado: Status, guia: string | null, revision: string) {
    const conGuia: ShareableOrder = {
      ...pedido,
      trackingNumber: guia,
      trackingUrl: buildTrackingUrl(
        plantillaGuia,
        guia
      ),
    };
    const mensaje = buildStatusMessage(conGuia, nuevoEstado);
    const numero = normalizePhoneForWhatsApp(
      pickWhatsAppPhone(telefonoContacto, telefono)
    );
    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
      : `https://wa.me/?text=${encodeURIComponent(mensaje)}`;

    /*
      En la tablet, «avisar» es mandarlo al teléfono.

      Lo demás no cambia: se sigue ofreciendo en un aviso con botón y no
      se manda nada solo, por lo mismo de siempre — hay veces que se
      corrige un estado mal puesto y no hay nada que contar.

      El apunte del historial no se pone aquí cuando va por el teléfono:
      lo pone el teléfono al sacarlo. Entre una cosa y otra pueden pasar
      diez minutos, y anotar «mensaje preparado» antes de que exista
      sería anotar algo que aún puede no pasar.
    */
    toast.success("Estado actualizado", {
      description: enKiosco
        ? "¿Le avisas? El mensaje saldrá desde el teléfono."
        : numero
          ? "¿Le avisas al cliente?"
          : "Sin teléfono guardado: se abrirá WhatsApp para elegir el chat.",
      duration: 12000,
      action: {
        label: enKiosco ? "Al teléfono" : "Avisar",
        onClick: () => {
          if (enKiosco) {
            void enviar({
              texto: mensaje,
              telefono: numero,
              orderId: id,
              cliente: pedido.customerName,
              motivo: "estado", version: revision,
            });
            return;
          }
          /* Ver la nota de `share-button.tsx`: primero el apunte, sin
             esperarlo, y después la ventana. */
          void registrarMensajeAction(id, "estado");
          window.open(url, "_blank", "noopener");
        },
      },
    });
  }

  function confirmar() {
    if (!destino || isPending) return;
    const op: Movimiento = { avisarCorreccion, version, motivo, devolver, rectificarPago: rectificar || undefined };
    if (envio) op.guia = tracking;
    if (metodo) op.cobro = { metodo, monto: Number(monto.replace(",", ".")) };
    startTransition(async () => {
      try {
        const res = await updateOrderStatusAction(id, destino, op);
        if (!res.ok) {
          toast.error(res.error);
        } else {
          elegir(null);
          if (!devolver && !rectificar && (envio || (status !== destino && !pedirMotivo)))
            ofrecerAviso(destino, res.guia, res.version);
          else toast.success("Cambio registrado en el historial");
        }
      } catch {
        toast.error("No se pudo confirmar el cambio. Revisa el pedido antes de repetirlo.");
      } finally {
        router.refresh();
      }
    });
  }
  function etiqueta(nuevo: Status) {
    if (cancelado) return "Reactivar como " + etiquetaDeEstado(nuevo);
    if (nuevo === "CANCELLED") return "Cancelar pedido";
    if (nuevo === status) return "Corregir guía";
    if (correccion(status, nuevo)) return "Volver a " + etiquetaDeEstado(nuevo);
    return ({ PAID: "Confirmar pago", PACKED: "Marcar empaquetado", SHIPPED: "Registrar envío", DELIVERED: "Confirmar entrega", PENDING: "Pendiente" })[nuevo];
  }
  const titulo = devolver ? "Registrar reembolso realizado" : rectificar ? "Corregir pago" :
    manual ? "Registrar pago recibido" : destino ? etiqueta(destino) : "";
  return (
    <div className="space-y-3">
      <Select value={status} disabled={isPending || reembolsado} onValueChange={value => {
        const nuevo = opciones.find(o => o === value);
        if (nuevo && nuevo !== status) abrir(nuevo);
      }}>
        <SelectTrigger aria-label="Estado del pedido" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ESTADOS.map(nuevo => (
            <SelectItem key={nuevo} value={nuevo} disabled={nuevo !== status && !opciones.includes(nuevo)}>
              {etiquetaDeEstado(nuevo)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="rounded-lg border p-3 text-sm space-y-1">
        <div className="flex justify-between">Total <strong>{formatCurrency(cobro.total)}</strong></div>
        <div className="flex justify-between">Confirmado neto <strong>{formatCurrency(cobro.confirmado)}</strong></div>
        <p className="font-medium">{cancelado ? (cobro.confirmado > 0 ? "Pendiente de reembolso" : reembolsado ? "Reembolsado · pedido cerrado" : "Sin cobro") :
          cobro.falta ? (cobro.confirmado ? "Pago parcial · falta " : "Por cobrar ") + saldo : "Pago completo"}</p>
      </div>
      {!cancelado && cobro.falta > 0 && (cobro.porRevisar ?
        <p className="text-sm">Revisa los comprobantes pendientes antes de registrar otro pago.</p> :
        <Button size="sm" variant="link" onClick={() => abrir(status === "PENDING" ? "PAID" : status, "manual")}>Registrar pago de {saldo}</Button>)}
      {cancelado && cobro.confirmado > 0 && <Button size="sm" variant="link" onClick={() => abrir("CANCELLED")}>Registrar reembolso</Button>}
      {status === "SHIPPED" && opciones.includes(status) &&
        <Button size="sm" variant="link" onClick={() => abrir(status)}>Corregir guía</Button>}
      {["PAID","PENDING"].includes(status) && pagos.length > 0 && !reembolsado &&
        <Button size="sm" variant="link" onClick={() => abrir("PENDING","rectificar")}>Corregir pago</Button>}
      <Dialog open={!!destino} onOpenChange={abierto => { if (!abierto && !isPending) elegir(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>
              {devolver ? "Confirma solo si ya devolviste " + formatCurrency(cobro.confirmado) + ". El sistema registra la devolución y no transfiere dinero." :
              rectificar ? "Se retirará el importe del saldo confirmado y el pedido quedará pendiente. Usa esta opción solo si el registro era incorrecto." :
              manual ? "Verifica que recibiste el saldo completo de " + saldo + " antes de continuar." + (status === "PENDING" && correoDisponible ? " Se podrá enviar un correo de confirmación." : "") :
              destino === "CANCELLED" ? "Se conservarán los pagos. Si hay dinero recibido, quedará pendiente de reembolso." :
              status === "SHIPPED" && destino === "PACKED" ? "La guía y la fecha de envío quedarán solo en el historial. El pago se conserva." :
              correoDisponible && (envio || (status === "PENDING" && destino === "PAID")) ? "Se podrá enviar un correo al cliente al confirmar." :
              "El cambio quedará registrado en el historial del pedido."}
            </DialogDescription>
          </DialogHeader>
          {manual && <>
            <Label htmlFor="metodo">Método de pago</Label>
            <select className="h-12 rounded border bg-background px-3" id="metodo" value={metodo} onChange={e => setMetodo(e.target.value as typeof metodo)}>
              <option>Efectivo</option><option>Transferencia</option>
            </select>
            <Label htmlFor="importe">Importe recibido</Label>
            <Input id="importe" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} />
          </>}
          {rectificar && <select aria-label="Pago incorrecto" className="h-12 rounded border bg-background" value={rectificar} onChange={e => setRectificar(e.target.value)}>
            {pagos.map((p,i) => <option key={p.id} value={p.id}>{i+1}. {p.metodo || "Comprobante"} · {formatCurrency(p.monto)}</option>)}
          </select>}
          {envio && <>
            <Label htmlFor="tracking">Guía de {carrierName || "la transportadora"}</Label>
            <Input id="tracking" type="text" inputMode={formatoGuia === "numerica" ? "numeric" : "text"}
              autoComplete="off" spellCheck={false} aria-invalid={guiaInvalida}
              aria-describedby={guiaInvalida ? "error-guia" : undefined}
              maxLength={60} value={tracking} onChange={e => setTracking(e.target.value)} />
            {guiaInvalida && <p id="error-guia" role="alert" className="text-sm text-destructive">
              Esta transportadora solo admite números en la guía.
            </p>}
            <EscanearGuia onLeido={setTracking} />
          </>}
          {pedirMotivo && <>
            <Label htmlFor="motivo">Motivo o referencia</Label>
            <Input id="motivo" maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} />
          </>}
          {pedirMotivo && correoDisponible && !devolver && !envio && (
            <label className="flex min-h-12 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5" checked={avisarCorreccion} onChange={e => avisar(e.target.checked)} />
              Enviar al cliente un correo de rectificación
            </label>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => elegir(null)} disabled={isPending}>Volver</Button>
            <Button onClick={confirmar} disabled={isPending || !!(pedirMotivo && !motivo.trim()) ||
              (envio && (guiaInvalida || !tracking.trim() || tracking.trim() === existingTracking)) ||
              (manual && Number(monto.replace(",", ".")) !== cobro.falta)}>
              {isPending ? "Guardando…" : "Confirmar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
