import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EnviarALaTablet } from "./enviar-a-la-tablet";

export const dynamic = "force-dynamic";

/**
 * El paso previo del teléfono: mirar el comprobante y pasarlo a la tablet.
 *
 * ── De dónde viene ──
 *
 * De `/api/compartir`, que ya guardó el archivo. Y antes que eso, del
 * menú de compartir de Android — o sea de un teléfono, siempre: el kiosco
 * del mostrador no tiene ese menú ni las apps que lo llenan, así que a
 * esta dirección no llega nunca.
 *
 * ── Por qué ya no se elige el pedido aquí ──
 *
 * Porque era pedirle al teléfono lo que la tablet hace mejor. Esta
 * pantalla salía con la imagen pequeña y treinta pedidos debajo, y había
 * que acertarle a uno con el pulgar mientras se leía el chat de la
 * clienta. Ahora enseña el comprobante en grande, que es lo que sirve
 * para no mandar la captura equivocada, y tiene un botón.
 *
 * Elegir el pedido pasa a ser siempre el mismo acto y en el mismo sitio:
 * el emergente de la tablet, que salta solo con la imagen a un lado y el
 * buscador al otro.
 */
export default async function Compartido({
  searchParams,
}: {
  searchParams: Promise<{
    archivo?: string;
    tipo?: string;
    bytes?: string;
    texto?: string;
    error?: string;
  }>;
}) {
  const { archivo, tipo, bytes, texto, error } = await searchParams;

  if (error || !archivo || !tipo) {
    return (
      <>
        <PageHeader title="No se pudo recibir" />
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="flex items-start gap-2 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>
                {error === "sinarchivo"
                  ? "No llegó ninguna imagen. Comparte la foto del comprobante, no el texto del mensaje."
                  : error === "lectura"
                    ? "No se pudo leer lo que compartiste. Intenta de nuevo."
                    : (error ?? "Faltan datos del archivo compartido.")}
              </span>
            </p>
            <Button asChild variant="outline">
              <Link href="/sistema/pedidos">
                <ArrowLeft className="size-4" /> Ir a los pedidos
              </Link>
            </Button>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Llegó un comprobante"
        description="Míralo bien y pásalo a la tablet del mostrador, que es donde se le pone pedido."
      />

      <EnviarALaTablet
        archivo={archivo}
        tipo={tipo}
        bytes={Number(bytes ?? 0)}
        texto={texto}
      />
    </>
  );
}
