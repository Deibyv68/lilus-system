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
import { crearEnvio, envioPorId, marcarEnviado, enviosSinMandar } from "../src/lib/envios-al-telefono";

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
  igual("el resumen la cuenta", resumen.pendientes, antesBandeja + 1);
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
