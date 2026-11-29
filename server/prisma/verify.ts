import { PrismaClient } from '@prisma/client';
import { formatReport, verifyDatabase } from '../src/database/verify';

const prisma = new PrismaClient();

verifyDatabase(prisma)
  .then((report) => {
    console.log(formatReport(report));
    if (!report.passed) process.exitCode = 1;
  })
  .catch((err) => {
    console.error('Verification failed to run:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
