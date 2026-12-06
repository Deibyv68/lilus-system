"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  Home,
  ShoppingCart,
  Package,
  MoreHorizontal,
  PlusCircle,
} from "lucide-react";
import { InsigniaDeBandeja } from "@/components/aviso-de-bandeja";

const navItems = [
  {
    href: "/sistema",
    label: "Inicio",
    icon: Home,
    match: (p: string) => p === "/sistema",
  },
  {
    href: "/sistema/pedidos",
    label: "Pedidos",
    icon: ShoppingCart,
    match: (p: string) => p.startsWith("/sistema/pedidos") && !p.startsWith("/sistema/pedidos/nuevo"),
  },
  // El centro lleva el FAB
  {
    href: "/sistema/productos",
    label: "Catálogo",
    icon: Package,
    match: (p: string) => p.startsWith("/sistema/productos") || p.startsWith("/sistema/packs"),
  },
  {
    href: "/sistema/mas",
    label: "Más",
    icon: MoreHorizontal,
    /*
      La insignia de la bandeja vive aquí en el teléfono.

      Abajo hay cinco sitios y están ocupados por lo de todos los días.
      La bandeja no entra, y tampoco debería: en el teléfono casi nunca
      se usa —compartir ya lleva a elegir el pedido— y lo que hace falta
      es solo saber que hay algo esperando. El punto rojo sobre «Más»
      dice eso, y el camino sigue siendo el de dentro.
    */
    insignia: true,
    match: (p: string) =>
      p.startsWith("/sistema/bandeja") ||
      p.startsWith("/sistema/enviar") ||
      p.startsWith("/sistema/clientes") ||
      p.startsWith("/sistema/envios") ||
      p.startsWith("/sistema/configuracion") ||
      p.startsWith("/sistema/recetario") ||
      p.startsWith("/sistema/inventario") ||
      p.startsWith("/sistema/diccionario") ||
      p.startsWith("/sistema/audiovisual") ||
      p.startsWith("/sistema/etiquetas") ||
      p.startsWith("/sistema/mas"),
  },
];

export function BottomNav() {
  const pathname = usePathname();

  // Ocultar en la página de creación de pedido (tiene su propia bottom bar)
  const hide = pathname === "/sistema/pedidos/nuevo";
  if (hide) return null;

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-background border-t z-40 shadow-[0_-4px_12px_-2px_rgba(0,0,0,0.05)]">
      <div className="grid grid-cols-5 items-end">
        {/* Items 1 y 2 */}
        {navItems.slice(0, 2).map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}

        {/* FAB central — Nuevo pedido */}
        <div className="flex justify-center -mt-5">
          <Link
            href="/sistema/pedidos/nuevo"
            aria-label="Nuevo pedido"
            className="flex items-center justify-center size-14 rounded-full bg-primary text-primary-foreground shadow-lg active:scale-95 transition-transform"
          >
            <PlusCircle className="size-7" />
          </Link>
        </div>

        {/* Items 3 y 4 */}
        {navItems.slice(2).map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}
      </div>
    </nav>
  );
}

function NavLink({
  item,
  pathname,
}: {
  item: (typeof navItems)[number];
  pathname: string;
}) {
  const Icon = item.icon;
  const active = item.match(pathname);
  return (
    <Link
      href={item.href}
      className={cn(
        "flex flex-col items-center justify-center py-2.5 gap-0.5 transition-colors",
        active
          ? "text-primary"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <span className="relative">
        <Icon className="size-5" />
        {item.insignia && (
          <InsigniaDeBandeja className="absolute -right-2.5 -top-1.5" />
        )}
      </span>
      <span className="text-3xs font-medium">{item.label}</span>
    </Link>
  );
}
