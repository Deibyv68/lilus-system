"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NumberField } from "@/components/number-field";
import { createPackAction, updatePackAction } from "./actions";
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/format";

type ProductOption = {
  id: string;
  name: string;
  sku: string;
  price: number;
  packPrice: number | null;
};

type PackItem = { productId: string; quantity: number };

type PackFormValues = {
  id?: string;
  sku?: string;
  name?: string;
  description?: string | null;
  price?: number;
  productionCost?: number;
  isActive?: boolean;
  isPublic?: boolean;
  imageUrl?: string | null;
  items?: PackItem[];
};

export function PackForm({
  initial,
  productOptions,
}: {
  initial?: PackFormValues;
  productOptions: ProductOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [active, setActive] = useState(initial?.isActive ?? true);
  const [publico, setPublico] = useState(initial?.isPublic ?? false);
  const [imgPreview, setImgPreview] = useState<string | null>(initial?.imageUrl ?? null);
  const [items, setItems] = useState<PackItem[]>(initial?.items ?? []);

  const isEdit = !!initial?.id;

  // Dos sumas: lo que costarían sueltos vs. lo que suman a precio de pack.
  // El precio de pack de cada producto cae al suelto si no está definido.
  const sumLoose = items.reduce((acc, it) => {
    const p = productOptions.find((p) => p.id === it.productId);
    return acc + (p?.price ?? 0) * it.quantity;
  }, 0);
  const sumPack = items.reduce((acc, it) => {
    const p = productOptions.find((p) => p.id === it.productId);
    return acc + (p?.packPrice ?? p?.price ?? 0) * it.quantity;
  }, 0);
  const savings = Math.max(0, sumLoose - sumPack);

  function addItem() {
    setItems((prev) => [...prev, { productId: "", quantity: 1 }]);
  }
  function updateItem(idx: number, patch: Partial<PackItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }
  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  async function onSubmit(formData: FormData) {
    formData.set("isActive", active ? "on" : "");
    // Dado de baja no puede quedar publicado: el switch se deshabilita,
    // pero el estado guardado podría venir en true de antes.
    formData.set("isPublic", active && publico ? "on" : "");
    formData.set("items", JSON.stringify(items.filter((i) => i.productId)));

    startTransition(async () => {
      const action = isEdit
        ? updatePackAction.bind(null, initial!.id!)
        : createPackAction;
      const res = await action(formData);
      if (res && !res.ok) {
        toast.error(res.error ?? "Error al guardar");
        return;
      }
      toast.success(isEdit ? "Pack actualizado" : "Pack creado");
      if (isEdit) router.refresh();
    });
  }

  return (
    <form action={onSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Información del pack</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Nombre" required>
                <Input
                  name="name"
                  required
                  defaultValue={initial?.name ?? ""}
                  placeholder="Pack relax"
                />
              </Field>
              <Field label="SKU" required>
                <Input
                  name="sku"
                  required
                  defaultValue={initial?.sku ?? ""}
                  placeholder="LIL-PACK-001"
                />
              </Field>
            </div>
            <Field label="Descripción">
              <Textarea
                name="description"
                rows={2}
                defaultValue={initial?.description ?? ""}
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Precio venta (USD)" required>
                <Input
                  name="price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={initial?.price ?? ""}
                />
              </Field>
              <Field label="Costo producción (USD)">
                <Input
                  name="productionCost"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={initial?.productionCost ?? 0}
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Productos incluidos
              <Button type="button" size="sm" variant="outline" onClick={addItem}>
                <Plus className="size-4" /> Agregar
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Agrega los productos que vienen dentro del pack.
              </p>
            )}
            {items.map((item, idx) => (
              <div
                key={idx}
                className="grid grid-cols-[1fr_5.625rem_2.75rem] gap-2 items-end"
              >
                <Field label={`Producto ${idx + 1}`}>
                  <Select
                    value={item.productId}
                    onValueChange={(v) => updateItem(idx, { productId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona…" />
                    </SelectTrigger>
                    <SelectContent>
                      {productOptions.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}{" "}
                          <span className="text-muted-foreground ml-2 text-xs">
                            {p.sku}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Cantidad">
                  <NumberField
                    min={1}
                    fallback={1}
                    value={item.quantity}
                    onChange={(v) => updateItem(idx, { quantity: v })}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeItem(idx)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}

            {items.length > 0 && (
              <div className="border-t pt-3 mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Si se vendieran sueltos
                  </span>
                  <span className="tabular-nums">
                    {formatCurrency(sumLoose)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    Suma a precio de pack
                  </span>
                  <span className="tabular-nums font-semibold">
                    {formatCurrency(sumPack)}
                  </span>
                </div>
                {savings > 0 && (
                  <div className="flex justify-between text-green-700 dark:text-green-400">
                    <span>Ahorro para el cliente</span>
                    <span className="tabular-nums font-semibold">
                      −{formatCurrency(savings)}
                    </span>
                  </div>
                )}
                <p className="text-2xs text-muted-foreground pt-1">
                  El precio de venta del pack lo defines arriba; esto es solo
                  referencia. Cada producto puede tener su propio precio de pack
                  en su ficha.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Estado</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <Label htmlFor="isActive">Activo</Label>
              <Switch
                id="isActive"
                checked={active}
                onCheckedChange={setActive}
              />
            </div>

            {/*
              Dos interruptores y no uno. "Activo" es si esto todavía se
              vende; "Publicado" es si además se muestra en la web. Se
              separan porque algo se sigue vendiendo por WhatsApp mientras
              todavía no tiene fotos buenas para publicarlo.
            */}
            <div className="flex items-start justify-between gap-4 pt-4 border-t">
              <div>
                <Label htmlFor="isPublic">Publicado en la tienda</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Visible para cualquiera que entre a la web.
                </p>
              </div>
              <Switch
                id="isPublic"
                checked={publico}
                onCheckedChange={setPublico}
                disabled={!active}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Imagen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {imgPreview ? (
              <div className="relative aspect-square w-full rounded overflow-hidden bg-muted">
                {/*
                  Mismo caso que en el formulario de productos: la vista
                  previa es una dirección «blob:» que solo existe en el
                  navegador, y next/image la manda a optimizar al servidor,
                  que no puede verla. Ver el comentario largo allá.
                */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imgPreview}
                  alt="Vista previa de la imagen"
                  className="absolute inset-0 size-full object-cover"
                />
              </div>
            ) : (
              <div className="aspect-square w-full rounded bg-muted flex items-center justify-center text-muted-foreground">
                <ImageIcon className="size-10" />
              </div>
            )}
            <Input
              name="image"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setImgPreview(URL.createObjectURL(f));
              }}
            />
          </CardContent>
        </Card>

        <Button type="submit" className="w-full" disabled={isPending}>
          {isPending ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear pack"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
    </div>
  );
}
