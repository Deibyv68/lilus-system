// Ejecutar con node_modules/.bin/tsx scripts/probar-ubicaciones.ts. Solo usa SQLite temporal.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { datosUbicacion, guardarUbicacion, leerUbicacion, asignarUbicacion } from "../src/lib/ubicacion-bandeja";

async function main() {
  const dir = mkdtempSync(join(tmpdir(), "lilus-ubicaciones-"));
  const url = "file:" + join(dir, "prueba.db").replaceAll("\\", "/");
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    writeFileSync(join(dir,"prueba.db"),"");
    execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "db", "push", "--skip-generate"],
      { env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: "1" } });
    const user = await db.user.create({data:{name:"Prueba", username:"prueba", passwordHash:"-" }});
    const customer = await db.customer.create({data:{name:"Prueba"}});
    const punto = {lat:-0.14297,lng:-78.49204,calle:"Avenida de la Prensa",postal:"170301"};
    assert.equal(datosUbicacion.safeParse({...punto,lat:40}).success,false);
    const entrada = await guardarUbicacion(db,user,punto,"a");
    assert.deepEqual(leerUbicacion(entrada.texto),punto);
    await guardarUbicacion(db,user,punto,"a");
    assert.equal(await db.comprobantePendiente.count(),1);
    const customerId = customer.id;
    const direccion = await db.shippingAddress.create({data:{
      customerId, city:"Quito", province:"Pichincha", address:"Anterior",
    }});
    const asignar = (id: string, pedido: string, reemplazar: boolean) =>
      db.$transaction(tx => asignarUbicacion(tx,id,pedido,reemplazar));
    for (const id of ["cancelado","sin","uno","dos"]) {
      await db.order.create({data:{
        id, customerId, orderNumber:id, status:id === "cancelado" ? "CANCELLED" : "PENDING",
        shippingAddressId:id === "sin" ? null : direccion.id,
      }});
    }
    const ver = async (id: string) => (await db.order.findUniqueOrThrow({
      where:{id},include:{shippingAddress:true},
    })).shippingAddress!;
    assert.equal((await asignar(entrada.id,"cancelado",true)).ok,false);
    assert.equal((await asignar(entrada.id,"sin",true)).ok,false);
    assert.equal((await asignar(entrada.id,"uno",false)).ok,true);
    assert.equal((await ver("uno")).address,"Anterior");
    assert.equal((await ver("uno")).lat,punto.lat);
    assert.equal((await ver("dos")).lat,null);
    assert.equal((await asignar(entrada.id,"dos",true)).ok,false);
    const otra = await guardarUbicacion(db,user,punto,"b");
    assert.equal((await asignar(otra.id,"dos",true)).ok,true);
    assert.equal((await ver("dos")).address,punto.calle);
    assert.equal((await ver("dos")).postal,punto.postal);
    assert.equal(await db.comprobantePendiente.count({where:{asignadoA:null}}),0);
    assert.equal(await db.comprobanteDePago.count(),0);
    console.log("OK: envío, reintento, validación, asignación única, direcciones y pagos intactos.");
  } finally {
    await db.$disconnect();
    rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e => {console.error(e);process.exitCode=1;});
