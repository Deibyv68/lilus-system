import assert from "node:assert/strict";
import { destinoSeguro, nombreDestino, documentoInterno } from "../src/lib/destino-kiosco";

for (const enlace of ["https://example.org/abc", "https://wa.me/123", "tel:+59312345",
  "mailto:demo@example.invalid", "/pedido/demo/recibo", "/api/comprobante/demo", "/uploads/etiqueta.pdf"]) {
  assert.equal(destinoSeguro(enlace), enlace);
}
for (const url of ["javascript:alert(1)", "intent://chat", "file:///tmp/a", "data:text/html,test",
  "//example.org", "/api/usuarios", "/api/orders/../usuarios", "https://user:clave@example.org",
  "mailto:a@example.org%0d%0abcc:otro", "/sistema", "blob:https://example.org/abc"]) {
  assert.equal(destinoSeguro(url), null);
}
assert.equal(nombreDestino("https://www.servientrega.com.ec/Tracking/?guia=001"), "Seguimiento de Servientrega");
assert.equal(nombreDestino("https://example.org/servientrega.com.ec"), "example.org");
assert.ok(documentoInterno("/pedido/demo/recibo/pdf"));
assert.ok(!documentoInterno("/pedido/demo/recibo"));
console.log("OK: destinos externos, documentos, protocolos y rutas del kiosco.");
