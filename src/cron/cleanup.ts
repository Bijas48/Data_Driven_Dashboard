/**
 * ⚠️ PENTING: Audit Log & SYSTEM_USER
 * -----------------------------------
 * Cron job ini melakukan hard delete (deleteMany) sehingga akan memanggil audit().
 * Karena kolom AuditLog.userId memiliki foreign key ke tabel User,
 * kita TIDAK BISA memakai userId=0 atau id sembarangan yang tidak ada di tabel User.
 *
 * ✅ Solusi:
 *  - Buat satu user khusus di tabel User, misalnya:
 *      email: system@internal
 *      username: SYSTEM
 *      role: SUPER_ADMIN (atau role khusus sesuai kebutuhan)
 *  - Ambil id user tersebut (misal 999) dan gunakan sebagai SYSTEM_USER_ID
 *    saat memanggil audit() di bawah.
 *
 * Tujuannya: menjaga integritas foreign key dan tetap memiliki jejak audit
 * untuk setiap hard delete yang dilakukan cron job.
 */

import cron from "node-cron";
import prisma from "../prisma/client";
import { logger } from "../utils/logger";
import { audit } from "../services/audit.service";

const SYSTEM_USER_ID = 4; // sesuaikan sama user khusus
const DAYS = 14;

async function hardDeleteOld() {
  const cutoff = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000);
  try {
    // delete notifications referencing deleted responses? (cascade via FK SET NULL handled)
    // Hard delete responses
    const resp = await prisma.response.deleteMany({
      where: { deletedAt: { lt: cutoff } },
    });

    // Hard delete users
    const users = await prisma.user.deleteMany({
      where: { deletedAt: { lt: cutoff } },
    });

    await audit(SYSTEM_USER_ID, "CRON_HARD_DELETE", "Response", "-", null, {
      deletedResponses: resp.count,
      cutoff,
    });

    await audit(SYSTEM_USER_ID, "CRON_HARD_DELETE", "User", "-", null, {
      deletedUsers: users.count,
      cutoff,
    });

    logger.info(
      `Hard delete completed: responses ${resp.count}, users ${users.count}`
    );
  } catch (err) {
    logger.error({ err }, "cleanup failed");
  }
}

// schedule: run daily at 03:00
cron.schedule("0 3 * * *", () => {
  logger.info("Running cleanup cron job");
  hardDeleteOld();
});

// If running as script (just in case), run once on start
if (require.main === module) {
  hardDeleteOld().then(() => process.exit(0));
}
