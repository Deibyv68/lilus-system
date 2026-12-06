-- CreateTable
CREATE TABLE "ComprobantePendiente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "archivo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "texto" TEXT,
    "creadoPor" TEXT,
    "asignadoA" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EnvioPendiente" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "texto" TEXT NOT NULL,
    "archivo" TEXT,
    "tipo" TEXT,
    "telefono" TEXT,
    "orderId" TEXT,
    "cliente" TEXT,
    "motivo" TEXT,
    "creadoPor" TEXT,
    "enviadoAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE INDEX "ComprobantePendiente_asignadoA_createdAt_idx" ON "ComprobantePendiente"("asignadoA", "createdAt");

-- CreateIndex
CREATE INDEX "EnvioPendiente_enviadoAt_createdAt_idx" ON "EnvioPendiente"("enviadoAt", "createdAt");
