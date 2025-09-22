import { PrismaClient, Role, ProgramStudi } from "../generated/prisma";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  const admin = await prisma.user.create({
    data: {
      email: "admin@upi.edu",
      name: "Super Admin PSTI",
      password: await bcrypt.hash("admin123", 10),
      role: Role.SUPER_ADMIN,
      prodi: ProgramStudi.PSTI, // asal prodi admin (dummy aja)
    },
  });

  const operatorPSTI = await prisma.user.create({
    data: {
      email: "op_psti@upi.edu",
      name: "Operator PSTI",
      password: await bcrypt.hash("operator123", 10),
      role: Role.OPERATOR,
      prodi: ProgramStudi.PSTI,
    },
  });

  console.log("✅ Seeding selesai!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
