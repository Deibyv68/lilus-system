import { z } from "zod";
import { DEFAULT_SHELF_LIFE_MONTHS } from "./constants";

export const productSchema = z.object({
  sku: z.string().min(1, "SKU requerido").max(40),
  name: z.string().min(1, "Nombre requerido").max(120),
  shortName: z.string().max(40).optional().or(z.literal("")),
  description: z.string().max(2000).optional().or(z.literal("")),
  price: z.coerce.number().min(0, "Precio inválido"),
  // Vacío en el formulario = null = hereda el precio suelto
  packPrice: z
    .union([z.literal(""), z.coerce.number().min(0)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  productionCost: z.coerce.number().min(0).default(0),
  weightGrams: z.coerce.number().min(0).optional(),
  ingredients: z.string().max(2000).optional().or(z.literal("")),
  shelfLifeMonths: z.coerce
    .number()
    .int()
    .min(1)
    .max(120)
    .default(DEFAULT_SHELF_LIFE_MONTHS),
  stock: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
  isPublic: z.coerce.boolean().default(false),
  destacado: z.coerce.boolean().default(false),
});

export type ProductInput = z.infer<typeof productSchema>;

export const packSchema = z.object({
  sku: z.string().min(1, "SKU requerido").max(40),
  name: z.string().min(1, "Nombre requerido").max(120),
  description: z.string().max(2000).optional().or(z.literal("")),
  price: z.coerce.number().min(0),
  productionCost: z.coerce.number().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
  isPublic: z.coerce.boolean().default(false),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(100),
      })
    )
    .min(1, "Un pack debe contener al menos un producto"),
});

export type PackInput = z.infer<typeof packSchema>;

export const customerSchema = z.object({
  name: z.string().min(1).max(120),
  cedula: z.string().max(20).optional().or(z.literal("")),
  phone: z.string().max(20).optional().or(z.literal("")),
  contactPhone: z.string().max(20).optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
});

export const shippingAddressSchema = z.object({
  province: z.string().min(1, "Provincia requerida").max(60),
  city: z.string().min(1, "Ciudad requerida").max(60),
  address: z.string().min(1, "Dirección requerida").max(300),
  reference: z.string().max(300).optional().or(z.literal("")),
  zoneId: z.string().min(1, "Zona de envío requerida"),
  /*
    El punto del mapa. Opcional: un pedido dictado por teléfono puede no
    tenerlo, y exigirlo bloquearía la venta por un dato que mejora el
    reparto pero no lo condiciona.

    Los límites son los de la Tierra y no los de Ecuador: aquí solo se
    comprueba que sea una coordenada. Que caiga donde tiene que caer lo
    decide `punto-de-maps.ts`, que es quien lee lo que llega de fuera.
  */
  lat: z.coerce.number().min(-90).max(90).nullish(),
  lng: z.coerce.number().min(-180).max(180).nullish(),
  /*
    El código postal lo saca el mapa, así que llega como venga: en
    Ecuador son seis cifras, pero no se valida el formato porque no
    decide nada — solo informa a la transportadora. Rechazar un pedido
    por un postal raro sería perder la venta por el dato menos
    importante de todos.
  */
  postal: z.string().trim().max(20).optional().or(z.literal("")),
});

export const orderItemSchema = z.object({
  kind: z.enum(["product", "pack"]),
  refId: z.string().min(1), // productId o packId
  variantId: z.string().optional(),
  quantity: z.coerce.number().int().min(1).max(999),
});

export const orderSchema = z.object({
  customer: customerSchema,
  address: shippingAddressSchema,
  /*
    La ubicación de la bandeja de la que salió el punto, si salió de ahí.

    Es un id, no un dato de la dirección: lo único que hace es decir qué
    fila de la bandeja hay que dar por usada cuando el pedido exista.
  */
  ubicacionPendienteId: z.string().max(200).nullable().optional(),
  carrierId: z.string().min(1, "Selecciona transportadora"),
  shippingCost: z.coerce.number().min(0),
  notes: z.string().max(2000).optional().or(z.literal("")),
  source: z.string().max(40).optional().or(z.literal("")),
  items: z.array(orderItemSchema).min(1, "Agrega al menos un producto"),
});

export type OrderInput = z.infer<typeof orderSchema>;
