import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { logoutAction } from "@/app/login/actions";
import {
  Users,
  Mail,
  Truck,
  Settings,
  Boxes,
  ChevronRight,
  Printer,
  LogOut,
  UserCog,
  BookOpen,
  BookMarked,
  FlaskConical,
  Clapperboard,
  Calculator,
  Inbox,
  Send,
} from "lucide-react";
import { InsigniaDeBandeja } from "@/components/aviso-de-bandeja";

export const dynamic = "force-dynamic";

/*
  La bandeja y los mensajes por mandar van arriba, antes del recetario.

  Son las dos únicas de esta lista que pueden tener algo esperando. El
  resto son sitios a los que se va a buscar algo; estas dos vienen a
  buscarte, y en el teléfono esta página es el único camino hacia ellas.
*/
const links = [
  {
    href: "/sistema/bandeja",
    label: "Bandeja",
    icon: Inbox,
    description: "Comprobantes que llegaron y esperan pedido",
    insignia: true,
  },
  {
    href: "/sistema/enviar",
    label: "Por mandar",
    icon: Send,
    description: "Mensajes que preparó la tablet para mandar desde aquí",
  },
  { href: "/sistema/recetario", label: "Recetario", icon: BookOpen, description: "Fórmulas y elaboración de cada producto" },
  { href: "/sistema/inventario", label: "Inventario", icon: FlaskConical, description: "Materias primas, lotes y listas de compra" },
  { href: "/sistema/diccionario", label: "Diccionario", icon: BookMarked, description: "Qué significa cada palabra del recetario" },
  { href: "/sistema/audiovisual", label: "Audiovisual", icon: Clapperboard, description: "Estrategia, guiones y plan de rodaje para redes" },
  { href: "/sistema/costos", label: "Costos", icon: Calculator, description: "Cuánto cuesta producir cada producto y cuánto margen deja" },
  { href: "/sistema/etiquetas", label: "Imprimir etiquetas", icon: Printer, description: "Imprimir etiquetas sueltas sin pedido" },
  { href: "/sistema/packs", label: "Packs", icon: Boxes, description: "Paquetes que agrupan productos" },
  { href: "/sistema/clientes", label: "Clientes", icon: Users, description: "Historial de personas que han comprado" },
  { href: "/sistema/mensajes", label: "Mensajes", icon: Mail, description: "Lo que escribe la gente desde la web" },
  { href: "/sistema/envios", label: "Envíos", icon: Truck, description: "Zonas, transportadoras y tarifas" },
  { href: "/sistema/configuracion", label: "Configuración", icon: Settings, description: "Datos del remitente, marca" },
];

const adminLinks = [
  { href: "/sistema/configuracion/usuarios", label: "Usuarios", icon: UserCog, description: "Crear y administrar accesos" },
];

export default async function MasPage() {
  const user = await getCurrentUser();
  const isAdmin = user?.role === "admin";

  return (
    <>
      <PageHeader title="Más opciones" />

      {/* Tarjeta del usuario actual */}
      {user && (
        <div className="rounded-2xl border bg-card p-4 mb-4 flex items-center gap-3">
          <div className="size-10 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold shrink-0">
            {user.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold leading-tight">{user.name}</p>
            <p className="text-xs text-muted-foreground">
              {user.role === "admin" ? "Administrador" : "Usuario"} ·{" "}
              <span className="font-mono">{user.username}</span>
            </p>
          </div>
          <form action={logoutAction}>
            <Button type="submit" variant="outline" size="sm">
              <LogOut className="size-4" /> Salir
            </Button>
          </form>
        </div>
      )}

      <ul className="space-y-2">
        {links.map(({ href, label, icon: Icon, description, insignia }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex items-center gap-3 p-4 rounded-xl border bg-card hover:bg-accent transition-colors"
            >
              <div className="size-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Icon className="size-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="flex items-center gap-2 font-semibold">
                  {label}
                  {insignia && <InsigniaDeBandeja />}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {description}
                </p>
              </div>
              <ChevronRight className="size-5 text-muted-foreground shrink-0" />
            </Link>
          </li>
        ))}

        {isAdmin && (
          <>
            <li className="pt-3 pb-1">
              <p className="text-3xs uppercase tracking-wider text-muted-foreground px-1">
                Admin
              </p>
            </li>
            {adminLinks.map(({ href, label, icon: Icon, description }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex items-center gap-3 p-4 rounded-xl border bg-card hover:bg-accent transition-colors"
                >
                  <div className="size-10 rounded-lg bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Icon className="size-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{label}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {description}
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-muted-foreground shrink-0" />
                </Link>
              </li>
            ))}
          </>
        )}
      </ul>
    </>
  );
}
