"use client";

import { BotonEnlace } from "./boton-enlace";
import { Ubicacion } from "./ubicacion";
import { partirCantones, zonaParaCanton } from "@/lib/tienda";
import { ORIGENES, ORIGEN_OTRO } from "@/lib/origenes";
import { useMemo, useState, useTransition } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "next/navigation";
import { EmailField } from "@/components/email-field";
import { createOrderAction } from "../actions";
import { formatCurrency } from "@/lib/format";
import {
  Plus,
  Minus,
  Trash2,
  Package,
  Boxes,
  ArrowRight,
  ArrowLeft,
  Check,
  ShoppingBag,
  User,
  Truck,
  UserCheck,
  Search,
  Printer,
  Copy,
} from "lucide-react";
import { CustomerSearch, type FoundCustomer } from "./customer-search";
import { PrintStepWizard } from "./print-step-wizard";

type Item = {
  id: string;
  name: string;
  sku: string;
  price: number;
  imageUrl?: string | null;
};
/*
  La zona trae sus cantones y si es la de por defecto.

  Antes aquí solo había `id` y `name`: la consulta los devolvía todos,
  pero el tipo los tiraba, y con ellos la única forma de saber a qué zona
  pertenece un cantón. Por eso un pedido a Manta cargado a mano seguía
  cobrando la tarifa de Quito.
*/
type Zone = {
  id: string;
  name: string;
  cantones: string | null;
  isDefault: boolean;
};
type Carrier = { id: string; name: string };
type Rate = { zoneId: string; carrierId: string; price: number };

type CartLine = {
  kind: "product" | "pack";
  refId: string;
  name: string;
  sku: string;
  price: number;
  quantity: number;
};

const STEPS = [
  { id: 1, label: "Productos", icon: ShoppingBag },
  { id: 2, label: "Cliente", icon: User },
  { id: 3, label: "Envío", icon: Truck },
  { id: 4, label: "Confirmar", icon: Check },
  { id: 5, label: "Imprimir", icon: Printer },
];

export function NewOrderForm({
  products,
  packs,
  zones,
  carriers,
  rates,
  agentEnabled,
}: {
  products: Item[];
  packs: Item[];
  zones: Zone[];
  carriers: Carrier[];
  rates: Rate[];
  agentEnabled: boolean;
}) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isPending, startTransition] = useTransition();

  // Una vez creado, guardamos el orden para el paso 5
  const [createdOrder, setCreatedOrder] = useState<{
    id: string;
    orderNumber: string;
    productionUnits: { id: string; productName: string; batchCode: string }[];
    packCount: number;
  } | null>(null);

  // ──── State ────
  const [cart, setCart] = useState<CartLine[]>([]);
  const [search, setSearch] = useState("");
  const [linkedCustomerId, setLinkedCustomerId] = useState<string | null>(null);
  const [customer, setCustomer] = useState({
    name: "",
    cedula: "",
    phone: "",
    contactPhone: "",
    email: "",
  });
  const [address, setAddress] = useState({
    province: "Pichincha",
    city: "Quito",
    address: "",
    reference: "",
    postal: "",
    lat: null as number | null,
    lng: null as number | null,
    zoneId: zones.find((z) => z.name === "Quito")?.id ?? zones[0]?.id ?? "",
  });
  /*
    La ubicación de la bandeja que se está usando, si se eligió una.

    Fuera de `address` a propósito: no es un dato de la dirección, es de
    dónde salió. `address` viaja tal cual a la base y un campo de más ahí
    acabaría guardándose o estorbando en el esquema.
  */
  const [ubicacionPendienteId, setUbicacionPendienteId] = useState<string | null>(null);
  const [carrierId, setCarrierId] = useState(carriers[0]?.id ?? "");
  const [shippingOverride, setShippingOverride] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState("");
  /*
    Qué opción está marcada, aparte de lo que se vaya a guardar.

    Son dos cosas distintas: con «Otro» marcado, lo que se guarda es lo
    que haya escrito abajo, que al principio está vacío. Un solo estado
    no podría distinguir «eligió Otro y aún no escribe» de «no eligió
    nada», y el campo de texto desaparecería en cuanto se borrara.
  */
  const [origenElegido, setOrigenElegido] = useState("");

  // ──── Derivados ────
  const filteredProducts = products.filter((p) =>
    `${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase())
  );
  const filteredPacks = packs.filter((p) =>
    `${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase())
  );

  const subtotal = useMemo(
    () => cart.reduce((s, c) => s + c.price * c.quantity, 0),
    [cart]
  );
  const itemCount = useMemo(
    () => cart.reduce((s, c) => s + c.quantity, 0),
    [cart]
  );
  const matchingRate = rates.find(
    (r) => r.zoneId === address.zoneId && r.carrierId === carrierId
  );
  const autoShipping = matchingRate?.price ?? 0;
  const shipping =
    shippingOverride !== "" ? parseFloat(shippingOverride) || 0 : autoShipping;
  const total = subtotal + shipping;

  // ──── Acciones carrito ────
  function addToCart(kind: "product" | "pack", it: Item) {
    setCart((prev) => {
      const existing = prev.find((c) => c.kind === kind && c.refId === it.id);
      if (existing) {
        return prev.map((c) =>
          c.kind === kind && c.refId === it.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [
        ...prev,
        {
          kind,
          refId: it.id,
          name: it.name,
          sku: it.sku,
          price: it.price,
          quantity: 1,
        },
      ];
    });
  }
  function changeQty(idx: number, delta: number) {
    setCart((prev) =>
      prev
        .map((c, i) =>
          i === idx ? { ...c, quantity: Math.max(0, c.quantity + delta) } : c
        )
        .filter((c) => c.quantity > 0)
    );
  }
  function removeLine(idx: number) {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  }

  // ──── Acciones cliente ────
  function handleCustomerSelect(c: FoundCustomer) {
    setLinkedCustomerId(c.id);
    setCustomer({
      name: c.name,
      cedula: c.cedula ?? "",
      phone: c.phone ?? "",
      contactPhone: c.contactPhone ?? "",
      email: c.email ?? "",
    });
    if (c.lastAddress) {
      setAddress({
        province: c.lastAddress.province,
        city: c.lastAddress.city,
        address: c.lastAddress.address,
        reference: c.lastAddress.reference ?? "",
        postal: c.lastAddress.postal ?? "",
        // El punto de su última entrega: casi siempre es el mismo sitio.
        lat: c.lastAddress.lat ?? null,
        lng: c.lastAddress.lng ?? null,
        zoneId: c.lastAddress.zoneId ?? zones[0]?.id ?? "",
      });
    }
    toast.success(`Datos cargados de ${c.name}`);
  }
  function clearLinkedCustomer() {
    setLinkedCustomerId(null);
    setCustomer({ name: "", cedula: "", phone: "", contactPhone: "", email: "" });
  }

  // ──── Validación por paso ────
  function canAdvanceFrom(s: number): { ok: boolean; reason?: string } {
    if (s === 1)
      return cart.length === 0
        ? { ok: false, reason: "Agrega al menos un producto" }
        : { ok: true };
    if (s === 2)
      return !customer.name.trim()
        ? { ok: false, reason: "El nombre del cliente es obligatorio" }
        : { ok: true };
    if (s === 3) {
      if (!address.address.trim()) return { ok: false, reason: "Falta la dirección" };
      if (!address.city.trim()) return { ok: false, reason: "Falta la ciudad" };
      if (!address.province.trim()) return { ok: false, reason: "Falta la provincia" };
      if (!address.zoneId) return { ok: false, reason: "Selecciona zona" };
      if (!carrierId) return { ok: false, reason: "Selecciona transportadora" };
      return { ok: true };
    }
    return { ok: true };
  }

  function goNext() {
    const v = canAdvanceFrom(step);
    if (!v.ok) {
      toast.error(v.reason ?? "Revisa los datos");
      return;
    }
    setStep((s) => Math.min(4, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function goPrev() {
    setStep((s) => Math.max(1, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ──── Submit ────
  function submit() {
    // Re-validar todo
    for (let s = 1; s <= 3; s++) {
      const v = canAdvanceFrom(s);
      if (!v.ok) {
        setStep(s);
        toast.error(v.reason ?? "Revisa los datos");
        return;
      }
    }
    startTransition(async () => {
      const res = await createOrderAction({
        customer,
        address,
        ubicacionPendienteId,
        carrierId,
        shippingCost: shipping,
        notes,
        source,
        items: cart.map((c) => ({
          kind: c.kind,
          refId: c.refId,
          quantity: c.quantity,
        })),
      });
      if (!res.ok) {
        toast.error(res.error ?? "Error al crear pedido");
        return;
      }
      // Cargamos los datos del pedido creado para alimentar el paso 5
      try {
        const detailRes = await fetch(`/api/orders/${res.orderId}/summary`);
        if (!detailRes.ok) throw new Error("No se pudo cargar el resumen");
        const data = (await detailRes.json()) as {
          orderNumber: string;
          productionUnits: { id: string; productName: string; batchCode: string }[];
          packCount: number;
        };
        setCreatedOrder({
          id: res.orderId,
          orderNumber: data.orderNumber,
          productionUnits: data.productionUnits,
          packCount: data.packCount,
        });
        setStep(5);
        window.scrollTo({ top: 0, behavior: "smooth" });
        toast.success("Pedido creado");
      } catch (e) {
        // Si falla el resumen, vamos directo al detalle
        toast.success("Pedido creado");
        router.push(`/sistema/pedidos/${res.orderId}`);
      }
    });
  }

  return (
    <div className="pb-32">
      {/* Indicador de progreso */}
      <StepIndicator current={step} />

      {/* Contenido del paso */}
      <div className="mt-6">
        {/*
          El enlace, en los dos momentos de la conversación.

          En el paso de productos, con lo que se haya elegido hasta ahí —o
          vacío— para que la clienta termine de elegir. En el de envío,
          con todo cerrado, para que solo llene sus datos. El mecanismo es
          el mismo; cambia el momento en que se manda.
        */}
        {step === 1 && (
          <StepProducts
            products={filteredProducts}
            packs={filteredPacks}
            allProducts={products}
            allPacks={packs}
            search={search}
            onSearch={setSearch}
            cart={cart}
            onAdd={addToCart}
            onChangeQty={changeQty}
            onRemove={removeLine}
            subtotal={subtotal}
          />
        )}

        {step === 1 && (
          <div className="mt-6 border-t pt-6">
            <BotonEnlace
              momento="productos"
              items={cart.map((l) => ({
                tipo: l.kind === "pack" ? ("pack" as const) : ("producto" as const),
                refId: l.refId,
                cantidad: l.quantity,
              }))}
            />
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Le llega lo que hayas elegido y puede cambiarlo.
            </p>
          </div>
        )}

        {step === 2 && (
          <StepCustomer
            customer={customer}
            setCustomer={setCustomer}
            linkedCustomerId={linkedCustomerId}
            onSelectCustomer={handleCustomerSelect}
            onClearCustomer={clearLinkedCustomer}
          />
        )}

        {/*
          También aquí, que es donde más se nota lo que ahorra.

          Este paso es el de teclear nombre, cédula, teléfono y correo de
          otra persona a partir de lo que dictó por WhatsApp. Es el sitio
          donde más se equivoca uno y el que el enlace se salta entero.
        */}
        {step === 2 && cart.length > 0 && (
          <div className="mt-6 border-t pt-6">
            <BotonEnlace
              momento="datos"
              items={cart.map((l) => ({
                tipo: l.kind === "pack" ? ("pack" as const) : ("producto" as const),
                refId: l.refId,
                cantidad: l.quantity,
              }))}
            />
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Así no tienes que teclear sus datos: los escribe ella.
            </p>
          </div>
        )}

        {step === 3 && (
          <StepShipping
            address={address}
            setAddress={setAddress}
            ubicacionPendienteId={ubicacionPendienteId}
            setUbicacionPendienteId={setUbicacionPendienteId}
            zones={zones}
            carriers={carriers}
            carrierId={carrierId}
            setCarrierId={setCarrierId}
            autoShipping={autoShipping}
            shippingOverride={shippingOverride}
            setShippingOverride={setShippingOverride}
            notes={notes}
            setNotes={setNotes}
            source={source}
            setSource={setSource}
            origenElegido={origenElegido}
            setOrigenElegido={setOrigenElegido}
          />
        )}

        {step === 3 && cart.length > 0 && (
          <div className="mt-6 border-t pt-6">
            <BotonEnlace
              momento="datos"
              items={cart.map((l) => ({
                tipo: l.kind === "pack" ? ("pack" as const) : ("producto" as const),
                refId: l.refId,
                cantidad: l.quantity,
              }))}
            />
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Ella escribe su dirección y marca su punto en el mapa. El pedido
              llega solo.
            </p>
          </div>
        )}

        {step === 4 && (
          <StepReview
            cart={cart}
            customer={customer}
            address={address}
            zoneName={zones.find((z) => z.id === address.zoneId)?.name ?? ""}
            carrierName={carriers.find((c) => c.id === carrierId)?.name ?? ""}
            subtotal={subtotal}
            shipping={shipping}
            total={total}
            notes={notes}
            source={source}
            onJump={setStep}
          />
        )}

        {step === 5 && createdOrder && (
          <PrintStepWizard
            orderId={createdOrder.id}
            orderNumber={createdOrder.orderNumber}
            productionUnits={createdOrder.productionUnits}
            packCount={createdOrder.packCount}
            agentEnabled={agentEnabled}
            onFinish={() => router.push(`/sistema/pedidos/${createdOrder.id}`)}
          />
        )}
      </div>

      {/* Barra inferior fija — solo se muestra durante los pasos 1-4.
          El paso 5 (centro de impresión) tiene su propia navegación interna. */}
      {step < 5 && (
        <BottomNav
          step={step}
          total={total}
          itemCount={itemCount}
          isPending={isPending}
          onPrev={goPrev}
          onNext={goNext}
          onSubmit={submit}
        />
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Indicador de progreso
// ════════════════════════════════════════════════════════
function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-between gap-1 sm:gap-2">
      {STEPS.map((s, idx) => {
        const Icon = s.icon;
        const isActive = s.id === current;
        const isDone = s.id < current;
        return (
          <div key={s.id} className="flex items-center flex-1">
            <div className="flex flex-col items-center flex-1 min-w-0">
              <div
                className={`flex items-center justify-center size-9 sm:size-10 rounded-full border-2 transition-all
                  ${isActive ? "border-primary bg-primary text-primary-foreground scale-110 shadow-md" : ""}
                  ${isDone ? "border-primary bg-primary text-primary-foreground" : ""}
                  ${!isActive && !isDone ? "border-muted bg-background text-muted-foreground" : ""}
                `}
              >
                {isDone ? <Check className="size-4" /> : <Icon className="size-4" />}
              </div>
              <span
                className={`text-3xs sm:text-xs mt-1.5 font-medium truncate
                  ${isActive ? "text-foreground" : "text-muted-foreground"}
                `}
              >
                {s.label}
              </span>
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`h-0.5 flex-1 mb-5 transition-colors
                  ${s.id < current ? "bg-primary" : "bg-muted"}
                `}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Paso 1: Productos
// ════════════════════════════════════════════════════════
function StepProducts({
  products,
  packs,
  allProducts,
  allPacks,
  search,
  onSearch,
  cart,
  onAdd,
  onChangeQty,
  onRemove,
  subtotal,
}: {
  products: Item[];
  packs: Item[];
  allProducts: Item[];
  allPacks: Item[];
  search: string;
  onSearch: (v: string) => void;
  cart: CartLine[];
  onAdd: (kind: "product" | "pack", it: Item) => void;
  onChangeQty: (idx: number, delta: number) => void;
  onRemove: (idx: number) => void;
  subtotal: number;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">¿Qué lleva el pedido?</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Toca un producto o pack para agregarlo. Una vez dentro, ajusta las
          unidades con los botones de la tarjeta.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Buscar por nombre o SKU…"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="pl-9 h-12 text-base"
        />
      </div>

      <Tabs defaultValue={allPacks.length > 0 ? "packs" : "products"}>
        <TabsList className="w-full grid grid-cols-2 h-11">
          <TabsTrigger value="packs" className="text-sm">
            <Boxes className="size-4 mr-1.5" /> Packs ({packs.length})
          </TabsTrigger>
          <TabsTrigger value="products" className="text-sm">
            <Package className="size-4 mr-1.5" /> Productos ({products.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="packs" className="mt-4">
          <CatalogGrid
            items={packs}
            cart={cart}
            kind="pack"
            onAdd={(it) => onAdd("pack", it)}
            onChangeQty={onChangeQty}
          />
        </TabsContent>
        <TabsContent value="products" className="mt-4">
          <CatalogGrid
            items={products}
            cart={cart}
            kind="product"
            onAdd={(it) => onAdd("product", it)}
            onChangeQty={onChangeQty}
          />
        </TabsContent>
      </Tabs>

      {cart.length > 0 && (
        <Card className="border-primary/40">
          <CardContent className="pt-6 space-y-2">
            <h3 className="font-semibold flex items-center justify-between">
              <span>Carrito</span>
              <span className="text-sm font-normal text-muted-foreground">
                {cart.reduce((s, c) => s + c.quantity, 0)} unidades
              </span>
            </h3>
            <ul className="divide-y -mx-2">
              {cart.map((line, idx) => (
                <li key={idx} className="px-2 py-3 text-sm">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">{line.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatCurrency(line.price)} c/u
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0">
                      {formatCurrency(line.price * line.quantity)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-9"
                        onClick={() => onChangeQty(idx, -1)}
                      >
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-8 text-center font-semibold tabular-nums">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-9"
                        onClick={() => onChangeQty(idx, 1)}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-9 text-destructive"
                      onClick={() => onRemove(idx)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="border-t pt-3 flex justify-between font-bold">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/**
 * La rejilla del catálogo, con el contador en la esquina de la foto.
 *
 * ── Por qué el contador va encima de la foto ──
 *
 * Ahí ya estaba el número. Ponerle el «+ / −» debajo, en una fila
 * aparte, obligaba a mirar dos sitios de la misma tarjeta para una sola
 * cosa: cuántos van. Ahora el número y los botones son una pieza, en el
 * sitio donde ya se buscaba el número.
 *
 * ── Por qué la tarjeta ya no es un botón ──
 *
 * Un botón dentro de otro botón no es HTML válido: el navegador reordena
 * el marcado y los clics dejan de llegar donde uno cree. Así que la
 * tarjeta es un contenedor, y «agregar» es un botón estirado por encima
 * de toda ella —se sigue tocando donde sea— con el contador flotando por
 * delante.
 */
function CatalogGrid({
  items,
  cart,
  kind,
  onAdd,
  onChangeQty,
}: {
  items: Item[];
  cart: CartLine[];
  kind: "product" | "pack";
  onAdd: (it: Item) => void;
  /* El carrito se ajusta por posición en la lista, no por artículo. */
  onChangeQty: (idx: number, delta: number) => void;
}) {
  if (items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-12 text-center">
        Sin resultados.
      </p>
    );
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {items.map((it) => {
        const idx = cart.findIndex((c) => c.kind === kind && c.refId === it.id);
        const enCarrito = idx === -1 ? null : cart[idx];
        return (
          <div
            key={it.id}
            className={`relative flex flex-col rounded-xl border-2 p-2 transition-colors
              ${enCarrito ? "border-primary bg-primary/5" : "border-border"}
            `}
          >
            {/*
              El botón estirado. Va por encima de la foto y del texto —que
              no necesitan ser tocables— y por debajo del contador.
            */}
            <button
              type="button"
              onClick={() => onAdd(it)}
              aria-label={`Agregar ${it.name}`}
              className="absolute inset-0 z-10 rounded-xl transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            />

            <div className="relative aspect-square w-full rounded-lg bg-muted mb-2 overflow-hidden">
              {it.imageUrl && (
                <Image
                  src={it.imageUrl}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="160px"
                />
              )}
            </div>
            <p className="text-xs font-semibold line-clamp-2 leading-tight">
              {it.name}
            </p>
            <p className="text-sm font-bold mt-1 tabular-nums">
              {formatCurrency(it.price)}
            </p>

            {enCarrito && (
              <div className="absolute right-3 top-3 z-20 flex items-center rounded-full bg-primary text-primary-foreground shadow-lg">
                <button
                  type="button"
                  className="grid size-8 shrink-0 place-items-center rounded-full transition-opacity hover:opacity-70 active:opacity-50"
                  aria-label={
                    enCarrito.quantity === 1
                      ? `Quitar ${it.name} del pedido`
                      : `Quitar una unidad de ${it.name}`
                  }
                  onClick={() => onChangeQty(idx, -1)}
                >
                  {/* Con una sola unidad, el «−» la saca del pedido. Que
                      lo diga el icono evita el susto de ver desaparecer
                      la línea sin haber tocado la papelera. */}
                  {enCarrito.quantity === 1 ? (
                    <Trash2 className="size-3.5" />
                  ) : (
                    <Minus className="size-3.5" />
                  )}
                </button>
                <span className="min-w-5 text-center text-xs font-bold tabular-nums">
                  {enCarrito.quantity}
                </span>
                <button
                  type="button"
                  className="grid size-8 shrink-0 place-items-center rounded-full transition-opacity hover:opacity-70 active:opacity-50"
                  aria-label={`Sumar una unidad de ${it.name}`}
                  onClick={() => onChangeQty(idx, 1)}
                >
                  <Plus className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Paso 2: Cliente
// ════════════════════════════════════════════════════════
function StepCustomer({
  customer,
  setCustomer,
  linkedCustomerId,
  onSelectCustomer,
  onClearCustomer,
}: {
  customer: {
    name: string;
    cedula: string;
    phone: string;
    contactPhone: string;
    email: string;
  };
  setCustomer: (c: {
    name: string;
    cedula: string;
    phone: string;
    contactPhone: string;
    email: string;
  }) => void;
  linkedCustomerId: string | null;
  onSelectCustomer: (c: FoundCustomer) => void;
  onClearCustomer: () => void;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">¿Quién compra?</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Busca un cliente que ya pidió antes, o ingresa uno nuevo.
        </p>
      </div>

      <CustomerSearch onSelect={onSelectCustomer} />

      {linkedCustomerId && (
        <div className="rounded-lg border border-green-600/40 bg-green-50 dark:bg-green-950/30 p-3 text-sm flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <UserCheck className="size-4 text-green-600 shrink-0" />
            <span className="text-foreground">Cliente existente vinculado</span>
          </span>
          <button
            type="button"
            onClick={onClearCustomer}
            className="text-xs text-muted-foreground hover:text-foreground underline"
          >
            Cambiar
          </button>
        </div>
      )}

      <div className="space-y-4">
        <BigField label="Nombre completo" required>
          <Input
            value={customer.name}
            onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
            placeholder="Ej: María García"
            className="h-12 text-base"
          />
        </BigField>
        <BigField
          label="Teléfono para envío"
          hint="Va impreso en la etiqueta de envío para que la transportadora pueda contactar al destinatario."
        >
          <Input
            type="tel"
            inputMode="numeric"
            value={customer.phone}
            onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
            placeholder="0999999999"
            className="h-12 text-base"
          />
        </BigField>
        <BigField
          label="WhatsApp para mensajes"
          hint="Es el número al que se le enviarán las actualizaciones del pedido. Si lo dejas vacío se usa el de envío."
        >
          <Input
            type="tel"
            inputMode="numeric"
            value={customer.contactPhone}
            onChange={(e) =>
              setCustomer({ ...customer, contactPhone: e.target.value })
            }
            placeholder="0999999999"
            className="h-12 text-base"
          />
          {/* Atajo: en la mayoría de casos es el mismo número que el de envío */}
          {customer.phone.trim() &&
            customer.contactPhone.trim() !== customer.phone.trim() && (
              <button
                type="button"
                onClick={() =>
                  setCustomer({ ...customer, contactPhone: customer.phone })
                }
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
              >
                <Copy className="size-3.5" />
                Usar el mismo de envío ({customer.phone})
              </button>
            )}
          {customer.phone.trim() &&
            customer.contactPhone.trim() === customer.phone.trim() && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <Check className="size-3.5 text-green-600" />
                Mismo número que el de envío
              </p>
            )}
        </BigField>
        <BigField label="Cédula / RUC">
          <Input
            inputMode="numeric"
            value={customer.cedula}
            onChange={(e) => setCustomer({ ...customer, cedula: e.target.value })}
            placeholder="1700000000"
            className="h-12 text-base"
          />
        </BigField>
        <BigField label="Email">
          <EmailField
            value={customer.email}
            onChange={(v) => setCustomer({ ...customer, email: v })}
            className="h-12 text-base"
          />
        </BigField>
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Paso 3: Envío
// ════════════════════════════════════════════════════════
function StepShipping({
  address,
  setAddress,
  ubicacionPendienteId,
  setUbicacionPendienteId,
  zones,
  carriers,
  carrierId,
  setCarrierId,
  autoShipping,
  shippingOverride,
  setShippingOverride,
  notes,
  setNotes,
  source,
  setSource,
  origenElegido,
  setOrigenElegido,
}: {
  address: {
    province: string;
    city: string;
    address: string;
    reference: string;
    postal: string;
    lat: number | null;
    lng: number | null;
    zoneId: string;
  };
  setAddress: (a: typeof address) => void;
  ubicacionPendienteId: string | null;
  setUbicacionPendienteId: (v: string | null) => void;
  zones: Zone[];
  carriers: Carrier[];
  carrierId: string;
  setCarrierId: (v: string) => void;
  autoShipping: number;
  shippingOverride: string;
  setShippingOverride: (v: string) => void;
  notes: string;
  setNotes: (v: string) => void;
  source: string;
  setSource: (v: string) => void;
  origenElegido: string;
  setOrigenElegido: (v: string) => void;
}) {
  /*
    La zona se deduce del cantón, como en la tienda.

    Quien pone «Manta» está eligiendo «Fuera de Quito», y dejar que el
    desplegable siga diciendo «Quito» no es dar libertad: es cobrar de
    menos sin que nadie se entere. La misma función que usa el checkout,
    para que el pedido cargado a mano y el que entra por la web no den
    dos precios distintos para la misma dirección.

    El desplegable se queda: si alguien lo cambia a propósito, su
    elección aguanta hasta que vuelva a tocarse el cantón.
  */
  const zonasConCantones = useMemo(
    () =>
      zones.map((z) => ({
        id: z.id,
        nombre: z.name,
        porDefecto: z.isDefault,
        cantones: partirCantones(z.cantones),
      })),
    [zones]
  );

  function conZonaDelCanton(a: typeof address): typeof address {
    if (!a.city.trim()) return a;
    const zona = zonaParaCanton(zonasConCantones, a.city);
    return zona && zona.id !== a.zoneId ? { ...a, zoneId: zona.id } : a;
  }

  const zonaActual = zones.find((z) => z.id === address.zoneId);
  const zonaDeducida = address.city.trim()
    ? zonaParaCanton(zonasConCantones, address.city)
    : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold">¿A dónde se envía?</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Datos de la dirección de entrega y la transportadora.
        </p>
      </div>

      <BigField label="Dirección completa" required>
        <Textarea
          value={address.address}
          onChange={(e) => setAddress({ ...address, address: e.target.value })}
          placeholder="Calle, número, sector, ciudadela…"
          rows={2}
          className="text-base"
        />
      </BigField>

      {/*
        El punto va justo debajo de las calles, no al final del paso.

        Es la misma pregunta —«¿dónde queda?»— contestada de dos maneras, y
        separarlas haría que la segunda pareciera un trámite aparte que se
        puede saltar. Aquí se ve que una completa a la otra.
      */}
      <Ubicacion
        punto={
          address.lat != null && address.lng != null
            ? { lat: address.lat, lng: address.lng }
            : null
        }
        /*
          Los nombres de los campos no coinciden —aquí son `address`,
          `province` y `city`; en la tienda son `calle`, `provincia` y
          `ciudad`— así que se traducen aquí, en el borde. La lógica de
          qué se pisa vive en un solo sitio y no sabe de estos nombres.
        */
        direccion={{
          calle: address.address,
          provincia: address.province,
          ciudad: address.city,
          postal: address.postal,
          lat: address.lat,
          lng: address.lng,
        }}
        onCambiar={(d) =>
          setAddress(
            conZonaDelCanton({
              ...address,
              address: d.calle,
              province: d.provincia,
              city: d.ciudad,
              postal: d.postal,
              lat: d.lat,
              lng: d.lng,
            })
          )
        }
        pendienteElegida={ubicacionPendienteId}
        onElegirPendiente={setUbicacionPendienteId}
      />

      <div className="grid grid-cols-2 gap-3">
          <BigField label="Ciudad" required>
          <Input
            value={address.city}
            onChange={(e) =>
              setAddress(
                conZonaDelCanton({ ...address, city: e.target.value })
              )
            }
            className="h-12 text-base"
          />
        </BigField>
        <BigField label="Provincia" required>
          <Input
            value={address.province}
            onChange={(e) => setAddress({ ...address, province: e.target.value })}
            className="h-12 text-base"
          />
        </BigField>
      </div>

      <BigField label="Referencia (opcional)">
        <Input
          value={address.reference}
          onChange={(e) => setAddress({ ...address, reference: e.target.value })}
          placeholder="Casa esquinera, frente a…"
          className="h-12 text-base"
        />
      </BigField>

      {/*
        El postal lo rellena el mapa, pero se puede corregir.

        Sale aquí y no en el checkout porque quien imprime la etiqueta es
        ella: si el mapa se equivoca de sector, es la única que va a
        notarlo. A quien compra no se le pide — en Ecuador casi nadie se
        lo sabe, y un campo más en un checkout es una venta menos.
      */}
      <BigField label="Código postal (lo saca el mapa)">
        <Input
          value={address.postal}
          onChange={(e) => setAddress({ ...address, postal: e.target.value })}
          placeholder="170515"
          inputMode="numeric"
          className="h-12 text-base"
        />
      </BigField>

      <BigField label="Zona" required>
        <Select
          value={address.zoneId}
          onValueChange={(v) => setAddress({ ...address, zoneId: v })}
        >
          <SelectTrigger className="h-12 text-base">
            <SelectValue placeholder="Selecciona zona" />
          </SelectTrigger>
          <SelectContent>
            {zones.map((z) => (
              <SelectItem key={z.id} value={z.id}>
                {z.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/*
          Solo se avisa cuando no coinciden.

          Decir «sale del cantón» cada vez sería ruido en el caso normal;
          lo que hay que cantar es el caso raro, que es el que cuesta
          dinero: alguien cambió la zona a mano y ahora el envío a Manta
          cobra tarifa de Quito. Con el nombre de las dos, para que se
          vea de qué se trata sin abrir el desplegable.
        */}
        {zonaDeducida && zonaActual && zonaDeducida.id !== zonaActual.id && (
          <p className="mt-1 text-xs text-amber-600">
            Por el cantón «{address.city.trim()}» correspondería{" "}
            <strong>{zonaDeducida.nombre}</strong>, y está puesta{" "}
            <strong>{zonaActual.name}</strong>.
          </p>
        )}
      </BigField>

      <BigField label="Transportadora" required>
        <Select value={carrierId} onValueChange={setCarrierId}>
          <SelectTrigger className="h-12 text-base">
            <SelectValue placeholder="Selecciona" />
          </SelectTrigger>
          <SelectContent>
            {carriers.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </BigField>

      <BigField
        label="Costo de envío"
        hint={`Tarifa automática: ${formatCurrency(autoShipping)}. Solo cámbialo si quieres aplicar uno diferente.`}
      >
        <Input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder={autoShipping.toFixed(2)}
          value={shippingOverride}
          onChange={(e) => setShippingOverride(e.target.value)}
          className="h-12 text-base tabular-nums"
        />
      </BigField>

      <details className="rounded-lg border p-3">
        <summary className="text-sm font-medium cursor-pointer">
          Más opciones (origen, notas)
        </summary>
        <div className="mt-3 space-y-3">
          <BigField label="Origen del pedido">
            {/*
              Una lista, y el texto libre solo detrás de «Otro».

              Escribiéndolo se escribe mal: en la base ya hay un pedido
              con origen «whastaapp», que a la hora de contar por canal es
              uno distinto de «WhatsApp». Pero cerrar la lista del todo
              sería peor —el canal nuevo llega antes que el despliegue que
              lo añade— así que «Otro» deja escribirlo.
            */}
            <Select
              value={origenElegido}
              onValueChange={(v) => {
                setOrigenElegido(v);
                /* El texto de «Otro» no se arrastra al volver a la
                   lista: si no, elegir WhatsApp después de haber escrito
                   algo guardaría lo escrito. */
                setSource(v === ORIGEN_OTRO ? "" : v);
              }}
            >
              <SelectTrigger className="h-12 text-base">
                <SelectValue placeholder="¿Por dónde llegó?" />
              </SelectTrigger>
              <SelectContent>
                {ORIGENES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
                <SelectItem value={ORIGEN_OTRO}>Otro…</SelectItem>
              </SelectContent>
            </Select>
            {origenElegido === ORIGEN_OTRO && (
              <Input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="¿Por dónde llegó?"
                maxLength={40}
                className="mt-2 h-12 text-base"
              />
            )}
          </BigField>
          <BigField label="Notas">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Cualquier indicación adicional para el envío…"
              className="text-base"
            />
          </BigField>
        </div>
      </details>
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Paso 4: Resumen
// ════════════════════════════════════════════════════════
function StepReview({
  cart,
  customer,
  address,
  zoneName,
  carrierName,
  subtotal,
  shipping,
  total,
  notes,
  source,
  onJump,
}: {
  cart: CartLine[];
  customer: { name: string; cedula: string; phone: string; email: string };
  address: { province: string; city: string; address: string; reference: string };
  zoneName: string;
  carrierName: string;
  subtotal: number;
  shipping: number;
  total: number;
  notes: string;
  source: string;
  onJump: (s: number) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Revisar y confirmar</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Verifica que todo esté correcto antes de crear el pedido.
        </p>
      </div>

      <SummaryCard title="Productos" onEdit={() => onJump(1)}>
        <ul className="space-y-1.5 text-sm">
          {cart.map((c, i) => (
            <li key={i} className="flex justify-between">
              <span>
                <span className="font-semibold tabular-nums">{c.quantity}×</span>{" "}
                {c.name}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {formatCurrency(c.price * c.quantity)}
              </span>
            </li>
          ))}
        </ul>
      </SummaryCard>

      <SummaryCard title="Cliente" onEdit={() => onJump(2)}>
        <p className="font-semibold">{customer.name}</p>
        <div className="text-sm text-muted-foreground space-y-0.5">
          {customer.phone && <p>📱 {customer.phone}</p>}
          {customer.cedula && <p>CI/RUC: {customer.cedula}</p>}
          {customer.email && <p>✉ {customer.email}</p>}
        </div>
      </SummaryCard>

      <SummaryCard title="Envío" onEdit={() => onJump(3)}>
        <p className="text-sm">{address.address}</p>
        <p className="text-sm text-muted-foreground">
          {address.city}, {address.province}
        </p>
        {address.reference && (
          <p className="text-xs text-muted-foreground italic mt-1">
            Ref: {address.reference}
          </p>
        )}
        <div className="flex items-center gap-2 mt-2 flex-wrap">
          <Badge variant="outline">{zoneName}</Badge>
          <Badge variant="outline">{carrierName}</Badge>
        </div>
      </SummaryCard>

      {(source || notes) && (
        <SummaryCard title="Otros" onEdit={() => onJump(3)}>
          {source && (
            <p className="text-sm">
              <span className="text-muted-foreground">Origen:</span> {source}
            </p>
          )}
          {notes && (
            <p className="text-sm">
              <span className="text-muted-foreground">Notas:</span> {notes}
            </p>
          )}
        </SummaryCard>
      )}

      {/* Totales destacados */}
      <Card className="border-primary/40 bg-primary/5">
        <CardContent className="pt-6 space-y-2">
          <Row label="Subtotal" value={formatCurrency(subtotal)} />
          <Row label="Envío" value={formatCurrency(shipping)} />
          <div className="border-t pt-2 mt-2 flex justify-between text-xl font-bold">
            <span>Total a cobrar</span>
            <span className="tabular-nums">{formatCurrency(total)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="pt-5 pb-5 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {title}
          </h3>
          <button
            type="button"
            onClick={onEdit}
            className="text-xs text-primary hover:underline font-medium"
          >
            Editar
          </button>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Barra inferior fija
// ════════════════════════════════════════════════════════
function BottomNav({
  step,
  total,
  itemCount,
  isPending,
  onPrev,
  onNext,
  onSubmit,
}: {
  step: number;
  total: number;
  itemCount: number;
  isPending: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
}) {
  const isLast = step === 4;
  return (
    <div className="fixed bottom-0 left-0 right-0 lg:left-60 bg-background border-t z-30 shadow-[0_-4px_12px_-2px_rgba(0,0,0,0.05)]">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3">
        {step > 1 ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onPrev}
            disabled={isPending}
            className="h-12"
          >
            <ArrowLeft className="size-4" />
          </Button>
        ) : (
          <div className="w-12" />
        )}

        <div className="flex-1 text-center min-w-0">
          <p className="text-3xs uppercase tracking-wide text-muted-foreground">
            {step}/4 · {itemCount} {itemCount === 1 ? "ítem" : "ítems"}
          </p>
          <p className="text-lg font-bold tabular-nums">{formatCurrency(total)}</p>
        </div>

        {isLast ? (
          <Button
            type="button"
            size="lg"
            onClick={onSubmit}
            disabled={isPending}
            className="h-12 flex-1 max-w-[11.25rem]"
          >
            {isPending ? (
              "Creando…"
            ) : (
              <>
                <Check className="size-4" />
                Crear pedido
              </>
            )}
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            onClick={onNext}
            disabled={isPending}
            className="h-12 flex-1 max-w-[11.25rem]"
          >
            Siguiente
            <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════
// Field con label grande para móvil
// ════════════════════════════════════════════════════════
function BigField({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
