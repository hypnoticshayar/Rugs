-- CreateEnum
CREATE TYPE "InventoryState" AS ENUM ('NONE', 'RESERVED', 'COMMITTED', 'RELEASED', 'RESTOCKED');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "cartId" TEXT,
ADD COLUMN     "inventoryState" "InventoryState" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "paymentProvider" "PaymentProvider";
