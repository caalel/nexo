import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareTestDatabase } from './test-database.mjs';

const driver = vi.hoisted(() => ({
  configuration: vi.fn(), connect: vi.fn(), query: vi.fn(), end: vi.fn(),
}));

vi.mock('pg', () => ({
  Client: class {
    constructor(configuration) { driver.configuration(configuration); }
    connect = driver.connect;
    query = driver.query;
    end = driver.end;
  },
}));

const environment = {
  DATABASE_URL: 'postgresql://developer:example@localhost:5432/nexo',
  TEST_DATABASE_URL: 'postgresql://tester:example@localhost:5432/nexo_test?schema=public',
  POSTGRES_DB: 'nexo',
};

beforeEach(() => {
  vi.resetAllMocks();
  driver.connect.mockResolvedValue();
  driver.end.mockResolvedValue();
});

async function expectUnsafe(changes) {
  await expect(prepareTestDatabase({ ...environment, ...changes })).rejects.toThrow();
  expect(driver.configuration).not.toHaveBeenCalled();
}

describe('Test database preparation', () => {
  it('creates a missing database and returns the validated migration URL', async () => {
    driver.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({});
    const result = await prepareTestDatabase({
      ...environment,
      TEST_DATABASE_URL: environment.TEST_DATABASE_URL.replace('nexo_test', 'nexo%5Ftest'),
    });
    expect(result).toMatchObject({ databaseName: 'nexo_test', databaseUrl: environment.TEST_DATABASE_URL, created: true });
    expect(new URL(driver.configuration.mock.calls[0][0].connectionString).pathname).toBe('/postgres');
    expect(driver.query).toHaveBeenNthCalledWith(1, 'SELECT 1 FROM pg_database WHERE datname = $1', ['nexo_test']);
    expect(driver.query).toHaveBeenNthCalledWith(2, 'CREATE DATABASE "nexo_test"');
    expect(driver.end).toHaveBeenCalledOnce();
  });

  it('preserves an existing database without issuing DDL', async () => {
    driver.query.mockResolvedValueOnce({ rows: [{ exists: 1 }] });
    await expect(prepareTestDatabase(environment)).resolves.toMatchObject({ created: false });
    expect(driver.query).toHaveBeenCalledTimes(1);
    expect(driver.end).toHaveBeenCalledOnce();
  });

  it('accepts concurrent creation without recreating the database', async () => {
    driver.query.mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(Object.assign(new Error('Already exists'), { code: '42P04' }));
    await expect(prepareTestDatabase(environment)).resolves.toMatchObject({ created: false });
    expect(driver.end).toHaveBeenCalledOnce();
  });

  it('propagates connection failures and closes the client', async () => {
    driver.connect.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(prepareTestDatabase(environment)).rejects.toThrow('Connection refused');
    expect(driver.query).not.toHaveBeenCalled();
    expect(driver.end).toHaveBeenCalledOnce();
  });

  it('propagates creation and permission failures and closes the client', async () => {
    const failure = Object.assign(new Error('Permission denied'), { code: '42501' });
    driver.query.mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(failure);
    await expect(prepareTestDatabase(environment)).rejects.toBe(failure);
    expect(driver.end).toHaveBeenCalledOnce();
  });

  it('rejects missing or invalid database URLs before connecting', async () => {
    await expectUnsafe({ DATABASE_URL: undefined });
    await expectUnsafe({ TEST_DATABASE_URL: undefined });
    await expectUnsafe({ TEST_DATABASE_URL: 'not-a-url' });
    await expectUnsafe({ TEST_DATABASE_URL: 'mysql://tester:example@localhost/nexo_test' });
  });

  it('rejects development database aliases regardless of credentials, host or schema', async () => {
    await expectUnsafe({ TEST_DATABASE_URL: environment.DATABASE_URL });
    await expectUnsafe({ DATABASE_URL: 'postgresql://other:example@127.0.0.1/nexo%5Ftest?schema=other' });
    await expectUnsafe({ POSTGRES_DB: 'nexo_test' });
  });

  it('rejects unsafe identifiers, non-test names and names PostgreSQL would truncate', async () => {
    for (const name of ['other', 'nexo%22%3B_test', 'x'.repeat(60) + '_test']) {
      await expectUnsafe({ TEST_DATABASE_URL: 'postgresql://tester:example@localhost/' + name });
    }
  });

  it('rejects connection-routing overrides in either database URL', async () => {
    for (const variable of ['DATABASE_URL', 'TEST_DATABASE_URL']) {
      for (const parameter of ['database=nexo', 'host=other']) {
        const separator = environment[variable].includes('?') ? '&' : '?';
        await expectUnsafe({ [variable]: environment[variable] + separator + parameter });
      }
    }
  });
});
