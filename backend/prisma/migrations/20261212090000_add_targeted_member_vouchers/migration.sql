-- Add public and member-targeted voucher audiences.
CREATE TYPE "voucher_audience_type" AS ENUM ('PUBLIC', 'TARGETED');

ALTER TABLE "vouchers"
ADD COLUMN "audience_type" "voucher_audience_type" NOT NULL DEFAULT 'PUBLIC';

CREATE TABLE "voucher_grants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "voucher_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "distribution_mode" VARCHAR(20) NOT NULL,
    "granted_tier" VARCHAR(20),
    "criteria" JSONB,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "voucher_grants_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "voucher_grants_voucher_id_fkey"
        FOREIGN KEY ("voucher_id") REFERENCES "vouchers"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "voucher_grants_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "voucher_grants_created_by_id_fkey"
        FOREIGN KEY ("created_by_id") REFERENCES "users"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "voucher_grants_voucher_user_key"
ON "voucher_grants"("voucher_id", "user_id");

CREATE INDEX "voucher_grants_user_active_idx"
ON "voucher_grants"("user_id", "revoked_at");

CREATE INDEX "voucher_grants_voucher_granted_idx"
ON "voucher_grants"("voucher_id", "granted_at" DESC);
