import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function isolatedMysqlUrl(): string | undefined {
  if (process.env.DMPTIFY_RUN_MYSQL_TESTS !== '1') return undefined;
  const file = new URL('../../.env', import.meta.url);
  const rootEnv = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  const testUrl = process.env.AUTH_TEST_DATABASE_URL ?? rootEnv.AUTH_TEST_DATABASE_URL;
  const runtimeUrl = process.env.DATABASE_URL ?? rootEnv.DATABASE_URL;

  try {
    const test = new URL(testUrl ?? '');
    const schema = decodeURIComponent(test.pathname.slice(1)).toLowerCase();
    const runtimeSchema = runtimeUrl ? decodeURIComponent(new URL(runtimeUrl).pathname.slice(1)).toLowerCase() : '';
    if (test.protocol === 'mysql:' && /^[a-z0-9_]+_test$/.test(schema) && schema !== runtimeSchema) {
      return testUrl;
    }
  } catch {
    // URLs may contain credentials.
  }
  throw new Error('MySQL E2E requires AUTH_TEST_DATABASE_URL on a separate MySQL schema ending in _test');
}
