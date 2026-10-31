import { spawnSync } from 'node:child_process';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { prepareTestDatabase } from './test-database.mjs';

loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

const preparation = await prepareTestDatabase(process.env);
console.log(`Test database ${preparation.databaseName}: ${preparation.created ? 'created' : 'already exists; preserved'}.`);

const result = spawnSync(process.execPath, [
  fileURLToPath(import.meta.resolve('prisma/build/index.js')),
  'migrate', 'deploy',
], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  env: { ...process.env, DATABASE_URL: preparation.databaseUrl },
  stdio: 'inherit',
});

process.exitCode = result.status ?? 1;
