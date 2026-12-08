"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingCart,
  Users,
  Mail,
  Truck,
  Settings,
  PlusCircle,
  Printer,
  BookOpen,
  BookMarked,
  FlaskConical,
  Clapperboard,
  LogOut,
  UserCog,
  Inbox,
} from "lucide-react";
import { logoutAction } from "@/app/login/actions";
import { InsigniaDeBandeja } from "@/components/aviso-de-bandeja";

const nav = [
  { href: "/sistema", label: "Dashboard", icon: LayoutDashboard },
  {
    href: "/sistema/pedidos/nuevo",
    label: "Nuevo pedido",
    icon: PlusCircle,
    accent: true,
  },
  { href: "/sistema/pedidos", label: "Pedidos", icon: ShoppingCart },
  /*
    La bandeja va pegada a Pedidos, y no abajo con la configuración.

    Es una lista de trabajo por hacer, como Pedidos: lo que hay dentro
    pide algo. Lo de abajo son sitios a los que se va cuando hace falta.
    Y es la que lleva insignia, así que tiene que caer donde la vista ya
    está mirando.
  */
  { href: "/sistema/bandeja", label: "Bandeja", icon: Inbox, insignia: true },
  { href: "/sistema/productos", label: "Productos", icon: Package },
  { href: "/sistema/packs", label: "Packs", icon: Boxes },
  { href: "/sistema/recetario", label: "Recetario", icon: BookOpen },
  { href: "/sistema/inventario", label: "Inventario", icon: FlaskConical },
  { href: "/sistema/diccionario", label: "Diccionario", icon: BookMarked },
  { href: "/sistema/audiovisual", label: "Audiovisual", icon: Clapperboard },
  { href: "/sistema/etiquetas", label: "Imprimir etiquetas", icon: Printer },
  { href: "/sistema/clientes", label: "Clientes", icon: Users },
  { href: "/sistema/mensajes", label: "Mensajes", icon: Mail },
  /*
    «Por mandar» (/sistema/enviar) no está en esta lista a propósito, y vive
    solo en /sistema/mas.

    Es una pantalla de teléfono: lo único que se hace ahí es sacar un
    mensaje por WhatsApp, y eso en un escritorio no se puede hacer. Puesta
    aquí era una entrada fija que nunca se tocaba desde el sitio donde se
    veía — y la barra lateral ya tiene quince.

    Y sobre todo, no es el camino: el camino es la notificación en el
    teléfono, que lleva al mensaje concreto. Esa lista es el suelo, para
    cuando el aviso se perdió, y un suelo no necesita estar a la vista.
  */
  { href: "/sistema/envios", label: "Envíos", icon: Truck },
  { href: "/sistema/configuracion", label: "Configuración", icon: Settings },
];

const adminNav = [
  { href: "/sistema/configuracion/usuarios", label: "Usuarios", icon: UserCog },
];

export function Sidebar({
  user,
}: {
  user: { name: string; role: string };
}) {
  const pathname = usePathname();

  return (
    <aside className="w-60 shrink-0 border-r bg-sidebar text-sidebar-foreground flex flex-col">
      <div className="p-5 border-b flex items-center gap-3">
        <Image
          src="/brand/lilus-logo.png"
          alt="LILUS"
          width={48}
          height={48}
          priority
          className="rounded-full shrink-0"
        />
        <div className="min-w-0">
          <h1 className="text-xl font-black tracking-tight leading-none">
            LILUS
          </h1>
          <p className="text-2xs italic text-muted-foreground mt-1">
            Ilumina tu belleza
          </p>
        </div>
      </div>

      {/*
        `min-h-0` no es decorativo, igual que el `min-w-0` del layout.

        Un hijo de un flex en columna tiene `min-height: auto`: se niega a
        encogerse por debajo de su contenido. Con quince enlaces y una
        pantalla de 640 px —la tablet en horizontal— esta lista mide más
        que la barra, la barra mide más que la ventana, y el
        `overflow-y-auto` de aquí no llega a actuar nunca porque nadie la
        obligó a caber. Lo que se ve entonces es que la página entera se
        desplaza hacia arriba y debajo del panel queda un pliego en
        blanco.
      */}
      <nav className="p-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
        {nav.map(({ href, label, icon: Icon, accent, insignia }) => {
          const active =
            href === "/sistema"
              ? pathname === "/sistema"
              : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "hover:bg-sidebar-accent",
                accent && !active && "border border-dashed"
              )}
            >
              <Icon className="size-4" />
              {label}
              {insignia && <InsigniaDeBandeja className="ml-auto" />}
            </Link>
          );
        })}

        {user.role === "admin" && (
          <>
            <div className="pt-3 pb-1">
              <p className="text-3xs uppercase tracking-wider text-muted-foreground px-3">
                Admin
              </p>
            </div>
            {adminNav.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "hover:bg-sidebar-accent"
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                </Link>
              );
            })}
          </>
        )}
      </nav>

      <div className="p-3 border-t space-y-2">
        <div className="px-2">
          <p className="text-xs font-semibold truncate">{user.name}</p>
          <p className="text-3xs text-muted-foreground capitalize">
            {user.role === "admin" ? "Administrador" : "Usuario"}
          </p>
        </div>
        <form action={logoutAction}>
          <Button
            type="submit"
            variant="ghost"
            size="sm"
            className="w-full justify-start text-xs"
          >
            <LogOut className="size-3.5" /> Cerrar sesión
          </Button>
        </form>
      </div>
    </aside>
  );
}
