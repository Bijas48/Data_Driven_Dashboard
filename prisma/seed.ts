import {
  PrismaClient,
  Role,
  ProgramStudi,
  FieldType,
  StatusReview,
} from "../generated/prisma";
import bcrypt from "bcrypt";
import { Triwulan } from "../generated/prisma";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  // === 1. USERS ===
  const admin = await prisma.user.create({
    data: {
      email: "admin@upi.edu",
      username: "superadmin",
      password: await bcrypt.hash("admin123", 10),
      role: Role.SUPER_ADMIN,
      prodi: ProgramStudi.PSTI, // asal prodi admin (dummy aja)
    },
  });

  const operatorPSTI = await prisma.user.create({
    data: {
      email: "op_psti@upi.edu",
      username: "op_psti",
      password: await bcrypt.hash("operator123", 10),
      role: Role.OPERATOR,
      prodi: ProgramStudi.PSTI,
    },
  });

  const periodActive = await prisma.period.create({
    data: {
      year: 2025,
      triwulan: Triwulan.Q1,
      isActive: true,
    },
  });

  // === 2. FORM + FIELD + TARGET ===
  const formIKU2 = await prisma.form.create({
    data: {
      title: "IKU 1 - Mahasiswa Mendapat Pengalaman di Luar Kampus",
      isActive: true,
      denominator: 1000,
      fields: {
        create: [
          { label: "Nama Mahasiswa", type: FieldType.TEXT, required: true },
          { label: "NIM", type: FieldType.TEXT, required: true },
          {
            label: "Jenis Kegiatan",
            type: FieldType.SELECT,
            options: ["Magang", "Pertukaran", "Penelitian"],
            required: true,
          },
          { label: "Tanggal Mulai", type: FieldType.DATE, required: true },
          { label: "Tanggal Selesai", type: FieldType.DATE, required: true },
        ],
      },
      targets: {
        create: {
          valueNumber: 70,
          satuan: "Mahasiswa",
        },
      },
    },
    include: { fields: true, targets: true },
  });

  // === 3. RESPONSE (Operator submit data) ===
  const response = await prisma.response.create({
    data: {
      formId: formIKU2.id,
      submittedById: operatorPSTI.id,
      prodi: ProgramStudi.PGSD,
      periodId: periodActive.id,
      data: {
        [formIKU2.fields[0].id]: "Budi Santoso", // Nama Mahasiswa
        [formIKU2.fields[1].id]: "202101234", // NIM
        [formIKU2.fields[2].id]: "Magang", // Jenis Kegiatan
        [formIKU2.fields[3].id]: "2025-01-10", // Tanggal Mulai
        [formIKU2.fields[4].id]: "2025-06-30", // Tanggal Selesai
      },
      status: StatusReview.SUBMITTED,
    },
  });

  const admins = await prisma.user.findMany({
    where: { role: Role.SUPER_ADMIN },
  });

  for (const adm of admins) {
    await prisma.notification.create({
      data: {
        userId: adm.id,
        message: `Ada data baru di IKU "${formIKU2.title}" dari prodi ${response.prodi}`,
        responseId: response.id,
      },
    });
  }

  // === 4. ADMIN Review (ubah status jadi REJECTED) ===
  const reviewed = await prisma.response.update({
    where: { id: response.id },
    data: {
      status: StatusReview.REJECTED,
      reviewedById: admin.id,
      reviewedAt: new Date(),
      reviewNote: "Harap lengkapi tanggal selesai dengan benar.",
    },
  });

  // === 5. Notification ke Operator ===
  await prisma.notification.create({
    data: {
      userId: operatorPSTI.id,
      message: "Response untuk IKU 2 ditolak.",
      responseId: reviewed.id,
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
