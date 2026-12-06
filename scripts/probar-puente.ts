/**
 * Comprueba el puente tablet ↔ teléfono contra la base de verdad.
 *
 * Crea una pendiente y un envío, los pasea por todo su ciclo y los borra.
 * No deja nada: al final cuenta las filas para demostrarlo.
 */
import { prisma } from "../src/lib/prisma";
import {
  mandarALaBandeja,
  pendientesEnBandeja,
  resumenDeBandeja,
  asignarPendiente,
  descartarPendiente,
} from "../src/lib/bandeja";
import {
  crearEnvio,
  envioPorId,
  marcarEnviado,
  enviosSinMandar,
  avisoDeEnvio,
} from "../src/lib/envios-al-telefono";

let fallos = 0;
function igual(que: string, dio: unknown, esperado: unknown) {
  const ok = JSON.stringify(dio) === JSON.stringify(esperado);
  if (!ok) fallos++;
  console.log(
    `${ok ? "ok  " : "FALLA"} ${que}${ok ? "" : ` → ${JSON.stringify(dio)}, esperaba ${JSON.stringify(esperado)}`}`
  );
}

async function main() {
  const antesBandeja = await prisma.comprobantePendiente.count();
  /*
    Dos cuentas y no una, y la diferencia importa.

    `antesBandeja` son todas las filas, asignadas incluidas, y es la que
    sirve para demostrar al final que no quedó basura. `antesSinAsignar`
    son las que de verdad esperan pedido, que es lo que cuenta el
    resumen. Comparar una con la otra solo funciona mientras no haya
    ninguna asignada en la base — o sea, hasta el primer comprobante que
    alguien asigne de verdad.
  */
  const antesSinAsignar = await prisma.comprobantePendiente.count({
    where: { asignadoA: null },
  });
  const antesEnvios = await prisma.envioPendiente.count();
  const antesComprobantes = await prisma.comprobanteDePago.count();

  const pedido = await prisma.order.findFirst({
    where: { status: { not: "CANCELLED" } },
    select: { id: true, orderNumber: true },
  });
  if (!pedido) throw new Error("Hace falta al menos un pedido en la base");
  console.log(`Usando el pedido ${pedido.orderNumber}\n`);

  // ── La bandeja ──
  console.log("── la bandeja ──");
  /*
    En PDF a propósito.

    `anotarArchivoGuardado` pone el OCR en marcha con `after()` de Next, y
    `after()` necesita estar dentro de una petición: fuera de una, lanza.
    Los PDF se saltan ese paso —Tesseract lee imágenes, no documentos— así
    que con un PDF se recorre el mismo camino sin pedirle a un script lo
    que solo un servidor puede dar.
  */
  const falso = "00000000-0000-4000-8000-000000000001.pdf";
  const p1 = await mandarALaBandeja({
    archivo: falso,
    tipo: "application/pdf",
    bytes: 1234,
    texto: "   Pago de Mar\u00eda   ",
    creadoPor: "prueba",
  });

  const lista = await pendientesEnBandeja();
  igual("la pendiente sale en la lista", lista.some((x) => x.id === p1.id), true);
  igual("el texto llega limpio", lista.find((x) => x.id === p1.id)?.texto, "Pago de Mar\u00eda");

  const resumen = await resumenDeBandeja();
  igual("el resumen la cuenta", resumen.pendientes, antesSinAsignar + 1);
  igual("...y trae fecha de la \u00faltima", typeof resumen.ultima, "string");

  // Asignarla crea el comprobante de verdad
  const r1 = await asignarPendiente(p1.id, pedido.id);
  igual("se asigna bien", r1.ok, true);
  igual(
    "crea la fila de ComprobanteDePago",
    await prisma.comprobanteDePago.count(),
    antesComprobantes + 1
  );
  igual(
    "ya no sale en la bandeja",
    (await pendientesEnBandeja()).some((x) => x.id === p1.id),
    false
  );

  // Y no se puede asignar dos veces
  const r2 = await asignarPendiente(p1.id, pedido.id);
  igual("no se puede asignar dos veces", r2.ok, false);
  igual(
    "...y no cre\u00f3 otro comprobante",
    await prisma.comprobanteDePago.count(),
    antesComprobantes + 1
  );

  // Descartar una asignada se niega
  const r3 = await descartarPendiente(p1.id);
  igual("una asignada no se descarta", r3.ok, false);

  // Descartar una sin asignar s\u00ed
  const p2 = await mandarALaBandeja({
    archivo: "00000000-0000-4000-8000-000000000002.jpg",
    tipo: "image/jpeg",
    bytes: 10,
  });
  igual("sin texto se guarda nulo", (await pendientesEnBandeja()).find((x) => x.id === p2.id)?.texto, null);
  const r4 = await descartarPendiente(p2.id);
  igual("una sin asignar s\u00ed se descarta", r4.ok, true);
  igual(
    "...y desaparece",
    await prisma.comprobantePendiente.findUnique({ where: { id: p2.id } }),
    null
  );

  // ── Los env\u00edos ──
  console.log("\n── los env\u00edos al tel\u00e9fono ──");
  const sinMandarAntes = await enviosSinMandar();
  const e1 = await crearEnvio({
    texto: "\u00a1Hola Mar\u00eda! \ud83c\udf38\n\nTu pedido LILUS-000001 ya fue enviado.",
    telefono: "593987654321",
    orderId: pedido.id,
    cliente: "Mar\u00eda Torres",
    motivo: "estado",
    creadoPor: "prueba",
  });

  const leido = await envioPorId(e1.id);
  igual("el env\u00edo se guarda", leido?.cliente, "Mar\u00eda Torres");
  igual("...sin mandar todav\u00eda", leido?.enviadoAt, null);
  igual("...y se cuenta", await enviosSinMandar(), sinMandarAntes + 1);

  await marcarEnviado(e1.id);
  igual("se marca como mandado", typeof (await envioPorId(e1.id))?.enviadoAt, "string");
  igual("...y deja de contarse", await enviosSinMandar(), sinMandarAntes);

  const antesDeRemarcar = (await envioPorId(e1.id))?.enviadoAt;
  await marcarEnviado(e1.id);
  igual(
    "volver a marcarlo no cambia la fecha",
    (await envioPorId(e1.id))?.enviadoAt,
    antesDeRemarcar
  );

  // Un env\u00edo sin texto (el caso de \u00absolo abre el chat\u00bb)
  const e2 = await crearEnvio({ texto: "", telefono: "593987654321", cliente: "Ana" });
  igual("un env\u00edo sin texto se acepta", (await envioPorId(e2.id))?.texto, "");

  /*
    ── El aviso que le llega al teléfono ──

    Esto no toca la base: son decisiones sobre un texto. Pero son las que
    deciden si el aviso llega con el botón que lleva al chat en un toque,
    o si llega sin él — y las dos cosas se ven igual desde aquí, así que
    se comprueban.
  */
  console.log("\n── el aviso del teléfono ──");

  const mensaje = "Hola Carmen 👋\nTu pedido ya salió.\nGracias!";

  const aviso = avisoDeEnvio("abc123", {
    texto: mensaje,
    telefono: "593991234567",
    cliente: "Carmen Loor Vélez",
  });
  igual(
    "el cuerpo salta el saludo y dice para quién es",
    aviso.cuerpo,
    "Para Carmen Loor Vélez · Tu pedido ya salió."
  );
  igual("salen dos botones, con el nombre de pila", aviso.acciones, [
    { accion: "whatsapp", titulo: "WhatsApp a Carmen" },
    { accion: "otra", titulo: "Otra app" },
  ]);
  igual(
    "el botón lleva al chat con el texto escrito",
    aviso.extra?.wa,
    `https://wa.me/593991234567?text=${encodeURIComponent(mensaje)}`
  );
  igual(
    "y la ruta donde apuntar que salió",
    aviso.extra?.sacado,
    "/api/envio/abc123/sacado"
  );
  igual(
    "al tocar el aviso se abre la pantalla del recado",
    aviso.url,
    "/sistema/enviar/abc123"
  );

  igual(
    "sin número guardado no se ofrece el atajo",
    avisoDeEnvio("x", { texto: "Hola", cliente: "Rosa" }).acciones,
    undefined
  );
  igual(
    "sin nombre, el botón lo dice de forma genérica",
    avisoDeEnvio("x", { texto: "Hola", telefono: "593990000000" }).acciones?.[0]
      ?.titulo,
    "WhatsApp al cliente"
  );
  igual(
    "sin texto, el enlace abre el chat sin escribir nada",
    avisoDeEnvio("x", { texto: "", telefono: "593990000000", cliente: "Ana" })
      .extra?.wa,
    "https://wa.me/593990000000"
  );
  /*
    Un mensaje enorme no cabe dentro de un push junto con su dirección de
    WhatsApp, y pasarse del tamaño no da error: el aviso simplemente no
    llega. Así que pierde los botones y conserva el aviso.
  */
  const gordo = avisoDeEnvio("x", {
    texto: "á".repeat(2000),
    telefono: "593990000000",
    cliente: "Rosa",
  });
  igual("un mensaje que no cabe pierde los botones", gordo.acciones, undefined);
  igual("…pero el aviso sigue saliendo", gordo.url, "/sistema/enviar/x");

  // ── Limpiar lo que hemos hecho ──
  console.log("\n── limpieza de la prueba ──");
  await prisma.comprobanteDePago.deleteMany({ where: { archivo: falso } });
  await prisma.comprobantePendiente.deleteMany({ where: { id: { in: [p1.id, p2.id] } } });
  await prisma.envioPendiente.deleteMany({ where: { id: { in: [e1.id, e2.id] } } });

  igual("la bandeja queda como estaba", await prisma.comprobantePendiente.count(), antesBandeja);
  igual("los env\u00edos quedan como estaban", await prisma.envioPendiente.count(), antesEnvios);
  igual(
    "los comprobantes quedan como estaban",
    await prisma.comprobanteDePago.count(),
    antesComprobantes
  );

  console.log(fallos === 0 ? "\nTodo bien." : `\n${fallos} fallo(s).`);
  process.exit(fallos === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
