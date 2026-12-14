import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

const rootEnv = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(rootEnv)) loadEnvFile(rootEnv);
const requireFromBackend = createRequire(new URL('../BE/package.json', import.meta.url));
const { PrismaClient } = requireFromBackend('@prisma/client');

async function inspectDatabase() {
  const connection = new URL(process.env.DATABASE_URL ?? '');
  if (connection.protocol !== 'mysql:' || connection.pathname.length < 2) {
    throw new Error('Invalid MySQL database configuration');
  }
  const database = new PrismaClient({ datasourceUrl: connection.href });
  try {
    const [server] = await database.$queryRaw`SELECT DATABASE() AS databaseName, VERSION() AS version`;
    if (server.databaseName !== decodeURIComponent(connection.pathname.slice(1))) {
      throw new Error('MySQL selected a different schema');
    }
    const tables = await database.$queryRaw`
      SELECT TABLE_NAME AS name, TABLE_TYPE AS type
      FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME
    `;
    const columns = await database.$queryRaw`
      SELECT COUNT(*) AS columns FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
    `;
    const constraints = await database.$queryRaw`
      SELECT CONSTRAINT_TYPE AS type, COUNT(*) AS total
      FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() GROUP BY CONSTRAINT_TYPE ORDER BY CONSTRAINT_TYPE
    `;
    console.log({ host: connection.hostname, port: connection.port || '3306', ...server });
    console.table(tables);
    console.table(columns);
    console.table(constraints);
  } finally {
    await database.$disconnect();
  }
}

try {
  await inspectDatabase();
} catch (error) {
  const code = error.code ?? error.errorCode;
  const description = error.message ?? '';
  let reason = '';
  if (/^P\d{4}$/.test(code ?? '')) reason = ` (${code})`;
  else if (/authentication failed|access denied/i.test(description)) reason = ' (access denied)';
  else if (/reach database/i.test(description)) reason = ' (server unreachable)';
  console.error(`MySQL status check failed${reason}. Check DATABASE_URL, availability and access.`);
  process.exitCode = 1;
}
