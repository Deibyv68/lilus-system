import { Pestanas } from "../bandeja/pestanas";
import { Acuse } from "../bandeja/acuse";
import { estadosPuente } from "@/lib/estados-puente";
import { MOTIVO_ENLACE } from "@/lib/destino-kiosco";
import Link from "next/link";
import { Send, Check, ChevronRight, Paperclip } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { enviosRecientes, DIAS_DE_ENVIO } from "@/lib/envios-al-telefono";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Por mandar" };

/**
 * Todo lo que la tablet dejó para que el teléfono mande.
 *
 * ── Por qué existe si ya hay notificación ──
 *
 * Porque la notificación se pierde. Se barre al limpiar la pantalla de
 * avisos, no llega si el teléfono estaba sin datos, o llega y se toca sin
 * mirar mientras se hace otra cosa. Un sistema donde el único camino a un
 * mensaje es una notificación es un sistema que pierde mensajes, y los
 * que pierde son justo los de las clientas que están esperando respuesta.
 *
 * Así que esta lista es el suelo: aquí está todo, avisado o no.
 */
export default async function PorMandar() {
  const envios = await enviosRecientes();
  const estados = await estadosPuente("telefono", envios.map(e => e.id));
  const sinMandar = envios.filter((e) => !e.enviadoAt).length;

  return (
    <>
      <PageHeader
        title="Bandeja"
        description={
          sinMandar === 0
            ? "Nada esperando. Los mensajes y enlaces que prepares desde la tablet aparecen aquí."
            : `${sinMandar} envío${sinMandar === 1 ? "" : "s"} pendiente${sinMandar === 1 ? "" : "s"}.`
        }
      />

      <Pestanas telefono />
      <Acuse lado="telefono" ids={envios.map(e => e.id)} />
      {envios.length === 0 ? (
        <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
          <Send className="mx-auto mb-3 size-10 text-muted-foreground/40" />
          <p className="font-medium">No hay nada por mandar</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Cuando en la tablet se toque «Enviar al teléfono», el mensaje
            aparecerá aquí y llegará un aviso a este teléfono.
          </p>
        </div>
      ) : (
        <>
          <ul className="space-y-2">
            {envios.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/sistema/enviar/${e.id}`}
                  className="flex items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-accent"
                >
                  <div
                    className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg ${
                      e.enviadoAt
                        ? "bg-muted text-muted-foreground"
                        : "bg-primary/10 text-primary"
                    }`}
                  >
                    {e.enviadoAt ? (
                      <Check className="size-5" />
                    ) : (
                      <Send className="size-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-medium">
                      {e.cliente ?? "Sin destinatario"}
                      {e.archivo && (
                        <Paperclip
                          className="size-3.5 text-muted-foreground"
                          aria-label="Lleva una imagen"
                        />
                      )}
                    </p>
                    {/*
                      Dos líneas del mensaje y no más. Lo que hace falta
                      aquí es reconocer cuál es, no leerlo: leerlo es la
                      pantalla siguiente.
                    */}
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {e.motivo === MOTIVO_ENLACE ? "Enlace" : e.texto.trim() || "Abrir chat"}
                    </p>
                    <p className="mt-1 text-2xs text-muted-foreground">
                      {e.enviadoAt
                        ? `${e.motivo === MOTIVO_ENLACE ? "Enlace utilizado" : "Mensaje preparado"} · ${formatDateTime(e.enviadoAt)}`
                        : `${estados[e.id] ?? "Pendiente"} · ${formatDateTime(e.createdAt)}`}
                      {e.creadoPor ? ` · ${e.creadoPor}` : ""}
                    </p>
                  </div>

                  <ChevronRight className="mt-2 size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-6 text-2xs text-muted-foreground">
            Los envíos se guardan durante {DIAS_DE_ENVIO} días. «Abierto» indica que se consultó el detalle, sin confirmar la entrega al cliente.
          </p>
        </>
      )}
    </>
  );
}
