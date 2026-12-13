import { prisma } from "@/lib/prisma";
import { claveGuia, formatoGuia, prefijoGuia } from "@/lib/formato-guia";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ShippingMatrix } from "./shipping-matrix";
import { ZoneCarrierForms } from "./zone-carrier-forms";
import { CantonesPorZona } from "./cantones-por-zona";

export const dynamic = "force-dynamic";

export default async function ShippingPage() {
  const [zones, carriers, rates, formatos] = await Promise.all([
    prisma.shippingZone.findMany({ orderBy: { name: "asc" } }),
    prisma.carrier.findMany({ orderBy: { name: "asc" } }),
    prisma.shippingRate.findMany(),
    prisma.setting.findMany({ where: { key: { startsWith: prefijoGuia } } }),
  ]);
  const porClave = new Map(formatos.map(f => [f.key, f.value]));

  return (
    <>
      <PageHeader
        title="Envíos"
        description="Zonas, transportadoras y tarifas. Edita las celdas para fijar el precio por combinación."
      />

      <div className="space-y-6">
        <ZoneCarrierForms zones={zones} carriers={carriers.map(c => ({
          id: c.id, name: c.name, formato: formatoGuia(c.name, porClave.get(claveGuia(c.id))),
        }))} />

        {zones.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Qué cantones cubre cada zona</CardTitle>
            </CardHeader>
            <CardContent>
              <CantonesPorZona
                zonas={zones.map((z) => ({
                  id: z.id,
                  name: z.name,
                  cantones: z.cantones,
                }))}
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Tarifas (USD)</CardTitle>
          </CardHeader>
          <CardContent>
            {zones.length === 0 || carriers.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Necesitas al menos una zona y una transportadora para definir
                tarifas.
              </p>
            ) : (
              <ShippingMatrix zones={zones} carriers={carriers} rates={rates} />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
