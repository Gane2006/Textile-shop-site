-- Telegram update ids are 64-bit. The original INTEGER (Int32) declaration
-- made Prisma reject large ids, so rebuild the ledger with BIGINT.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_TelegramUpdate" (
    "updateId" BIGINT NOT NULL PRIMARY KEY,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_TelegramUpdate" ("updateId", "receivedAt")
SELECT "updateId", "receivedAt" FROM "TelegramUpdate";
DROP TABLE "TelegramUpdate";
ALTER TABLE "new_TelegramUpdate" RENAME TO "TelegramUpdate";

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
