-- Comparador guardado en la cuenta (D1): una lista por persona, hasta 4 propiedades.
-- El tope lo garantiza el api con un candado por persona; la base solo impide duplicados (clave compuesta).

-- CreateTable
CREATE TABLE "ComparisonItem" (
    "userId" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComparisonItem_pkey" PRIMARY KEY ("userId","propertyId")
);

-- CreateIndex
CREATE INDEX "ComparisonItem_propertyId_idx" ON "ComparisonItem"("propertyId");

-- AddForeignKey
ALTER TABLE "ComparisonItem" ADD CONSTRAINT "ComparisonItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComparisonItem" ADD CONSTRAINT "ComparisonItem_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Seguridad: toda tabla nueva activa RLS en su propia migración. Sin políticas, `anon` y `authenticated` no ven nada;
-- el api se conecta como dueño de las tablas y no se ve afectado (ver docs/DATABASE.md).
ALTER TABLE "ComparisonItem" ENABLE ROW LEVEL SECURITY;
