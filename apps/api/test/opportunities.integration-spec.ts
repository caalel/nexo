import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Opportunities (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  const userIds: string[] = [];
  const origin = 'http://localhost:5173';

  async function register() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', origin)
      .send({ name: 'Opportunities Test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' });
    if (response.body.user?.id) {
      userIds.push(response.body.user.id);
    }
    expect(response.status).toBe(200);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies).toBeInstanceOf(Array);
    expect(cookies.length).toBeGreaterThan(0);
    return {
      id: response.body.user.id as string,
      cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
    };
  }

  beforeAll(async () => {
    loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
    const { getTestDatabaseConfiguration } = await import(new URL('../scripts/test-database.mjs', import.meta.url).href);
    process.env.DATABASE_URL = getTestDatabaseConfiguration(process.env).databaseUrl;
    app = await NestFactory.create(AppModule, { bodyParser: false, logger: false, abortOnError: false });
    await app.init();
    prisma = app.get(PrismaService);
    owner = await register();
  });

  afterAll(async () => {
    try {
      if (userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      await app?.close();
    }
  });

  it.each(['get', 'post'] as const)('requires authentication for %s /opportunities', async (method) => {
    await request(app.getHttpServer())[method]('/opportunities')
      .send({ title: 'Backend developer' })
      .expect(401);
  });

  it('creates an opportunity with only a title, server defaults and the session owner', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/opportunities')
      .set('Cookie', owner.cookie)
      .send({ title: 'Backend developer' })
      .expect(201);

    expect(body).toEqual({
      id: expect.any(String),
      title: 'Backend developer',
      company: null,
      url: null,
      archivedAt: null,
      archiveReason: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: body.id } })).userId).toBe(owner.id);
  });

  it('trims all fields and accepts their maximum lengths after trimming', async () => {
    const title = 'a'.repeat(200);
    const company = 'c'.repeat(200);
    const prefix = 'https://example.com/';
    const url = prefix + 'a'.repeat(2048 - prefix.length);

    const { body } = await request(app.getHttpServer())
      .post('/opportunities')
      .set('Cookie', owner.cookie)
      .send({ title: `  ${title}  `, company: `  ${company}  `, url: `  ${url}  ` })
      .expect(201);

    expect(body).toMatchObject({ title, company, url });

    const list = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(list.body).toContainEqual(body);
  });

  it('stores absent, null and blank optional fields as null', async () => {
    for (const value of [undefined, null, '', ' \t ']) {
      const { body } = await request(app.getHttpServer())
        .post('/opportunities')
        .set('Cookie', owner.cookie)
        .send({ title: '  Developer  ', url: value, company: value })
        .expect(201);

      expect(body).toMatchObject({ title: 'Developer', company: null, url: null });
    }
  });

  it('accepts duplicate titles and URLs with distinct generated IDs', async () => {
    const input = { title: 'Repeated role', url: 'http://example.com/jobs/123' };
    const first = await request(app.getHttpServer())
      .post('/opportunities')
      .set('Cookie', owner.cookie)
      .send(input)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/opportunities')
      .set('Cookie', owner.cookie)
      .send(input)
      .expect(201);

    expect(second.body).toMatchObject(input);
    expect(second.body.id).not.toBe(first.body.id);
  });

  it('rejects invalid titles and companies with the Nest error format', async () => {
    const invalidInputs = [
      ...[undefined, null, '', ' \t ', 'a'.repeat(201), 12, true, [], {}].map((title) => ({ title })),
      ...['a'.repeat(201), 12, true, [], {}].map((company) => ({ title: 'Developer', company })),
    ];

    for (const input of invalidInputs) {
      const { body } = await request(app.getHttpServer())
        .post('/opportunities')
        .set('Cookie', owner.cookie)
        .send(input)
        .expect(400);

      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: expect.any(String) });
    }
  });

  it('rejects invalid URL types, relative URLs, non-HTTP protocols and oversized URLs', async () => {
    for (const url of [
      12, true, [], {},
      '/jobs/123',
      '//example.com',
      'https:example.com',
      'ftp://example.com',
      'https://',
      'http://exa mple.com',
      `https://example.com/${'a'.repeat(2048)}`,
    ]) {
      await request(app.getHttpServer())
        .post('/opportunities')
        .set('Cookie', owner.cookie)
        .send({ title: 'Developer', url })
        .expect(400);
    }
  });

  it('rejects unknown fields, including ownership and server-managed fields', async () => {
    for (const field of ['extra', 'userId', 'id', 'archivedAt', 'archiveReason', 'createdAt', 'updatedAt']) {
      await request(app.getHttpServer())
        .post('/opportunities')
        .set('Cookie', owner.cookie)
        .send({ title: 'Developer', [field]: 'client-provided' })
        .expect(400);
    }
  });

  it('rejects a body that is not an object', async () => {
    await request(app.getHttpServer())
      .post('/opportunities')
      .set('Cookie', owner.cookie)
      .send([])
      .expect(400);
  });

  it('returns an empty array for a user without opportunities', async () => {
    const emptyOwner = await register();

    const { body } = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', emptyOwner.cookie)
      .expect(200);

    expect(body).toEqual([]);
  });

  it('lists only the session owner records, including archived ones, ordered by creation and ID descending', async () => {
    const firstOwner = await register();
    const otherOwner = await register();
    const suffix = randomUUID().replaceAll('-', '');
    const newest = new Date('2026-01-02T00:00:00Z');
    const oldest = new Date('2026-01-01T00:00:00Z');
    await prisma.opportunity.createMany({
      data: [
        { id: `a${suffix}`, userId: firstOwner.id, title: 'Open', createdAt: newest },
        { id: `z${suffix}`, userId: firstOwner.id, title: 'Archived', createdAt: newest, archivedAt: newest, archiveReason: 'Filled' },
        { id: `m${suffix}`, userId: firstOwner.id, title: 'Older', createdAt: oldest },
        { id: `x${suffix}`, userId: otherOwner.id, title: 'Private', createdAt: newest },
      ],
    });

    const first = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', firstOwner.cookie)
      .expect(200);
    const other = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', otherOwner.cookie)
      .expect(200);

    expect(first.body.map((row: { id: string }) => row.id)).toEqual([`z${suffix}`, `a${suffix}`, `m${suffix}`]);
    expect(first.body[0]).toMatchObject({ archivedAt: newest.toISOString(), archiveReason: 'Filled' });
    expect(other.body.map((row: { id: string }) => row.id)).toEqual([`x${suffix}`]);
    for (const row of [...first.body, ...other.body]) {
      expect(Object.keys(row).sort()).toEqual(['archiveReason', 'archivedAt', 'company', 'createdAt', 'id', 'title', 'updatedAt', 'url']);
      expect(row.company).toBeNull();
    }
  });

  it('rejects query parameters rather than accepting filters or client ownership', async () => {
    for (const query of [{ status: 'open' }, { userId: owner.id }, { page: '1' }]) {
      await request(app.getHttpServer())
        .get('/opportunities')
        .set('Cookie', owner.cookie)
        .query(query)
        .expect(400);
    }
  });
});
