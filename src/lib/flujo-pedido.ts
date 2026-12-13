import type { EstadoPedido } from "./estados-pedido";

export const pasos: EstadoPedido[] = ["PENDING", "PAID", "PACKED", "SHIPPED", "DELIVERED"];
export type Movimiento = {
  version: string;
  guia?: string;
  motivo?: string;
  cobro?: { metodo: "Efectivo" | "Transferencia"; monto: number };
  devolver?: boolean;
  avisarCorreccion?: boolean;
  rectificarPago?: string;
};

export function destinos(actual: EstadoPedido, cubierto: boolean): EstadoPedido[] {
  if (actual === "CANCELLED") return [cubierto ? "PAID" : "PENDING"];
  const i = pasos.indexOf(actual);
  const opciones: EstadoPedido[] = [];
  if (i < pasos.length - 1 && cubierto) opciones.push(pasos[i + 1]);
  if (i > 1 && cubierto) opciones.push(pasos[i - 1]);
  if (actual === "SHIPPED" && cubierto) opciones.push("SHIPPED");
  if (i < 4) opciones.push("CANCELLED");
  return opciones;
}

export function correccion(actual: EstadoPedido, destino: EstadoPedido) {
  return actual === "CANCELLED" || destino === "CANCELLED" ||
    pasos.indexOf(destino) <= pasos.indexOf(actual);
}

export function tieneEnvio(estado: string) {
  return estado === "SHIPPED" || estado === "DELIVERED";
}
