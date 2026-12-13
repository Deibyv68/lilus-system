import Link from "next/link";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { resolverEnlaceDeMapsAction } from "../pedidos/nuevo/resolver-maps";
import { EnviarUbicacion } from "./enviar";

export const dynamic = "force-dynamic";

/**
 * La ubicación que llega al abrirla «con» LILUS.
 *
 * ── De dónde viene ──
 *
 * De tocar una ubicación en WhatsApp y elegir abrirla con esta app.
 * Android manda una dirección `geo:` y el manifiesto declara que sabemos
 * recibirla.
 *
 * WhatsApp no deja compartir una ubicación como texto —eso ya se probó—
 * pero sí abrirla. Es la misma idea que el comprobante compartido, por la
 * otra puerta.
 *
 * ── Qué hace con ella ──
 *
 * La pega al pedido que se elija. Solo el punto: la zona y el costo del
 * envío no se tocan, porque ese pedido ya tiene un total que la clienta
 * ya vio. Ver la acción.
 */
export default async function Ubicacion({
  searchParams,
}: {
  searchParams: Promise<{ g?: string }>;
}) {
  const { g } = await searchParams;
  const crudo = typeof g === "string" ? g : "";

  /*
    Se usa la misma acción que el pedido manual al pegar un enlace.

    Hace las dos cosas de una vez: saca el punto —siguiendo el enlace
    corto si hace falta— y le pregunta al mapa cómo se llama ese sitio,
    con calle principal, transversal y código postal. Comprueba el
    dominio antes de salir a la red, y ya está probada.

    Antes aquí solo se leía el punto, y por eso asignar una ubicación
    dejaba la dirección escrita como estaba: nunca se preguntaba el
    nombre de la calle.
  */
  const resuelto = crudo ? await resolverEnlaceDeMapsAction(crudo) : null;
  const punto = resuelto?.ok ? resuelto.punto : null;
  const lugar = resuelto?.ok ? resuelto.lugar : null;

  if (!punto) {
    return (
      <>
        <PageHeader title="No se entendió esa ubicación" />
        <Card>
          <CardContent className="space-y-4 pt-6">
            <p className="flex items-start gap-2 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <span>
                {crudo
                  ? "Lo que llegó no traía un punto que podamos leer, o cae fuera de Ecuador. Puedes marcarlo a mano en el pedido."
                  : "No llegó ninguna ubicación."}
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
    <div className="mx-auto max-w-lg">
      <PageHeader title="Ubicación recibida" description="Envía el punto a la bandeja para elegir el pedido en la tablet." />
      <EnviarUbicacion key={crudo} punto={{
        lat: punto.lat, lng: punto.lng,
        calle: lugar?.calle || null, postal: lugar?.postal || null,
      }} />
    </div>
  );
}
