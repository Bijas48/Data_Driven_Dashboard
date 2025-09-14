import cron from "node-cron";
import prisma from "../prisma/client";
import { logger } from "../utils/logger";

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
