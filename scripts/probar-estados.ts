// Ejecutar con node_modules/.bin/tsx scripts/probar-estados.ts. Solo usa SQLite temporal.
import { revisarPago } from "../src/lib/revisar-pago";
import { leerMonto } from "../src/lib/monto-comprobante";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { buildStatusMessage } from "../src/lib/share-message";
import { registrarMovimiento } from "../src/lib/registrar-movimiento";
import { claveGuia, consultarFormatoGuia } from "../src/lib/formato-guia";
import { ESTADOS, type EstadoPedido } from "../src/lib/estados-pedido";
import type { Movimiento } from "../src/lib/flujo-pedido";
import { estadoDePago } from "../src/lib/pago-del-pedido";

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "lilus-estados-"));
  const url = "file:" + join(dir, "prueba.db").replaceAll("\\", "/");
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    writeFileSync(join(dir,"prueba.db"),"");
    execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "db", "push", "--skip-generate"],
      { env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: "1" } });
    const user = await db.user.create({data:{name:"Prueba", username:"prueba", passwordHash:"-" }});
    const customer = await db.customer.create({data:{name:"Prueba"}});
    let n = 0;
    async function crear(status: EstadoPedido, monto: number) {
      const enviado = status === "SHIPPED" || status === "DELIVERED";
      return db.order.create({ data: {
        customerId: customer.id, orderNumber: String(++n), total: 20, status,
        trackingNumber: enviado ? "A" : null, shippedAt: enviado ? new Date() : null,
        comprobantes: monto ? {create: {archivo:"demo",tipo:"image/png",bytes:1,aceptado:true,montoConfirmado:monto}} : undefined,
      }});
    }
    const mover = (p: { id: string; updatedAt: Date }, estado: EstadoPedido, op: Partial<Movimiento> = {}, actor = user) =>
      db.$transaction(tx => registrarMovimiento(tx, p.id, estado, {version:p.updatedAt.toISOString(), ...op}, actor));
    const permitidos: Record<EstadoPedido, string[]> = {
      PENDING:["PAID","CANCELLED"], PAID:["PACKED","CANCELLED"],
      PACKED:["PAID","SHIPPED","CANCELLED"], SHIPPED:["PACKED","SHIPPED","DELIVERED","CANCELLED"],
      DELIVERED:["SHIPPED"], CANCELLED:["PAID"],
    };
    for (const monto of [0,19.99,20]) for (const a of ESTADOS) for (const b of ESTADOS) {
      const p = await crear(a,monto);
      const r = await mover(p,b,{motivo:"prueba",guia:"B"});
      const ok = monto === 20 ? permitidos[a].includes(b) :
        (a === "CANCELLED" ? b === "PENDING" : a !== "DELIVERED" && b === "CANCELLED");
      assert.equal(r.ok,ok, a+" → "+b+" con "+monto);
      assert.equal(await db.eventoDePedido.count({where:{orderId:p.id,tipo:"ESTADO"}}), Number(ok));
    }
    assert.equal(leerMonto("$12,00"), 12);
    for (const status of ESTADOS) {
      const pedido = await crear(status, 148.44);
      const p = await db.order.update({ where: { id: pedido.id }, data: { total: 29.50 }, include: { comprobantes: true } });
      const id = p.comprobantes[0].id;
      const corregir = (version: Date, monto: number | null, motivo = "Monto incorrecto") =>
        db.$transaction(tx => revisarPago(tx, id, { aceptado: monto !== null, montoConfirmado: monto },
          { version: version.toISOString(), usuarioId: user.id, motivo }));
      const consultar = () => db.order.findUniqueOrThrow({ where: { id: p.id }, include: { comprobantes: true, eventos: true } });
      assert.ok((await corregir(p.updatedAt, 12, " ")).error);
      assert.ok((await db.$transaction(tx => revisarPago(tx, id, null))).error);
      const resultado = await corregir(p.updatedAt, 12);
      const actual = await consultar();
      if (status === "CANCELLED") {
        assert.ok(resultado.error);
        assert.equal(actual.comprobantes[0].montoConfirmado, 148.44);
        continue;
      }
      assert.ok(resultado.c);
      assert.equal(actual.status, status === "PAID" ? "PENDING" : status);
      assert.equal(actual.trackingNumber, p.trackingNumber);
      assert.deepEqual(actual.shippedAt, p.shippedAt);
      assert.equal(estadoDePago(actual.comprobantes, actual.total).falta, 17.50);
      assert.match(actual.eventos[0].detalle ?? "", /148.44 → .12.00.*Monto incorrecto/);
      assert.equal(actual.eventos[0].usuarioId, user.id);
      assert.ok((await corregir(p.updatedAt, 29.50)).error);
      assert.equal((await mover(actual, "DELIVERED")).ok, false);
      if (status === "SHIPPED") {
        assert.ok((await mover(actual, "SHIPPED", { cobro: { metodo: "Efectivo", monto: 17.50 } })).ok);
        const completo = await consultar();
        assert.equal(completo.trackingNumber, "A");
        assert.equal(estadoDePago(completo.comprobantes, 29.50).falta, 0);
        assert.ok((await mover(completo, "DELIVERED")).ok);
        continue;
      }
      assert.ok((await corregir(actual.updatedAt, null)).c);
      const excluido = await consultar();
      assert.equal(excluido.comprobantes[0].archivo, "demo");
      assert.equal(estadoDePago(excluido.comprobantes, 29.50).confirmado, 0);
    }
    const parcial = await crear("PAID", 148.44);
    const combinado = await db.order.update({ where: { id: parcial.id }, data: { comprobantes: {
      create: { archivo: "otro", tipo: "image/png", bytes: 1, aceptado: true, montoConfirmado: 8 },
    } }, include: { comprobantes: true } });
    await db.$transaction(tx => revisarPago(tx, combinado.comprobantes.find(c => c.archivo === "demo")!.id,
      { aceptado: true, montoConfirmado: 12 }, { version: combinado.updatedAt.toISOString(), usuarioId: user.id, motivo: "Ajuste" }));
    const suma = await db.order.findUniqueOrThrow({ where: { id: parcial.id }, include: { comprobantes: true } });
    assert.equal(suma.status, "PAID");
    assert.equal(estadoDePago(suma.comprobantes, 20).confirmado, 20);
    console.log("OK: corrección de comprobantes en los seis estados y pagos combinados.");
    const servientrega = await db.carrier.create({ data: { name: "Servientrega" } });
    const otra = await db.carrier.create({ data: { name: "Otra" } });
    assert.equal(await consultarFormatoGuia(db, servientrega), "numerica");
    assert.equal(await consultarFormatoGuia(db, otra), "mixta");
    const empaquetado = await crear("PACKED", 20);
    const conEnvio = await db.order.update({
      where: { id: empaquetado.id }, data: { carrierId: servientrega.id },
    });
    assert.equal((await mover(conEnvio, "SHIPPED", { guia: "AB001" })).ok, false);
    assert.equal((await mover(conEnvio, "SHIPPED", { guia: "00123456" })).ok, true);
    const enviado = await db.order.findUniqueOrThrow({ where: { id: conEnvio.id } });
    assert.equal(enviado.trackingNumber, "00123456");
    assert.equal((await mover(enviado, "SHIPPED", { guia: "A123", motivo: "corregir" })).ok, false);
    await db.setting.create({ data: { key: claveGuia(servientrega.id), value: "mixta" } });
    await db.setting.create({ data: { key: claveGuia(otra.id), value: "numerica" } });
    assert.equal(await consultarFormatoGuia(db, otra), "numerica");
    assert.equal((await mover(enviado, "SHIPPED", { guia: "A123", motivo: "corregir" })).ok, true);
    console.log("OK: formato por transportadora, ceros iniciales y corrección de guía.");
    const inicio = await crear("PENDING", 10);
    const leer = () => db.order.findUniqueOrThrow({where:{id:inicio.id},include:{comprobantes:true}});
    const cobro = {metodo:"Efectivo" as const, monto:10};
    assert.equal((await mover(inicio,"PAID",{cobro:{...cobro,monto:9.99}})).ok,false);
    await assert.rejects(mover(inicio,"PAID",{cobro},{...user,id:"no-existe"}));
    assert.equal((await leer()).comprobantes.length,1);
    assert.equal((await mover(inicio,"PAID",{cobro})).ok,true);
    assert.equal((await mover(inicio,"CANCELLED",{motivo:"obsoleto"})).ok,false);
    const pago = await leer();
    const manual = pago.comprobantes.find(c => c.tipo === "registro/manual")!;
    assert.equal((await mover(pago,"PENDING",{motivo:"error",rectificarPago:manual.id})).ok,true);
    assert.equal(estadoDePago((await leer()).comprobantes,20).falta,10);
    assert.equal((await mover(await leer(),"PAID",{cobro})).ok,true);
    assert.equal((await mover(await leer(),"PACKED")).ok,true);
    assert.equal((await mover(await leer(),"SHIPPED")).ok,false);
    assert.equal((await mover(await leer(),"SHIPPED",{guia:"ABC"})).ok,true);
    assert.equal((await mover(await leer(),"PACKED")).ok,false);
    assert.equal((await mover(await leer(),"PACKED",{motivo:"error"})).ok,true);
    const vuelto = await leer();
    assert.equal(vuelto.trackingNumber,null);
    assert.equal(vuelto.shippedAt,null);
    assert.equal(estadoDePago(vuelto.comprobantes,20).confirmado,20);
    assert.equal((await mover(vuelto,"SHIPPED",{guia:"XYZ"})).ok,true);
    assert.equal((await mover(await leer(),"SHIPPED",{guia:"XYZ",motivo:"igual"})).ok,false);
    assert.equal((await mover(await leer(),"SHIPPED",{guia:"DEF",motivo:"corregida"})).ok,true);
    assert.equal((await leer()).trackingNumber,"DEF");
    assert.equal((await mover(await leer(),"CANCELLED",{motivo:"anulado"})).ok,true);
    const devolver = {motivo:"reintegro",devolver:true};
    assert.equal((await mover(await leer(),"CANCELLED",devolver)).ok,true);
    assert.equal(estadoDePago((await leer()).comprobantes,20).confirmado,0);
    assert.equal((await mover(await leer(),"CANCELLED",devolver)).ok,false);
    assert.equal((await mover(await leer(),"PENDING",{motivo:"reabrir"})).ok,false);
    const resumen = {
      orderNumber: "1", customerName: "Demo", items: [], total: 20, shippingCost: 0,
      trackingNumber: "XYZ", carrierName: null, trackingUrl: null, enlacePedido: "https://example.test",
      address: null, saldo: 0,
    };
    assert.match(buildStatusMessage(resumen,"SHIPPED"), /XYZ/);
    assert.doesNotMatch(buildStatusMessage(resumen,"PENDING"), /XYZ|puedes pagar/);
    assert.match(buildStatusMessage({...resumen,saldo:1.50},"PENDING"), /Saldo pendiente: \$1.50/);
    console.log("OK: 108 transiciones, pago manual, corrección, versión obsoleta, historial atómico, guías y reembolso.");
  } finally {
    await db.$disconnect();
    rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e => {console.error(e);process.exitCode=1;});
