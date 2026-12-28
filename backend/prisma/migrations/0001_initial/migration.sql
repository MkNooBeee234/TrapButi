BEGIN;
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "Theme" AS ENUM ('LIGHT', 'DARK');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'HI');

-- CreateEnum
CREATE TYPE "ShareMethod" AS ENUM ('PNG', 'LINK');

-- CreateEnum
CREATE TYPE "Decision" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "Delivery" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'FAILED');

-- CreateTable
CREATE TABLE "designers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "whatsapp" TEXT NOT NULL,
    "company" TEXT,
    "passwordHash" TEXT NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING',
    "approvedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "purgeAt" TIMESTAMPTZ(3),
    "nextDesignNumber" BIGINT NOT NULL DEFAULT 1,

    CONSTRAINT "designers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designer_preferences" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "theme" "Theme" NOT NULL DEFAULT 'LIGHT',
    "language" "Language" NOT NULL DEFAULT 'EN',
    "designerId" UUID NOT NULL,

    CONSTRAINT "designer_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "designs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "code" TEXT NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "designs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "design_images" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "objectKey" TEXT NOT NULL,
    "thumbnailKey" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "designerId" UUID NOT NULL,
    "designId" UUID NOT NULL,

    CONSTRAINT "design_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "traders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "number" TEXT NOT NULL,
    "shopName" TEXT NOT NULL,
    "archivedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "traders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shares" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "method" "ShareMethod" NOT NULL,
    "designCode" TEXT NOT NULL,
    "traderNumber" TEXT NOT NULL,
    "shopName" TEXT NOT NULL,
    "designerId" UUID NOT NULL,
    "designId" UUID NOT NULL,
    "traderId" UUID NOT NULL,

    CONSTRAINT "shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trackingId" UUID NOT NULL DEFAULT gen_random_uuid(),
    "designerId" UUID NOT NULL,
    "shareId" UUID NOT NULL,

    CONSTRAINT "tracking_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_images" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "objectKey" TEXT NOT NULL,
    "bytes" BIGINT NOT NULL,
    "designerId" UUID NOT NULL,
    "shareId" UUID NOT NULL,

    CONSTRAINT "shared_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tokenHash" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP + interval '24 hours'),
    "revokedAt" TIMESTAMPTZ(3),
    "downloads" INTEGER NOT NULL DEFAULT 0,
    "designerId" UUID NOT NULL,
    "shareId" UUID NOT NULL,

    CONSTRAINT "share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "download_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "designerId" UUID NOT NULL,
    "linkId" UUID NOT NULL,

    CONSTRAINT "download_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_usage" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "limitBytes" BIGINT NOT NULL DEFAULT 500000000,
    "originalBytes" BIGINT NOT NULL DEFAULT 0,
    "sharedBytes" BIGINT NOT NULL DEFAULT 0,
    "designerId" UUID NOT NULL,

    CONSTRAINT "storage_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestedLimit" BIGINT NOT NULL,
    "decision" "Decision" NOT NULL DEFAULT 'PENDING',
    "decidedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "storage_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_otps" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "password_otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "weekly_reports" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "weekStart" DATE NOT NULL,
    "body" TEXT NOT NULL,
    "designerId" UUID NOT NULL,

    CONSTRAINT "weekly_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recipient" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" "Delivery" NOT NULL DEFAULT 'QUEUED',
    "providerId" TEXT,
    "sentAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,
    "reportId" UUID,

    CONSTRAINT "email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "designerId" UUID NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "designerId" UUID NOT NULL,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "designers_email_key" ON "designers"("email");

-- CreateIndex
CREATE INDEX "designers_status_purgeAt_idx" ON "designers"("status", "purgeAt");

-- CreateIndex
CREATE UNIQUE INDEX "designer_preferences_designerId_key" ON "designer_preferences"("designerId");

-- CreateIndex
CREATE UNIQUE INDEX "invitations_tokenHash_key" ON "invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "invitations_email_expiresAt_idx" ON "invitations"("email", "expiresAt");

-- CreateIndex
CREATE INDEX "designs_designerId_deletedAt_createdAt_idx" ON "designs"("designerId", "deletedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "designs_designerId_code_key" ON "designs"("designerId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "designs_designerId_id_key" ON "designs"("designerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "design_images_objectKey_key" ON "design_images"("objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "design_images_thumbnailKey_key" ON "design_images"("thumbnailKey");

-- CreateIndex
CREATE UNIQUE INDEX "design_images_designerId_designId_key" ON "design_images"("designerId", "designId");

-- CreateIndex
CREATE INDEX "traders_designerId_archivedAt_idx" ON "traders"("designerId", "archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "traders_designerId_number_key" ON "traders"("designerId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "traders_designerId_id_key" ON "traders"("designerId", "id");

-- CreateIndex
CREATE INDEX "shares_designerId_designId_traderId_createdAt_idx" ON "shares"("designerId", "designId", "traderId", "createdAt");

-- CreateIndex
CREATE INDEX "shares_designerId_createdAt_idx" ON "shares"("designerId", "createdAt");

-- CreateIndex
CREATE INDEX "shares_designerId_traderId_idx" ON "shares"("designerId", "traderId");

-- CreateIndex
CREATE UNIQUE INDEX "shares_designerId_id_key" ON "shares"("designerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_records_trackingId_key" ON "tracking_records"("trackingId");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_records_designerId_shareId_key" ON "tracking_records"("designerId", "shareId");

-- CreateIndex
CREATE UNIQUE INDEX "shared_images_objectKey_key" ON "shared_images"("objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "shared_images_designerId_shareId_key" ON "shared_images"("designerId", "shareId");

-- CreateIndex
CREATE UNIQUE INDEX "share_links_tokenHash_key" ON "share_links"("tokenHash");

-- CreateIndex
CREATE INDEX "share_links_designerId_expiresAt_idx" ON "share_links"("designerId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "share_links_designerId_shareId_key" ON "share_links"("designerId", "shareId");

-- CreateIndex
CREATE UNIQUE INDEX "share_links_designerId_id_key" ON "share_links"("designerId", "id");

-- CreateIndex
CREATE INDEX "download_logs_designerId_linkId_createdAt_idx" ON "download_logs"("designerId", "linkId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "storage_usage_designerId_key" ON "storage_usage"("designerId");

-- CreateIndex
CREATE INDEX "storage_requests_decision_createdAt_idx" ON "storage_requests"("decision", "createdAt");

-- CreateIndex
CREATE INDEX "password_otps_designerId_createdAt_idx" ON "password_otps"("designerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reports_designerId_weekStart_key" ON "weekly_reports"("designerId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reports_designerId_id_key" ON "weekly_reports"("designerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "email_logs_providerId_key" ON "email_logs"("providerId");

-- CreateIndex
CREATE INDEX "email_logs_designerId_createdAt_idx" ON "email_logs"("designerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_tokenHash_key" ON "sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "sessions_designerId_expiresAt_idx" ON "sessions"("designerId", "expiresAt");

-- CreateIndex
CREATE INDEX "audit_logs_designerId_createdAt_idx" ON "audit_logs"("designerId", "createdAt");

-- AddForeignKey
ALTER TABLE "designer_preferences" ADD CONSTRAINT "designer_preferences_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "designs" ADD CONSTRAINT "designs_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "design_images" ADD CONSTRAINT "design_images_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "design_images" ADD CONSTRAINT "design_images_designerId_designId_fkey" FOREIGN KEY ("designerId", "designId") REFERENCES "designs"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "traders" ADD CONSTRAINT "traders_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "shares" ADD CONSTRAINT "shares_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "shares" ADD CONSTRAINT "shares_designerId_designId_fkey" FOREIGN KEY ("designerId", "designId") REFERENCES "designs"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "shares" ADD CONSTRAINT "shares_designerId_traderId_fkey" FOREIGN KEY ("designerId", "traderId") REFERENCES "traders"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_designerId_shareId_fkey" FOREIGN KEY ("designerId", "shareId") REFERENCES "shares"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "shared_images" ADD CONSTRAINT "shared_images_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "shared_images" ADD CONSTRAINT "shared_images_designerId_shareId_fkey" FOREIGN KEY ("designerId", "shareId") REFERENCES "shares"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_designerId_shareId_fkey" FOREIGN KEY ("designerId", "shareId") REFERENCES "shares"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "download_logs" ADD CONSTRAINT "download_logs_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "download_logs" ADD CONSTRAINT "download_logs_designerId_linkId_fkey" FOREIGN KEY ("designerId", "linkId") REFERENCES "share_links"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "storage_usage" ADD CONSTRAINT "storage_usage_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "storage_requests" ADD CONSTRAINT "storage_requests_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "password_otps" ADD CONSTRAINT "password_otps_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "weekly_reports" ADD CONSTRAINT "weekly_reports_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "email_logs" ADD CONSTRAINT "email_logs_designerId_reportId_fkey" FOREIGN KEY ("designerId", "reportId") REFERENCES "weekly_reports"("designerId", "id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "designers"("id") ON DELETE CASCADE ON UPDATE NO ACTION;


-- Additional invariants beyond Prisma's schema language.
ALTER TABLE designers
  ADD CHECK (email = lower(btrim(email)) AND email <> ''),
  ADD CHECK ("nextDesignNumber" > 0),
  ADD CHECK (("status" = 'DELETED' AND "deletedAt" IS NOT NULL AND "purgeAt" IS NOT NULL
    AND "purgeAt" = "deletedAt" + interval '720 hours') OR
    ("status" <> 'DELETED' AND "deletedAt" IS NULL AND "purgeAt" IS NULL));
ALTER TABLE designs ADD CHECK (code = upper(btrim(code)) AND code <> '');
ALTER TABLE traders ADD CHECK (number ~ '^[+][1-9][0-9]{6,14}$' AND btrim("shopName") <> '');
ALTER TABLE storage_usage ADD CHECK ("limitBytes" > 0 AND "originalBytes" >= 0 AND "sharedBytes" >= 0
  AND "originalBytes" + "sharedBytes" <= "limitBytes");
ALTER TABLE storage_requests ADD CHECK ("requestedLimit" > 0);
ALTER TABLE design_images ADD CHECK (bytes > 0);
ALTER TABLE shared_images ADD CHECK (bytes > 0);
ALTER TABLE share_links ADD CHECK (downloads BETWEEN 0 AND 3 AND "expiresAt" = "createdAt" + interval '24 hours');
ALTER TABLE password_otps ADD CHECK (attempts BETWEEN 0 AND 5 AND "expiresAt" > "createdAt");
ALTER TABLE weekly_reports ADD CHECK (extract(isodow FROM "weekStart") = 1);

CREATE FUNCTION init_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO storage_usage ("designerId") VALUES (NEW.id);
  INSERT INTO designer_preferences ("designerId") VALUES (NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER workspace AFTER INSERT ON designers FOR EACH ROW EXECUTE FUNCTION init_workspace();

-- Serialize quota changes on one row per designer, including concurrent uploads.
CREATE FUNCTION account_image() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delta bigint;
  owner_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."designerId" <> OLD."designerId" THEN
    RAISE EXCEPTION 'Image ownership cannot change';
  END IF;
  delta := coalesce(NEW.bytes,0) - coalesce(OLD.bytes,0);
  owner_id := coalesce(NEW."designerId", OLD."designerId");
  UPDATE storage_usage SET
    "originalBytes" = "originalBytes" + CASE WHEN TG_TABLE_NAME='design_images' THEN delta ELSE 0 END,
    "sharedBytes" = "sharedBytes" + CASE WHEN TG_TABLE_NAME='shared_images' THEN delta ELSE 0 END,
    "updatedAt" = clock_timestamp()
  WHERE "designerId" = owner_id;
  IF NOT FOUND AND TG_OP <> 'DELETE' THEN
    RAISE EXCEPTION 'Missing quota';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER original_quota AFTER INSERT OR UPDATE OR DELETE ON design_images
  FOR EACH ROW EXECUTE FUNCTION account_image();
CREATE TRIGGER copy_quota AFTER INSERT OR UPDATE OR DELETE ON shared_images
  FOR EACH ROW EXECUTE FUNCTION account_image();

CREATE FUNCTION count_download() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE share_links SET downloads = downloads + 1, "updatedAt" = clock_timestamp()
    WHERE id = NEW."linkId" AND "designerId" = NEW."designerId"
    AND downloads < 3 AND "revokedAt" IS NULL AND "expiresAt" > clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'Link unavailable' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER download_limit BEFORE INSERT ON download_logs
  FOR EACH ROW EXECUTE FUNCTION count_download();

-- Apply tenant filtering to non-owner roles. Set the tenant only inside an authenticated transaction.
DO $$
DECLARE
  t text;
  key_column text;
BEGIN
  FOREACH t IN ARRAY ARRAY['designers','designer_preferences','invitations','designs','design_images',
    'traders','shares','tracking_records','shared_images','share_links','download_logs','storage_usage',
    'storage_requests','password_otps','weekly_reports','email_logs','sessions','audit_logs']
  LOOP
    key_column := CASE WHEN t='designers' THEN 'id' ELSE 'designerId' END;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY own_records ON %I USING
      (%I = nullif(current_setting(''app.designer_id'',true),'''')::uuid)', t,key_column);
  END LOOP;
END $$;
COMMIT;
