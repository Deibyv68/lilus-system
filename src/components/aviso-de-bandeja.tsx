"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useKiosco } from "@/lib/kiosco";

/**
 * El aviso de que llegó un comprobante a la bandeja.
 *
 * ── Qué problema resuelve ──
 *
 * El teléfono recibe la captura y la empuja a la bandeja. Hasta aquí todo
 * bien. El problema es el otro lado: la tablet no se enteraría nunca.
 *
 * No es que el aviso llegue tarde — es que no hay aviso posible. El
 * Chromium del kiosco no tiene servicio de push, así que ninguna
 * notificación va a llegarle jamás. Sin esto, la bandeja sería una
 * carpeta que hay que acordarse de mirar, y acordarse es exactamente lo
 * que falla cuando hay trabajo.
 *
 * ── Cómo avisa ──
 *
 * Preguntando. Cada diez segundos, mientras la pantalla esté a la vista.
 * Cuando entra algo nuevo, en la tablet se abre el emergente que trae el
 * comprobante y el buscador de pedidos dentro (`EmergenteDeBandeja`), y
 * en los demás aparatos salta un toast con un botón para ir.
 *
 * La insignia del menú queda puesta en los dos casos hasta que la bandeja
 * se vacíe. Eso es el suelo: aguanta el caso de que nadie estuviera
 * delante cuando cantó, que es justo el caso en el que se perdería.
 *
 * ── Por qué la fecha y no solo el número ──
 *
 * Porque el número puede quedarse igual habiendo pasado algo: se asigna
 * uno y entra otro en el mismo rato. Comparando la fecha de la última que
 * entró, eso sí canta.
 */

type Bandeja = {
  /** Cuántos comprobantes esperan pedido. Lo que lleva la insignia. */
  pendientes: number;
  /** Para forzar una comprobación ya, sin esperar el turno. */
  comprobarYa: () => void;
  /** Para corregir la cuenta desde quien la sabe mejor. */
  ponerCuenta: (n: number) => void;
  /**
   * Sube de uno cada vez que se detecta una llegada. Lo mira el emergente
   * de la tablet, que es quien convierte eso en una pantalla.
   *
   * Un contador y no un booleano porque lo que hace falta es «pasó otra
   * vez», y un booleano que ya estaba en `true` no dice eso: dos
   * comprobantes seguidos abrirían un solo emergente.
   */
  llamada: number;
};

const Contexto = createContext<Bandeja>({
  pendientes: 0,
  comprobarYa: () => {},
  ponerCuenta: () => {},
  llamada: 0,
});

/** La insignia del menú lee de aquí. */
export function useBandeja(): Bandeja {
  return useContext(Contexto);
}

/*
  Dos ritmos, y la diferencia importa.

  En la tablet esto es el único aviso que hay, así que va rápido: diez
  segundos es lo que tarda en sonar un WhatsApp, y es el ritmo al que la
  bandeja se siente viva.

  En el teléfono no hace falta: ahí el push ya avisa, y este latido solo
  mantiene la insignia al día. Un minuto sobra, y ahorra encender la radio
  del teléfono seis veces por minuto para que casi siempre diga «nada».
*/
const CADA_EN_TABLET = 10_000;
const CADA_EN_LO_DEMAS = 60_000;

export function ProveedorDeBandeja({
  inicial,
  ultimaInicial,
  children,
}: {
  inicial: number;
  ultimaInicial: string | null;
  children: React.ReactNode;
}) {
  const [pendientes, setPendientes] = useState(inicial);
  const [llamada, setLlamada] = useState(0);
  const enKiosco = useKiosco();
  const router = useRouter();
  const pathname = usePathname();

  /*
    La última que se sabe que entró.

    Arranca con la que vino del servidor en este mismo HTML, así que lo
    que ya estaba en la bandeja al abrir el panel no canta: eso no es
    nuevo, solo es pendiente. La insignia sí lo cuenta, que es su trabajo.
  */
  const ultimaVista = useRef(ultimaInicial);

  /*
    Lo último que salió hacia el teléfono, para avisar de ello aparte.

    Arranca en `undefined` —no en `null`— y la primera respuesta solo lo
    rellena: así lo que ya estaba cuando se abrió el panel no canta, que
    es la misma regla que sigue `ultimaVista` para lo que entra.
  */
  const salidaVista = useRef<string | null | undefined>(undefined);

  /*
    ¿Estamos mirando la bandeja ahora mismo? En un ref, y puesto desde un
    efecto.

    En un ref y no en el estado porque cambia en cada navegación y lo
    único que decide es si el toast molesta: metido en el estado —o en las
    dependencias de `comprobar`— reiniciaría el temporizador cada vez que
    se cambia de página.

    Y desde un efecto porque escribir un ref mientras se pinta es de las
    cosas que React no perdona. No hay carrera: los efectos corren al
    acabar el pintado y lo único que lee esto es un temporizador.
  */
  const enLaBandeja = useRef(false);
  useEffect(() => {
    enLaBandeja.current = pathname === "/sistema/bandeja";
  }, [pathname]);

  const comprobar = useCallback(async () => {
    let datos: {
      pendientes: number;
      ultima: string | null;
      /** Lo que la tablet dejó preparado para mandar desde el teléfono. */
      salida: string | null;
      /** Si lo último que entró es una ubicación y no un comprobante. */
      esUbicacion: boolean;
    };
    try {
      const res = await fetch("/api/bandeja/pendientes", { cache: "no-store" });
      if (!res.ok) return;
      datos = await res.json();
    } catch {
      /*
        Ni un log ni un aviso.

        Esto falla cada vez que la laptop se reinicia, cada vez que el
        túnel hipa y cada vez que el wifi del local se cae un segundo —
        o sea, varias veces al día y sin que importe. Avisar de eso
        enseñaría a no mirar los avisos. Se vuelve a preguntar en diez
        segundos.
      */
      return;
    }

    setPendientes(datos.pendientes);

    /*
      Lo que sale hacia el teléfono se avisa aparte de lo que entra.

      Son dos sentidos distintos: la bandeja es lo que llega del móvil y
      espera pedido; «Al teléfono» es lo que la tablet dejó preparado
      para que lo mandes tú. Contarlos juntos haría que un envío
      preparado dijera «nuevo comprobante», que es mentira.

      En la tablet no se avisa: es ella quien lo acaba de preparar.
    */
    const salidaAnterior = salidaVista.current;
    salidaVista.current = datos.salida;
    if (
      !enKiosco &&
      salidaAnterior !== undefined &&
      datos.salida &&
      (!salidaAnterior || datos.salida > salidaAnterior)
    ) {
      if (pathname === "/sistema/enviar") router.refresh();
      else
        toast.success("Nuevo envío de la tablet", {
          action: {
            label: "Ver",
            onClick: () => router.push("/sistema/enviar"),
          },
          duration: 15000,
        });
    }

    const hayAlgoNuevo =
      datos.ultima !== null &&
      (ultimaVista.current === null || datos.ultima > ultimaVista.current);

    if (!hayAlgoNuevo) return;
    ultimaVista.current = datos.ultima;

    /*
      Si ya estás en la bandeja, la lista de detrás se recarga para que el
      nuevo aparezca en ella. En la tablet eso no sustituye al emergente
      —sigue saliendo— porque el emergente es el que trae el comprobante
      ya elegido y el buscador abierto; la lista solo queda al día para
      cuando se cierre.
    */
    if (enLaBandeja.current) router.refresh();

    /*
      Dos avisos distintos para dos aparatos distintos.

      En la tablet se abre un emergente que ocupa la pantalla y trae
      dentro el comprobante y el buscador de pedidos: ahí nadie está
      «usando el panel para otra cosa», la tablet existe para esto, y lo
      que llega hay que resolverlo ahora. Un toast en una esquina de una
      pantalla que nadie mira de cerca se iría solo sin que nadie lo
      hubiera visto.

      En el teléfono y en el escritorio, un toast. Ahí sí se está haciendo
      otra cosa —y en el teléfono lo normal es que seas tú quien acaba de
      mandarlo— así que una pantalla que se planta encima sería un
      secuestro.
    */
    if (enKiosco) {
      setLlamada((n) => n + 1);
      return;
    }

    if (enLaBandeja.current) return;

    toast.success(
      datos.esUbicacion
        ? "Nueva ubicación recibida"
        : "Nuevo comprobante recibido",
      {
        description: "Está en la bandeja, esperando pedido.",
        duration: 15000,
        action: {
          label: "Ver",
          onClick: () => router.push("/sistema/bandeja"),
        },
      }
    );
  }, [router, enKiosco, pathname]);

  useEffect(() => {
    /*
      En «Al teléfono» se mira tan seguido como en la tablet: es la
      pantalla donde se está esperando justo eso, y diez segundos de
      retraso ahí se notan.
    */
    const cada =
      enKiosco || pathname === "/sistema/enviar"
        ? CADA_EN_TABLET
        : CADA_EN_LO_DEMAS;
    let reloj: ReturnType<typeof setInterval> | null = null;

    function arrancar() {
      if (reloj) return;
      reloj = setInterval(comprobar, cada);
    }
    function parar() {
      if (!reloj) return;
      clearInterval(reloj);
      reloj = null;
    }

    /*
      Con la pantalla apagada no se pregunta.

      La tablet pasa la noche encendida con el panel abierto. Sin esto
      serían ocho mil consultas de madrugada para que nadie las lea, y la
      laptop que hace de servidor es la que las aguanta. Al volver se
      pregunta de inmediato, que es cuando de verdad hace falta saber si
      pasó algo mientras no se miraba.
    */
    function alCambiarLaVista() {
      if (document.visibilityState === "visible") {
        void comprobar();
        arrancar();
      } else {
        parar();
      }
    }

    alCambiarLaVista();
    document.addEventListener("visibilitychange", alCambiarLaVista);
    return () => {
      parar();
      document.removeEventListener("visibilitychange", alCambiarLaVista);
    };
  }, [comprobar, enKiosco, pathname]);

  return (
    <Contexto.Provider
      value={{
        pendientes,
        comprobarYa: () => void comprobar(),
        ponerCuenta: setPendientes,
        llamada,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}

/**
 * «La cuenta buena es esta» — lo que dice la propia bandeja.
 *
 * ── Por qué hace falta ──
 *
 * El menú vive en el layout, y Next no vuelve a pintar un layout al
 * navegar entre páginas que lo comparten: lo reutiliza. Así que el número
 * con el que arrancó la insignia se queda clavado hasta que el reloj
 * pregunte otra vez — hasta un minuto fuera de la tablet.
 *
 * Se nota justo donde peor queda: entras en la bandeja, ves cinco
 * comprobantes, y el menú de al lado dice cuatro.
 *
 * La página de la bandeja sabe la verdad sin preguntar nada: la tiene
 * delante. Esto se la pasa al menú. No pinta nada.
 */
export function CuentaDeBandeja({ n }: { n: number }) {
  const { ponerCuenta } = useBandeja();
  useEffect(() => {
    ponerCuenta(n);
  }, [n, ponerCuenta]);
  return null;
}

/**
 * El número en rojo, cuando hay algo.
 *
 * Se usa dentro del enlace de «Bandeja», en el menú de escritorio y en el
 * de abajo. No se enseña un cero: una insignia que siempre está puesta
 * deja de significar nada.
 */
export function InsigniaDeBandeja({ className }: { className?: string }) {
  const { pendientes } = useBandeja();
  if (pendientes === 0) return null;

  return (
    <span
      className={`inline-flex min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 py-0.5 text-2xs font-bold leading-none text-white tabular-nums ${className ?? ""}`}
      aria-label={`${pendientes} comprobante${pendientes === 1 ? "" : "s"} esperando`}
    >
      {pendientes > 9 ? "9+" : pendientes}
    </span>
  );
}
