import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { runSeed } from '../src/database/seeds';

// Dedicated, disposable test database. Relative URLs resolve from prisma/.
const TEST_DATABASE_URL = 'file:./test.db';
const TEST_DB_PATH = fileURLToPath(new URL('../prisma/test.db', import.meta.url));

/** Recreates the test database from migrations and seeds it once per run. */
export default async function setup() {
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
  }

  const env = { ...process.env, DATABASE_URL: TEST_DATABASE_URL };
  execSync('npx prisma migrate deploy', { env, stdio: 'pipe' });

  const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });
  try {
    await runSeed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
