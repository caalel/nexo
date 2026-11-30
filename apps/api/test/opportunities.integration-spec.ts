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
    await request(app.getHttpServer())[method]('/opportunities').set('Origin', 'http://localhost:5173')
      .send({ title: 'Backend developer' })
      .expect(401);
  });

  it('creates an opportunity with only a title, server defaults and the session owner', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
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
      .post('/opportunities').set('Origin', 'http://localhost:5173')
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
        .post('/opportunities').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: '  Developer  ', url: value, company: value })
        .expect(201);

      expect(body).toMatchObject({ title: 'Developer', company: null, url: null });
    }
  });

  it('accepts duplicate titles and URLs with distinct generated IDs', async () => {
    const input = { title: 'Repeated role', url: 'http://example.com/jobs/123' };
    const first = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send(input)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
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
        .post('/opportunities').set('Origin', 'http://localhost:5173')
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
        .post('/opportunities').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Developer', url })
        .expect(400);
    }
  });

  it('rejects unknown fields, including ownership and server-managed fields', async () => {
    for (const field of ['extra', 'userId', 'id', 'archivedAt', 'archiveReason', 'createdAt', 'updatedAt']) {
      await request(app.getHttpServer())
        .post('/opportunities').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Developer', [field]: 'client-provided' })
        .expect(400);
    }
  });

  it('rejects a body that is not an object', async () => {
    await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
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

  it('requires authentication to archive an opportunity', async () => {
    await request(app.getHttpServer())
      .patch(`/opportunities/${randomUUID()}/archive`).set('Origin', 'http://localhost:5173')
      .send({})
      .expect(401);
  });

  it('archives an opportunity with a 500-character reason after trimming and returns its public fields', async () => {
    const archiveReason = 'a'.repeat(500);
    const created = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: 'Archive this role', company: 'Example', url: 'https://example.com/job' })
      .expect(201);
    const startedAt = Date.now();

    const { body } = await request(app.getHttpServer())
      .patch(`/opportunities/${created.body.id}/archive`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ archiveReason: `  ${archiveReason}  ` })
      .expect(200);

    expect(body).toEqual({
      ...created.body,
      archivedAt: expect.any(String),
      archiveReason,
      updatedAt: expect.any(String),
    });
    expect(Date.parse(body.archivedAt)).toBeGreaterThanOrEqual(startedAt);
    expect(Date.parse(body.archivedAt)).toBeLessThanOrEqual(Date.now());
    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: body.id } });
    expect(stored.archivedAt?.toISOString()).toBe(body.archivedAt);
    expect(stored.archiveReason).toBe(body.archiveReason);

    const list = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(list.body).toContainEqual(body);
  });

  it('archives with absent, null and blank reasons normalized to null', async () => {
    for (const archiveReason of [undefined, null, '', ' \t ']) {
      const created = await request(app.getHttpServer())
        .post('/opportunities').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'No archive reason' })
        .expect(201);

      const { body } = await request(app.getHttpServer())
        .patch(`/opportunities/${created.body.id}/archive`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ archiveReason })
        .expect(200);

      expect(body).toMatchObject({ id: created.body.id, archivedAt: expect.any(String), archiveReason: null });
    }
  });

  it('returns 404 for missing or another user opportunities without changing them', async () => {
    const otherOwner = await register();
    const created = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
      .set('Cookie', otherOwner.cookie)
      .send({ title: 'Private opportunity' })
      .expect(201);

    for (const id of [randomUUID(), created.body.id]) {
      await request(app.getHttpServer())
        .patch(`/opportunities/${id}/archive`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ archiveReason: 'Not the owner' })
        .expect(404);
    }

    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(stored.archivedAt).toBeNull();
    expect(stored.archiveReason).toBeNull();

    await request(app.getHttpServer())
      .patch(`/opportunities/${created.body.id}/archive`).set('Origin', 'http://localhost:5173')
      .set('Cookie', otherOwner.cookie)
      .send({})
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/opportunities/${created.body.id}/archive`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({})
      .expect(404);
  });

  it('rejects invalid reasons and unknown archive fields without updating the opportunity', async () => {
    const created = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: 'Validate archive input' })
      .expect(201);
    const invalidInputs = [
      [],
      ...[12, true, [], {}].map((archiveReason) => ({ archiveReason })),
      { archiveReason: 'a'.repeat(501) },
      { archiveReason: `  ${'a'.repeat(501)}  ` },
      ...['extra', 'userId', 'id', 'title', 'company', 'url', 'archivedAt', 'createdAt', 'updatedAt']
        .map((field) => ({ [field]: 'client-provided' })),
    ];

    for (const input of invalidInputs) {
      const { body } = await request(app.getHttpServer())
        .patch(`/opportunities/${created.body.id}/archive`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send(input)
        .expect(400);

      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: expect.any(String) });
    }

    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(stored.archivedAt).toBeNull();
    expect(stored.archiveReason).toBeNull();
  });

  it('allows only one archive even for concurrent requests and preserves the original archive on conflict', async () => {
    const created = await request(app.getHttpServer())
      .post('/opportunities').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: 'Archive only once' })
      .expect(201);
    const path = `/opportunities/${created.body.id}/archive`;

    const responses = await Promise.all(['First reason', 'Second reason'].map((archiveReason) =>
      request(app.getHttpServer()).patch(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ archiveReason }),
    ));

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const archived = responses.find((response) => response.status === 200)!.body;

    const conflict = await request(app.getHttpServer())
      .patch(path).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ archiveReason: 'Replacement reason' })
      .expect(409);

    expect(conflict.body).toMatchObject({ statusCode: 409, error: 'Conflict', message: expect.any(String) });
    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(stored.archivedAt?.toISOString()).toBe(archived.archivedAt);
    expect(stored.archiveReason).toBe(archived.archiveReason);
    expect(stored.updatedAt.toISOString()).toBe(archived.updatedAt);
  });
  it('requires authentication to reopen an opportunity', async () => {
    await request(app.getHttpServer())
      .patch(`/opportunities/${randomUUID()}/reopen`).set('Origin', 'http://localhost:5173')
      .expect(401);
  });

  it.each([null, 'Original reason'])('reopens an archived opportunity and clears archive data: %s', async (archiveReason) => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(),
        userId: owner.id,
        title: 'Reopen this role',
        company: 'Example',
        url: 'https://example.com/job',
        archivedAt: new Date(),
        archiveReason,
      },
    });

    const { body } = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}/reopen`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(body).toEqual({
      id: opportunity.id,
      title: opportunity.title,
      company: opportunity.company,
      url: opportunity.url,
      archivedAt: null,
      archiveReason: null,
      createdAt: opportunity.createdAt.toISOString(),
      updatedAt: expect.any(String),
    });
    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } });
    expect(stored.archivedAt).toBeNull();
    expect(stored.archiveReason).toBeNull();
    expect(stored.userId).toBe(owner.id);

    const list = await request(app.getHttpServer())
      .get('/opportunities')
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(list.body).toContainEqual(body);
  });

  it('returns 404 when reopening missing or another user opportunities without changing them', async () => {
    const otherOwner = await register();
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(),
        userId: otherOwner.id,
        title: 'Private archived role',
        archivedAt: new Date(),
        archiveReason: 'Private reason',
      },
    });

    for (const id of [randomUUID(), opportunity.id]) {
      const { body } = await request(app.getHttpServer())
        .patch(`/opportunities/${id}/reopen`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(404);

      expect(body).toMatchObject({ statusCode: 404, error: 'Not Found', message: expect.any(String) });
    }

    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).toEqual(opportunity);
  });

  it('allows only one concurrent reopen and returns 409 for an already open opportunity without changing it', async () => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(),
        userId: owner.id,
        title: 'Reopen only once',
        archivedAt: new Date(),
        archiveReason: 'Original reason',
      },
    });
    const path = `/opportunities/${opportunity.id}/reopen`;

    const responses = await Promise.all([0, 1].map(() =>
      request(app.getHttpServer()).patch(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie),
    ));

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const reopened = responses.find((response) => response.status === 200)!.body;
    expect(reopened).toMatchObject({ archivedAt: null, archiveReason: null });

    const conflict = await request(app.getHttpServer())
      .patch(path).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(409);

    expect(conflict.body).toMatchObject({ statusCode: 409, error: 'Conflict', message: expect.any(String) });
    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } });
    expect(stored.archivedAt).toBeNull();
    expect(stored.archiveReason).toBeNull();
    expect(stored.updatedAt.toISOString()).toBe(reopened.updatedAt);
  });

  it('requires authentication to delete an opportunity', async () => {
    await request(app.getHttpServer())
      .delete(`/opportunities/${randomUUID()}`).set('Origin', 'http://localhost:5173')
      .expect(401);
  });

  it.each([false, true])('permanently deletes an opportunity when archived is %s', async (archived) => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(),
        userId: owner.id,
        title: 'Delete this role',
        archivedAt: archived ? new Date() : null,
        archiveReason: archived ? 'No longer relevant' : null,
      },
    });
    const path = `/opportunities/${opportunity.id}`;

    const response = await request(app.getHttpServer())
      .delete(path).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(204);

    expect(response.text).toBe('');
    expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).toBeNull();

    await request(app.getHttpServer())
      .delete(path).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(404);
  });

  it('returns 404 for missing or another user opportunities without deleting them', async () => {
    const otherOwner = await register();
    const opportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: otherOwner.id, title: 'Private role' },
    });

    for (const id of [randomUUID(), opportunity.id]) {
      await request(app.getHttpServer())
        .delete(`/opportunities/${id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(404);
    }

    expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).toEqual(opportunity);
  });

  it('allows only one of two concurrent deletes', async () => {
    const opportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: owner.id, title: 'Delete only once' },
    });
    const path = `/opportunities/${opportunity.id}`;

    const responses = await Promise.all([0, 1].map(() =>
      request(app.getHttpServer()).delete(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie),
    ));

    expect(responses.map((response) => response.status).sort()).toEqual([204, 404]);
    expect(responses.find((response) => response.status === 204)?.text).toBe('');
    expect(await prisma.opportunity.findUnique({ where: { id: opportunity.id } })).toBeNull();
  });

  it('requires authentication to edit an opportunity', async () => {
    await request(app.getHttpServer())
      .patch(`/opportunities/${randomUUID()}`).set('Origin', 'http://localhost:5173')
      .send({ title: 'Updated role' })
      .expect(401);
  });

  it('updates only supplied fields and preserves omitted values', async () => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(), userId: owner.id, title: 'Original role',
        company: 'Original company', url: 'https://example.com/original',
      },
    });

    const { body } = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: '  Updated role  ' })
      .expect(200);

    expect(body).toEqual({
      id: opportunity.id,
      title: 'Updated role',
      company: opportunity.company,
      url: opportunity.url,
      archivedAt: null,
      archiveReason: null,
      createdAt: opportunity.createdAt.toISOString(),
      updatedAt: expect.any(String),
    });
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).userId).toBe(owner.id);

    const unchanged = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({})
      .expect(200);

    expect(unchanged.body).toMatchObject({
      id: opportunity.id, title: 'Updated role', company: opportunity.company, url: opportunity.url,
    });
  });

  it('updates all editable fields on an open opportunity', async () => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(), userId: owner.id, title: 'Old role',
        company: 'Old company', url: 'https://example.com/old',
      },
    });
    const prefix = 'https://example.com/';
    const url = prefix + 'a'.repeat(2048 - prefix.length);

    const { body } = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: `  ${'t'.repeat(200)}  `, company: `  ${'c'.repeat(200)}  `, url: `  ${url}  ` })
      .expect(200);

    expect(body).toMatchObject({
      id: opportunity.id,
      title: 't'.repeat(200),
      company: 'c'.repeat(200),
      url,
      archivedAt: null,
      archiveReason: null,
    });
  });

  it('returns 409 when editing an archived opportunity without changing or reopening it', async () => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(), userId: owner.id, title: 'Archived role',
        company: 'Original company', url: 'https://example.com/old',
        archivedAt: new Date(), archiveReason: 'Original reason',
      },
    });

    const { body } = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: 'Unauthorized change', company: null, url: null })
      .expect(409);

    expect(body).toMatchObject({ statusCode: 409, error: 'Conflict', message: expect.any(String) });
    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).toEqual(opportunity);
  });

  it('clears optional fields with null or blank values without changing the title', async () => {
    const opportunity = await prisma.opportunity.create({
      data: {
        id: randomUUID(), userId: owner.id, title: 'Keep this title',
        company: 'Original company', url: 'https://example.com/job',
      },
    });

    const first = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ company: ' \t ', url: null })
      .expect(200);

    expect(first.body).toMatchObject({ title: opportunity.title, company: null, url: null });

    const second = await request(app.getHttpServer())
      .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ company: null, url: ' \t ' })
      .expect(200);

    expect(second.body).toMatchObject({ title: opportunity.title, company: null, url: null });
  });

  it('rejects invalid edits and server-managed fields without changing the opportunity', async () => {
    const opportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: owner.id, title: 'Original role', company: 'Example' },
    });
    const invalidInputs = [
      [],
      ...[null, '', ' \t ', 'a'.repeat(201), 12, true, [], {}].map((title) => ({ title })),
      ...['a'.repeat(201), 12, true, [], {}].map((company) => ({ company })),
      ...[12, true, [], {}, '/jobs/123', 'ftp://example.com', `https://example.com/${'a'.repeat(2048)}`]
        .map((url) => ({ url })),
      ...['extra', 'id', 'userId', 'archivedAt', 'archiveReason', 'createdAt', 'updatedAt']
        .map((field) => ({ [field]: 'client-provided' })),
    ];

    for (const input of invalidInputs) {
      const { body } = await request(app.getHttpServer())
        .patch(`/opportunities/${opportunity.id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send(input)
        .expect(400);

      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: expect.any(String) });
    }

    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).toEqual(opportunity);
  });

  it('returns 404 for missing or another user opportunities without changing them', async () => {
    const otherOwner = await register();
    const opportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: otherOwner.id, title: 'Private role' },
    });
    const archivedOpportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: otherOwner.id, title: 'Private archived role', archivedAt: new Date() },
    });

    for (const id of [randomUUID(), opportunity.id, archivedOpportunity.id]) {
      await request(app.getHttpServer())
        .patch(`/opportunities/${id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Unauthorized edit' })
        .expect(404);
    }

    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).toEqual(opportunity);
    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: archivedOpportunity.id } })).toEqual(archivedOpportunity);
  });

  it('keeps archive and edit results consistent when requests race', async () => {
    const opportunity = await prisma.opportunity.create({
      data: { id: randomUUID(), userId: owner.id, title: 'Original role' },
    });
    const path = `/opportunities/${opportunity.id}`;

    const [edited, archived] = await Promise.all([
      request(app.getHttpServer()).patch(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ title: 'Edited role' }),
      request(app.getHttpServer()).patch(`${path}/archive`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ archiveReason: 'Filled' }),
    ]);

    expect(archived.status).toBe(200);
    expect([200, 409]).toContain(edited.status);
    const stored = await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } });
    expect(stored.title).toBe(edited.status === 200 ? 'Edited role' : 'Original role');
    expect(stored.archivedAt).not.toBeNull();
    expect(stored.archiveReason).toBe('Filled');

    await request(app.getHttpServer())
      .patch(path).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: 'Late edit' })
      .expect(409);

    expect(await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).toEqual(stored);
  });
});
