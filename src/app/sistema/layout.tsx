import { EnlacesKiosco } from "@/components/enlaces-kiosco";
import { EmergenteDeBandeja } from "@/components/emergente-de-bandeja";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { BottomNav } from "@/components/bottom-nav";
import { MobileHeader } from "@/components/mobile-header";
import { getCurrentUser, getTrustedDevice } from "@/lib/auth";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { InstallPrompt } from "@/components/install-prompt";
import { ProveedorDeBandeja } from "@/components/aviso-de-bandeja";
import { resumenDeBandeja } from "@/lib/bandeja";
import type { Metadata } from "next";

/**
 * El título y el `noindex` viven aquí y no en el layout raíz porque ese
 * ahora lo comparten el panel y la tienda. Lo que se ponga allí lo hereda
 * la web de cara al público.
 *
 * El `noindex` repite lo que ya manda el proxy por cabecera. Es a
 * propósito: son dos mecanismos distintos y no cuesta nada tener los dos.
 */
export const metadata: Metadata = {
  title: {
    default: "LILUS — Gestión de ventas",
    template: "%s · LILUS",
  },
  robots: { index: false, follow: false },
};

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Gatekeeper: si no hay sesión, redirigir al login
  const user = await getCurrentUser();
  if (!user) {
    const device = await getTrustedDevice();
    redirect(device ? "/login/pin" : "/login");
  }

  /*
    La bandeja se cuenta aquí, en el servidor, y no la pide el navegador
    al cargar.

    Son dos consultas con índice, y lo que compran es que la insignia
    salga ya puesta en el primer pintado. Si se pidiera después, cada
    cambio de página ensañaría el menú sin insignia durante medio segundo
    y luego la pondría — un parpadeo en rojo, en el menú, varias veces
    por minuto.

    También es lo que fija el punto de partida del aviso: lo que ya estaba
    esperando al abrir el panel no canta, porque no es nuevo.
  */
  const bandeja = await resumenDeBandeja();

  return (
    /*
      `data-panel` enciende el modo tablet (ver «Modo tablet» en
      globals.css). Es un atributo y no una clase porque lo que lo lee es
      un `html:has([data-panel])`: la raíz tiene que poder preguntar «¿hay
      panel aquí abajo?» sin que este layout sepa nada de tamaños.

      Lo pone también el layout de /login, para que el teclado del PIN se
      vea igual de grande que el resto.
    */
    <ProveedorDeBandeja
      inicial={bandeja.pendientes}
      ultimaInicial={bandeja.ultima}
    >
      <div data-panel className="flex min-h-screen lg:h-screen">
        <div className="hidden lg:flex">
          <Sidebar user={{ name: user.name, role: user.role }} />
        </div>

        {/*
          min-w-0 no es decorativo: sin él, esta página se rompe en móvil.

          Los hijos de un flex tienen `min-width: auto`, o sea que se niegan a
          encogerse por debajo del ancho de su contenido. Basta con una tabla
          ancha adentro para que <main> crezca más que la pantalla y toda la
          página se desplace de lado, y el `overflow-x-auto` de esa tabla nunca
          llegue a actuar porque nadie la obligó a caber.
        */}
        <main className="flex-1 min-w-0 lg:overflow-y-auto pb-24 lg:pb-0">
          <MobileHeader />
          <div className="p-4 sm:p-6 max-w-7xl mx-auto">{children}</div>
        </main>

        <BottomNav />
        <EnlacesKiosco />

        {/*
          Lo de la app instalable vive AQUÍ, no en el layout raíz.

          Estaba allá, y allá lo comparten el panel y la tienda: a
          cualquiera que entrara a comprar jabones le aparecía el cartel
          ofreciéndole instalarse el panel de administración. Y el
          trabajador de servicio se le instalaba en el navegador sin que
          pintara nada.

          La PWA es el panel —su `start_url` es `/sistema`— así que ofrecerla
          solo aquí no pierde nada: quien la instala está dentro.

          El trabajador se registra con alcance `/` aunque se pida desde
          aquí, porque el archivo vive en la raíz. O sea que los avisos
          siguen llegando esté donde esté la app.
        */}
        <ServiceWorkerRegister />
        <InstallPrompt />

        {/*
          El emergente de «llegó algo a la bandeja».

          Aquí y no en la bandeja, porque su gracia es salir estando en
          cualquier página: en la tablet el panel se queda horas abierto
          en el dashboard o en un pedido, y la bandeja es justo la
          pantalla a la que nadie va. Dentro, se cierra solo cuando no
          quede nada.
        */}
        <EmergenteDeBandeja />
      </div>
    </ProveedorDeBandeja>
  );
}
