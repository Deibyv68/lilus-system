"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { Map as MapaLeaflet } from "leaflet";
import { enlaceDeMaps } from "@/lib/punto-de-maps";
import { cn } from "@/lib/utils";

/**
 * El punto de entrega, visto.
 *
 * ── Por qué no basta el enlace ──
 *
 * Antes había una línea que decía «Abrir el punto en el mapa», y para
 * saber si el punto tenía sentido había que tocarla, esperar a que
 * abriera Google Maps, mirar, y volver. Nadie hace eso por cada pedido —
 * así que un punto mal marcado por quien compró viajaba hasta la etiqueta
 * sin que nadie lo mirara.
 *
 * Con la vista previa se ve en el sitio: si el punto cayó en otro barrio,
 * salta a la vista antes de imprimir nada. Y sigue llevando a Google
 * Maps al tocarla, que es lo que tiene abierto quien reparte.
 *
 * ── Por qué Leaflet y no una imagen ──
 *
 * Una imagen estática de mapa necesita una clave de API y una cuenta que
 * facturar. Leaflet ya está en el proyecto y las teselas son de
 * OpenStreetMap: sin clave, sin cuenta, y sin otra cosa que mantener.
 *
 * Va con todas las interacciones apagadas. No es un mapa para usar, es
 * una foto que resulta que se dibuja sola — y un mapa que se arrastra
 * dentro de una tarjeta se traga el gesto de bajar por la página.
 */
/**
 * El mapa a secas: las teselas y el punto, sin enlace ni borde.
 *
 * Existe aparte porque hay dos sitios donde el mapa va dentro de algo
 * que ya es pulsable —una tarjeta de la bandeja que abre el diálogo—, y
 * meter el enlace a Google Maps ahí dentro sería un <a> dentro de un
 * <button>: el navegador lo deshace y el resultado es impredecible.
 */
export function LienzoDeMapa({
  lat,
  lng,
  className,
}: {
  lat: number;
  lng: number;
  className?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaLeaflet | null>(null);

  /*
    El mapa no se dibuja hasta que la tarjeta se asoma.

    Una ubicación suelta no es problema, pero la bandeja admite hasta
    sesenta y el diálogo del pedido veinte, y cada mapa pide unas cuatro
    teselas: abrir la bandeja llena podía disparar más de doscientas
    peticiones a la vez, la mayoría de tarjetas que nadie llegaría a
    mirar. Las teselas de OpenStreetMap son gratis y de otro, y a quien
    las pide a puñados le cierran el grifo — y entonces no carga ninguna,
    tampoco la del diálogo, que es la única que importaba.

    Con 300 px de margen el mapa ya está dibujado cuando la tarjeta
    entra: se baja y están, no aparecen.
  */
  const [cerca, setCerca] = useState(false);

  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;

    if (typeof IntersectionObserver === "undefined") {
      /* Sin observador, se dibujan todos: es lo de antes, y es mejor
         que un recuadro gris para siempre. */
      const t = setTimeout(() => setCerca(true), 0);
      return () => clearTimeout(t);
    }

    const ob = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setCerca(true);
          ob.disconnect();
        }
      },
      { rootMargin: "300px" }
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, []);

  useEffect(() => {
    if (!cerca || !contenedor.current || mapa.current) return;
    let vivo = true;

    (async () => {
      const L = await import("leaflet");
      if (!vivo || !contenedor.current || mapa.current) return;

      const m = L.map(contenedor.current, {
        center: [lat, lng],
        zoom: 16,
        // Todo apagado: esto se mira, no se usa.
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        boxZoom: false,
        keyboard: false,
        touchZoom: false,
        attributionControl: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
      }).addTo(m);

      /*
        El punto se dibuja con un círculo y no con el alfiler de Leaflet.

        El alfiler por defecto carga su imagen desde una ruta relativa que
        cambia según dónde esté montada la app, y cuando no la encuentra
        no falla: deja un hueco donde debería estar el punto. Un círculo
        es geometría y siempre se pinta.
      */
      L.circleMarker([lat, lng], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: "#dc2626",
        fillOpacity: 1,
      }).addTo(m);

      mapa.current = m;
    })();

    return () => {
      vivo = false;
      mapa.current?.remove();
      mapa.current = null;
    };
  }, [cerca, lat, lng]);

  return (
    <div
      ref={contenedor}
      className={cn("size-full bg-muted", className)}
      style={{ zIndex: 0 }}
      aria-hidden="true"
    />
  );
}

export function MapaMini({
  lat,
  lng,
  etiqueta,
  estirado = false,
}: {
  lat: number;
  lng: number;
  /** La dirección escrita, para quien no ve la imagen. */
  etiqueta: string;
  /**
   * Que el mapa ocupe el alto que le den, en vez de los 150 px de
   * siempre.
   *
   * Dentro de una tarjeta de pedido 150 px bastan: es una comprobación
   * de reojo. Pero cuando el mapa ES la pregunta —la ubicación que
   * acaba de llegar y hay que reconocer antes de pegarla a un pedido—
   * 150 px en una tablet de 1280 son un sello de correos: se ve una
   * manzana y no se sabe de qué barrio.
   */
  estirado?: boolean;
}) {
  return (
    <a
      href={enlaceDeMaps({ lat, lng })}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "group overflow-hidden rounded-lg border transition-colors hover:border-primary/50",
        estirado ? "flex min-h-0 flex-1 flex-col" : "mt-3 block"
      )}
      aria-label={`Abrir en Google Maps: ${etiqueta}`}
    >
      <div className={cn("relative", estirado && "min-h-0 flex-1")}>
        <LienzoDeMapa
          lat={lat}
          lng={lng}
          className={cn("w-full", estirado ? "h-full" : "h-[9.375rem]")}
        />
        {/*
          La capa transparente por encima se come el clic del mapa.

          Sin ella, Leaflet atrapa el toque y el enlace de fuera no llega a
          dispararse: se vería un mapa que no lleva a ninguna parte, que
          es peor que el enlace de texto que había antes.
        */}
        <span className="absolute inset-0" />
      </div>

      <span className="flex shrink-0 items-center gap-1.5 border-t bg-card px-3 py-2 text-xs text-muted-foreground group-hover:text-foreground">
        <MapPin className="size-3.5 shrink-0" />
        Abrir el punto en el mapa
      </span>
    </a>
  );
}
