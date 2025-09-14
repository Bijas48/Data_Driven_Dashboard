### Setup Prisma

Generate Prisma Client:

```bash
npx prisma generate
```

Jalankan migrasi database:

```bash
npx prisma migrate reset
```

> Hati-hati: ini akan **drop semua data** di DB, lalu apply ulang semua migrasi.
