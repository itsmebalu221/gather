-- AlterTable
ALTER TABLE "RegistrationField" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "SubscriptionInvoice" ALTER COLUMN "expiresAt" SET DEFAULT (now() + interval '1 day');
