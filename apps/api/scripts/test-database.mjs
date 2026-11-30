import { Client } from 'pg';

function parseDatabaseUrl(value, variable) {
  try {
    const url = new URL(value);
    const databaseName = decodeURIComponent(url.pathname.slice(1));
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !databaseName) {
      throw new Error();
    }
    return { url, databaseName };
  } catch {
    throw new Error(`${variable} must be a PostgreSQL URL with an explicit host, user and database`);
  }
}

export function getTestDatabaseConfiguration(environment) {
  const development = parseDatabaseUrl(environment.DATABASE_URL, 'DATABASE_URL');
  const test = parseDatabaseUrl(environment.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
  const databaseName = test.databaseName;

  if (!/^[a-z][a-z0-9_]*_test$/.test(databaseName) || databaseName.length > 63) {
    throw new Error('Invalid test database name: use a lowercase identifier ending in _test (max 63 characters)');
  }
  if (databaseName === development.databaseName || databaseName === environment.POSTGRES_DB) {
    throw new Error('TEST_DATABASE_URL must not target the development database');
  }

  const routingParameters = new Set(['database', 'dbname', 'host', 'hostaddr', 'port', 'user', 'password', 'options', 'service', 'servicefile']);
  if ([development.url, test.url].some((url) => [...url.searchParams.keys()].some((key) => routingParameters.has(key.toLowerCase())))) {
    throw new Error('Database URLs must not override connection routing through query parameters');
  }

  test.url.pathname = `/${databaseName}`;
  return { databaseName, databaseUrl: test.url.toString() };
}

export async function prepareTestDatabase(environment) {
  const configuration = getTestDatabaseConfiguration(environment);
  const maintenanceUrl = new URL(configuration.databaseUrl);
  maintenanceUrl.pathname = '/postgres';
  const client = new Client({ connectionString: maintenanceUrl.toString(), connectionTimeoutMillis: 5000 });
  let created = false;

  try {
    await client.connect();
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [configuration.databaseName]);
    if (existing.rows.length === 0) {
      try {
        // PostgreSQL identifiers cannot be query parameters; the name is validated above.
        await client.query(`CREATE DATABASE "${configuration.databaseName}"`);
        created = true;
      } catch (error) {
        if (error.code !== '42P04') {
          throw error;
        }
      }
    }
    return { ...configuration, created };
  } finally {
    await client.end();
  }
}
