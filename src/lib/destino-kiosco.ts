export const MOTIVO_ENLACE = "abrir-enlace";

export function documentoInterno(ruta: string) {
  return /^\/(?:api\/(?:orders|print\/standalone|comprobante|compartido|envio)\/|uploads\/|pedido\/[^/]+\/recibo\/pdf(?:$|[?#]))/.test(ruta);
}

// Guardamos rutas locales sin dominio para abrirlas con la sesión del teléfono.
export function destinoSeguro(valor: string): string | null {
  if (!valor || valor.length > 4096 || /[\x00-\x1f\\]/.test(valor)) return null;
  try {
    if (valor.startsWith("/")) {
      if (valor.startsWith("//")) return null;
      const u = new URL(valor, "https://local.invalid");
      if (!documentoInterno(u.pathname) && !/^\/pedido\/[^/]+(?:\/recibo)?\/?$/.test(u.pathname)) return null;
      return u.pathname + u.search + u.hash;
    }
    const u = new URL(valor);
    if (u.username || u.password) return null;
    if (["https:", "http:"].includes(u.protocol)) return u.href;
    if (u.protocol === "tel:" && /^tel:\+?[\d(). -]+$/i.test(valor)) return u.href;
    if (u.protocol === "mailto:" && !/%0[ad]/i.test(valor)) return u.href;
  } catch { return null; }
  return null;
}

export function nombreDestino(url: string) {
  if (documentoInterno(url)) return "Documento de LILUS";
  if (url.startsWith("/pedido/")) return "Pedido de LILUS";
  const u = new URL(url);
  if (u.protocol === "tel:") return "Llamada telefónica";
  if (u.protocol === "mailto:") return "Correo electrónico";
  if (u.hostname === "wa.me" || /(^|\.)whatsapp\.com$/.test(u.hostname)) return "WhatsApp";
  if (/(^|\.)servientrega\.com(\.ec)?$/.test(u.hostname)) return "Seguimiento de Servientrega";
  if (u.hostname === "maps.app.goo.gl" || /(^|\.)google\.com$/.test(u.hostname) && u.pathname.startsWith("/maps")) return "Google Maps";
  return u.hostname;
}
