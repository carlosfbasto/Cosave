-- Alta y directorio de asesores (D2): estado de la solicitud, motivo de revisión, municipios y teléfono público.
-- `verified` se sustituye por `status`. Lo que ya estuviera verificado pasa a aprobado antes de quitar la columna.
-- No crea tablas: `Professional` ya tiene RLS activado.

-- CreateEnum
CREATE TYPE "ProfessionalStatus" AS ENUM ('pending', 'approved', 'rejected');

-- AlterTable (columnas nuevas)
ALTER TABLE "Professional"
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "serviceAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "showPhone" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" "ProfessionalStatus" NOT NULL DEFAULT 'pending';

-- Datos: verified = true  →  approved (sin perder nada)
UPDATE "Professional" SET "status" = 'approved', "reviewedAt" = "createdAt" WHERE "verified" = true;

-- AlterTable (se quita la columna sustituida)
ALTER TABLE "Professional" DROP COLUMN "verified";

-- CreateIndex
CREATE INDEX "Professional_status_reviewedAt_idx" ON "Professional"("status", "reviewedAt");
