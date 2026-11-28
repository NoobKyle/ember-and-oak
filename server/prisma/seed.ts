import { PrismaClient } from '@prisma/client';
import { runSeed } from '../src/database/seeds';

const prisma = new PrismaClient();

runSeed(prisma)
  .then((summary) => {
    console.log('Seed complete:');
    console.table(summary);
  })
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
