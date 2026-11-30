import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import { ApplicationsService } from '../src/applications/applications.service.js';
import { AppModule } from '../src/app.module.js';
import { formatCalendarDate, parseTimeZone } from '../src/applications/application-date.js';
import type { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Applications (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  const userIds: string[] = [];
  const appliedAt = '2020-02-29';
  const timeZone = 'America/Sao_Paulo';

  async function register() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Applications Test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' });

    expect(response.status).toBe(200);
    userIds.push(response.body.user.id);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    return {
      id: response.body.user.id as string,
      cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
    };
  }

  async function expectBadRequest(input: object) {
    const { body } = await request(app.getHttpServer())
      .post('/applications').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send(input)
      .expect(400);

    expect(body).toMatchObject({
      statusCode: 400,
      error: 'Bad Request',
      message: expect.any(String),
    });
  }

  async function createStoredApplication(userId: string = owner.id, date = '2020-01-01', zone = timeZone) {
    return prisma.application.create({
      data: { id: randomUUID(), userId, title: 'Original role', company: 'Original company', url: 'https://example.com/original', appliedAt: new Date(`${date}T00:00:00.000Z`), timeZone: zone },
    });
  }

  async function expectInvalidEdit(id: string, input: object) {
    const { body } = await request(app.getHttpServer())
      .patch(`/applications/${id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send(input)
      .expect(400);

    expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: expect.any(String) });
  }

  async function withWaitingRequest(
    id: string,
    prepare: (tx: Prisma.TransactionClient) => Promise<unknown>,
    start: () => request.Test,
  ) {
    let httpRequest: request.Test | undefined;
    let pending: Promise<request.Response> | undefined;
    let barrier: Date | undefined;
    let settled = false;

    try {
      await prisma.$transaction(async (tx) => {
        const [{ pid }] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
        await tx.$queryRaw`SELECT id FROM application WHERE id = ${id} FOR UPDATE`;
        await prepare(tx);
        httpRequest = start().timeout({ deadline: 6000 });
        pending = httpRequest.then((response) => {
          settled = true;
          return response;
        }, (error: unknown) => {
          settled = true;
          throw error;
        });
        // Observe early rejections while the transaction is checking the lock.
        void pending.catch(() => {});

        const deadline = performance.now() + 4000;
        let waiting = false;
        while (!waiting && !settled && performance.now() < deadline) {
          const [row] = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
            SELECT EXISTS (SELECT 1 FROM pg_stat_activity
              WHERE ${pid} = ANY(pg_blocking_pids(pid)) AND query LIKE '%FOR UPDATE%') AS waiting
          `;
          waiting = row.waiting;
          if (!waiting) {
            await delay(15);
          }
        }
        if (settled) {
          await pending;
        }

        expect(waiting).toBe(true);
        expect(settled).toBe(false);
        // Advance beyond the waiter's transaction start at database millisecond precision.
        const [row] = await tx.$queryRaw<Array<{ barrier: Date }>>`
          SELECT (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3) AS barrier
        `;
        barrier = row.barrier;
        let clock = barrier;
        const clockDeadline = performance.now() + 1000;
        while (clock.getTime() <= barrier.getTime() && performance.now() < clockDeadline) {
          await delay(15);
          const [tick] = await tx.$queryRaw<Array<{ clock: Date }>>`
            SELECT (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3) AS clock
          `;
          clock = tick.clock;
        }
        expect(clock.getTime()).toBeGreaterThan(barrier.getTime());
      }, { timeout: 10000 });
      return { response: await pending!, barrier: barrier! };
    } finally {
      // The transaction has finished; cancel unfinished HTTP work and preserve its original failure.
      if (!settled) {
        httpRequest?.abort();
      }
      await pending?.catch(() => {});
    }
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

  it('requires authentication', async () => {
    await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173').send({ title: 'Role', appliedAt, timeZone }).expect(401);
  });

  it('creates an application for the session owner without initial activity', async () => {
    const { body } = await request(app.getHttpServer())
      .post('/applications').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: '  Developer  ', company: '  Nexo  ', url: '  https://example.com/job  ', appliedAt, timeZone })
      .expect(201);

    expect(body).toEqual({
      id: expect.any(String),
      title: 'Developer',
      company: 'Nexo',
      url: 'https://example.com/job',
      appliedAt,
      timeZone,
      status: 'AWAITING_RESPONSE',
      resumeId: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: body.id } });
    expect(stored.userId).toBe(owner.id);
    expect(stored.timeZone).toBe(timeZone);
    expect(stored.lastEventSequence).toBe(0);
    expect(stored.lastEventAt).toBeNull();
    expect(stored.appliedAt.toISOString()).toBe('2020-02-29T00:00:00.000Z');
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: body.id } })).toBe(0);
    expect(await prisma.applicationNote.count({ where: { applicationId: body.id } })).toBe(0);
  });

  it('accepts maximum trimmed lengths and normalizes optional blanks', async () => {
    const title = 't'.repeat(200);
    const company = 'c'.repeat(200);
    const prefix = 'https://example.com/';
    const url = prefix + 'a'.repeat(2048 - prefix.length);

    const complete = await request(app.getHttpServer())
      .post('/applications').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .send({ title: `  ${title}  `, company: `  ${company}  `, url: `  ${url}  `, appliedAt, timeZone })
      .expect(201);
    expect(complete.body).toMatchObject({ title, company, url });

    for (const value of [undefined, null, '', ' \t ']) {
      const { body } = await request(app.getHttpServer())
        .post('/applications').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
        .send({ title: 'Role', company: value, url: value, appliedAt, timeZone })
        .expect(201);
      expect(body).toMatchObject({ company: null, url: null });
    }
  });

  it('rejects malformed bodies and invalid titles', async () => {
    await expectBadRequest({});
    await expectBadRequest([]);

    const invalidTitles = [undefined, null, '', ' \t ', 't'.repeat(201), 12, true, [], {}];
    for (const title of invalidTitles) {
      await expectBadRequest({ title, appliedAt, timeZone });
    }
  });

  it('rejects invalid companies and URLs', async () => {
    const invalidCompanies = ['c'.repeat(201), 12, true, [], {}];
    for (const company of invalidCompanies) {
      await expectBadRequest({ title: 'Role', company, appliedAt, timeZone });
    }

    // A scheme without // is not an absolute URL for this endpoint.
    const invalidUrls = [
      12, true, [], {},
      '/jobs', '//example.com', 'https:example.com',
      'ftp://example.com', 'https://',
      `https://example.com/${'a'.repeat(2048)}`,
    ];
    for (const url of invalidUrls) {
      await expectBadRequest({ title: 'Role', url, appliedAt, timeZone });
    }
  });

  it('rejects missing, malformed, nonexistent and future application dates', async () => {
    // Include calendar-shaped but nonexistent dates such as February 30.
    const invalidDates = [
      undefined, null, '', 123, 'not-a-date', '2020-2-29',
      '0000-01-01', '2020-02-30', '2021-02-29',
      '2020-13-01', '2020-00-01', '2020-01-00', '2999-01-01',
    ];
    for (const date of invalidDates) {
      await expectBadRequest({ title: 'Role', appliedAt: date, timeZone });
    }
  });

  it('rejects unknown and server-managed fields', async () => {
    const forbiddenFields = ['extra', 'id', 'userId', 'status', 'createdAt', 'updatedAt'];
    for (const field of forbiddenFields) {
      await expectBadRequest({ title: 'Role', appliedAt, timeZone, [field]: 'client' });
    }
  });

  it('requires a valid IANA time zone', async () => {
    for (const validTimeZone of ['America/Sao_Paulo', 'Asia/Tokyo', 'UTC', 'US/Eastern']) {
      const response = await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send({ title: 'Role', appliedAt, timeZone: validTimeZone }).expect(201);
      expect(response.body.timeZone).toBe(validTimeZone);
    }

    for (const invalidTimeZone of [undefined, null, '', ' ', 'Mars/Olympus_Mons', '+03:00', '-05:00', '+0300', '+03', 123, {}, []]) {
      await expectBadRequest({ title: 'Role', appliedAt, timeZone: invalidTimeZone });
    }
  });

  it('uses the supplied time zone to accept today and reject tomorrow near midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2020-01-01T00:30:00.000Z'));

    try {
      // At this instant it is December 31 in Los Angeles and January 1 in Tokyo.
      const losAngelesToday = await request(app.getHttpServer())
        .post('/applications').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Role', appliedAt: '2019-12-31', timeZone: 'America/Los_Angeles' })
        .expect(201);
      expect(losAngelesToday.body.appliedAt).toBe('2019-12-31');

      await expectBadRequest({ title: 'Role', appliedAt: '2020-01-01', timeZone: 'America/Los_Angeles' });

      const tokyoToday = await request(app.getHttpServer())
        .post('/applications').set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Role', appliedAt: '2020-01-01', timeZone: 'Asia/Tokyo' })
        .expect(201);
      expect(tokyoToday.body.appliedAt).toBe('2020-01-01');

      await expectBadRequest({ title: 'Role', appliedAt: '2020-01-02', timeZone: 'Asia/Tokyo' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces different history statuses in PostgreSQL', async () => {
    const application = await prisma.application.create({
      data: { id: randomUUID(), userId: owner.id, title: 'Role', appliedAt: new Date('2020-02-29T00:00:00.000Z'), timeZone, status: 'AWAITING_RESPONSE' },
    });

    await expect(prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: application.id, sequence: 1,
        fromStatus: 'AWAITING_RESPONSE', toStatus: 'AWAITING_RESPONSE' },
    })).rejects.toThrow();
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(0);
  });

  it.each(['/applications', `/applications/${randomUUID()}`])('requires authentication for GET %s', async (path) => {
    await request(app.getHttpServer()).get(path).expect(401);
  });

  it('returns an empty list when the user has no applications', async () => {
    const otherUser = await register();

    const { body } = await request(app.getHttpServer())
      .get('/applications')
      .set('Cookie', otherUser.cookie)
      .expect(200);

    expect(body).toEqual([]);
  });

  it('lists only the owner applications by applied date, creation time and ID descending', async () => {
    const listOwner = await register();
    const otherUser = await register();
    const suffix = randomUUID();
    expect(await prisma.application.count({ where: { userId: listOwner.id } })).toBe(0);

    await Promise.all([
      { id: `older-${suffix}`, appliedAt: '2020-01-01', createdAt: '2024-01-05T00:00:00.000Z' },
      { id: `newest-${suffix}`, appliedAt: '2020-03-01', createdAt: '2023-01-01T00:00:00.000Z' },
      { id: `middle-a-${suffix}`, appliedAt: '2020-02-29', createdAt: '2024-01-02T00:00:00.000Z' },
      { id: `middle-z-${suffix}`, appliedAt: '2020-02-29', createdAt: '2024-01-02T00:00:00.000Z' },
      { id: `middle-earlier-${suffix}`, appliedAt: '2020-02-29', createdAt: '2024-01-01T00:00:00.000Z' },
    ].map(({ id, appliedAt: date, createdAt }) => prisma.application.create({
      data: {
        id,
        userId: listOwner.id,
        title: id,
        appliedAt: new Date(`${date}T00:00:00.000Z`),
        timeZone,
        createdAt: new Date(createdAt),
      },
    })));
    const foreign = await prisma.application.create({
      data: { id: randomUUID(), userId: otherUser.id, title: 'Private', appliedAt: new Date('2020-04-01T00:00:00.000Z'), timeZone },
    });

    const { body } = await request(app.getHttpServer())
      .get('/applications')
      .set('Cookie', listOwner.cookie)
      .expect(200);

    const listedIds = body.map((application: { id: string }) => application.id);
    expect(listedIds).toEqual([
      `newest-${suffix}`,
      `middle-z-${suffix}`,
      `middle-a-${suffix}`,
      `middle-earlier-${suffix}`,
      `older-${suffix}`,
    ]);
    expect(listedIds).not.toContain(foreign.id);
    expect(body.find((application: { id: string }) => application.id === `middle-a-${suffix}`)).toMatchObject({
      appliedAt: '2020-02-29',
      status: 'AWAITING_RESPONSE',
    });
    expect(body.every((application: object) => !Object.hasOwn(application, 'userId'))).toBe(true);

    const otherList = await request(app.getHttpServer())
      .get('/applications')
      .set('Cookie', otherUser.cookie)
      .expect(200);
    expect(otherList.body.map((application: { id: string }) => application.id)).toEqual([foreign.id]);
  });

  it('rejects query parameters on the list endpoint', async () => {
    await request(app.getHttpServer())
      .get('/applications?userId=another-user')
      .set('Cookie', owner.cookie)
      .expect(400);
  });

  it('returns one owner application by ID with a calendar date and no userId', async () => {
    const application = await prisma.application.create({
      data: {
        id: randomUUID(),
        userId: owner.id,
        title: 'Private role',
        company: 'Example',
        url: 'https://example.com/job',
        appliedAt: new Date('2020-02-29T00:00:00.000Z'),
        timeZone,
      },
    });

    const { body } = await request(app.getHttpServer())
      .get(`/applications/${application.id}`)
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(body).toEqual({
      id: application.id,
      title: application.title,
      company: application.company,
      url: application.url,
      appliedAt: '2020-02-29',
      timeZone,
      status: application.status,
      resumeId: null,
      createdAt: application.createdAt.toISOString(),
      updatedAt: application.updatedAt.toISOString(),
    });
  });

  it('returns the same 404 for missing and another user applications', async () => {
    const otherUser = await register();
    const foreign = await prisma.application.create({
      data: { id: randomUUID(), userId: otherUser.id, title: 'Private', appliedAt: new Date('2020-01-01T00:00:00.000Z'), timeZone },
    });

    for (const id of [randomUUID(), foreign.id]) {
      const { body } = await request(app.getHttpServer())
        .get(`/applications/${id}`)
        .set('Cookie', owner.cookie)
        .expect(404);

      expect(body).toEqual({
        message: 'Application not found',
        error: 'Not Found',
        statusCode: 404,
      });
    }
  });

  it.each(['patch', 'delete'] as const)('requires authentication for %s /applications/:id', async (method) => {
    await request(app.getHttpServer())[method](`/applications/${randomUUID()}`).set('Origin', 'http://localhost:5173')
      .send({ title: 'Updated role' })
      .expect(401);
  });

  it('updates one field without changing omitted fields', async () => {
    const original = await createStoredApplication();

    const { body } = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: '  Updated role  ' })
      .expect(200);

    expect(body).toEqual({
      id: original.id,
      title: 'Updated role',
      company: original.company,
      url: original.url,
      appliedAt: '2020-01-01',
      timeZone,
      status: original.status,
      resumeId: null,
      createdAt: original.createdAt.toISOString(),
      updatedAt: expect.any(String),
    });
    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).userId).toBe(owner.id);
  });

  it('trims company and URL when each is updated alone', async () => {
    const original = await createStoredApplication();

    const company = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ company: '  New company  ' })
      .expect(200);
    expect(company.body).toMatchObject({
      title: original.title,
      company: 'New company',
      url: original.url,
      appliedAt: '2020-01-01',
    });

    const url = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ url: '  https://example.com/new  ' })
      .expect(200);
    expect(url.body).toMatchObject({
      title: original.title,
      company: 'New company',
      url: 'https://example.com/new',
      appliedAt: '2020-01-01',
    });
  });

  it('updates multiple fields and normalizes optional blanks to null', async () => {
    const original = await createStoredApplication();

    const { body } = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ title: '  New title  ', company: ' \t ', url: null, appliedAt: '2020-02-29' })
      .expect(200);

    expect(body).toMatchObject({
      id: original.id,
      title: 'New title',
      company: null,
      url: null,
      appliedAt: '2020-02-29',
      status: original.status,
      createdAt: original.createdAt.toISOString(),
    });
    expect(body).not.toHaveProperty('userId');
    expect(body.timeZone).toBe(timeZone);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: original.id } });
    expect(stored.appliedAt.toISOString()).toBe('2020-02-29T00:00:00.000Z');

    const cleared = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ company: null, url: ' \t ' })
      .expect(200);
    expect(cleared.body).toMatchObject({ company: null, url: null, title: 'New title' });
  });

  it('rejects empty edits and server-managed fields without changing the application', async () => {
    const original = await createStoredApplication();

    for (const input of [{}, [], { timeZone }, { title: 'Updated', timeZone }]) {
      await expectInvalidEdit(original.id, input);
    }
    for (const field of ['id', 'userId', 'status', 'createdAt', 'updatedAt', 'extra']) {
      await expectInvalidEdit(original.id, { [field]: 'client' });
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
  });

  it('rejects invalid title, company and URL edits', async () => {
    const original = await createStoredApplication();

    for (const title of [null, '', ' \t ', 'x'.repeat(201), 12, true, [], {}]) {
      await expectInvalidEdit(original.id, { title });
    }
    for (const company of ['x'.repeat(201), 12, true, [], {}]) {
      await expectInvalidEdit(original.id, { company });
    }
    for (const url of [12, true, [], {}, '/job', 'ftp://example.com', `https://example.com/${'x'.repeat(2048)}`]) {
      await expectInvalidEdit(original.id, { url });
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
  });

  it('rejects invalid applied dates and client-supplied time zones', async () => {
    const original = await createStoredApplication();

    for (const date of [null, '', '2020-02-30', '2999-01-01']) {
      await expectInvalidEdit(original.id, { appliedAt: date });
    }
    await expectInvalidEdit(original.id, { appliedAt: '2020-02-29', timeZone: 'UTC' });

    expect(await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
  });

  it('checks a changed date against today in the stored time zone near midnight', async () => {
    const original = await createStoredApplication(owner.id, '2019-12-30', 'America/Los_Angeles');
    const tokyoApplication = await createStoredApplication(owner.id, '2019-12-30', 'Asia/Tokyo');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2020-01-01T00:30:00.000Z'));

    try {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ appliedAt: '2019-12-31' })
        .expect(200);

      await request(app.getHttpServer())
        .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ appliedAt: '2020-01-01' })
        .expect(400);

      const tokyo = await request(app.getHttpServer())
        .patch(`/applications/${tokyoApplication.id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ appliedAt: '2020-01-01' })
        .expect(200);
      expect(tokyo.body.appliedAt).toBe('2020-01-01');
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns the same 404 for missing and another user edits without modifying records', async () => {
    const otherUser = await register();
    const foreign = await createStoredApplication(otherUser.id);

    for (const id of [randomUUID(), foreign.id]) {
      await request(app.getHttpServer())
        .patch(`/applications/${id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ title: 'Unauthorized' })
        .expect(404);
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreign);
  });

  it('requires authentication and rejects missing or foreign applications for status changes', async () => {
    const otherUser = await register();
    const foreign = await createStoredApplication(otherUser.id);

    await request(app.getHttpServer())
      .patch(`/applications/${foreign.id}/status`).set('Origin', 'http://localhost:5173')
      .send({ status: 'IN_PROGRESS' })
      .expect(401);

    for (const id of [randomUUID(), foreign.id]) {
      await request(app.getHttpServer())
        .patch(`/applications/${id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status: 'IN_PROGRESS' })
        .expect(404);
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreign);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: foreign.id } })).toBe(0);
  });

  it('rejects malformed status bodies and the current status without writing history', async () => {
    const original = await createStoredApplication();

    for (const body of [{}, [], { status: null }, { status: 'UNKNOWN' }, { status: 'in_progress' },
      { status: 1 }, { status: 'IN_PROGRESS', fromStatus: 'REJECTED' },
      { status: 'IN_PROGRESS', createdAt: '2020-01-01' }]) {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send(body)
        .expect(400);
    }

    await request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'AWAITING_RESPONSE' })
      .expect(400);

    expect(await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).toEqual(original);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(0);
  });

  it('records each transition and allows every status including reopening', async () => {
    const original = await createStoredApplication();
    const sequence = ['IN_PROGRESS', 'OFFER_RECEIVED', 'HIRED', 'REJECTED', 'WITHDRAWN',
      'NO_RESPONSE', 'AWAITING_RESPONSE'] as const;
    let previousStatus = original.status;

    for (const status of sequence) {
      const { body } = await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status })
        .expect(200);

      expect(body).toMatchObject({ id: original.id, status, appliedAt: '2020-01-01' });
      expect(body).not.toHaveProperty('userId');
      previousStatus = status;
    }

    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: original.id },
    });
    expect(history).toHaveLength(sequence.length);
    expect(history).toEqual(expect.arrayContaining(sequence.map((status, index) => expect.objectContaining({
      applicationId: original.id,
      fromStatus: index === 0 ? original.status : sequence[index - 1],
      toStatus: status,
      createdAt: expect.any(Date),
    }))));
    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status).toBe(previousStatus);
  });

  it('serializes concurrent status changes without duplicate transitions', async () => {
    const original = await createStoredApplication();

    const responses = await Promise.all(Array.from({ length: 2 }, () => request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'IN_PROGRESS' })));

    expect(responses.map((response) => response.status).sort()).toEqual([200, 400]);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status).toBe('IN_PROGRESS');
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: original.id } }))
      .toMatchObject([{ fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' }]);
  });

  it('uses the committed status as fromStatus for a concurrent second change', async () => {
    const original = await createStoredApplication();

    const requested = ['IN_PROGRESS', 'REJECTED'];
    const responses = await Promise.all(requested.map((status) => request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status })));

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses.map((response) => response.body.status)).toEqual(requested);
    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: original.id }, orderBy: { sequence: 'asc' },
    });
    expect(history).toHaveLength(2);
    const first = history.find((event) => event.fromStatus === 'AWAITING_RESPONSE');
    const second = history.find((event) => event.fromStatus === first?.toStatus);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first?.sequence).toBe(1);
    expect(second?.sequence).toBe(2);
    expect(history.map((event) => event.toStatus).sort()).toEqual([...requested].sort());
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: original.id } });
    expect(stored.status).toBe(second?.toStatus);
    expect(stored.lastEventSequence).toBe(2);
    expect(stored.lastEventAt).toEqual(second?.createdAt);
  });

  it('rolls back the status update when the history insert fails', async () => {
    const original = await createStoredApplication();
    const constraint = `application_history_failure_${randomUUID().replaceAll('-', '')}`;
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "application_status_history" ADD CONSTRAINT "${constraint}" CHECK ("applicationId" <> '${original.id}')`,
    );

    try {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status: 'IN_PROGRESS' })
        .expect(500);

      expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status)
        .toBe('AWAITING_RESPONSE');
      expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(0);
      const stored = await prisma.application.findUniqueOrThrow({ where: { id: original.id } });
      expect(stored.lastEventSequence).toBe(0);
      expect(stored.lastEventAt).toBeNull();
    } finally {
      await prisma.$executeRawUnsafe(`ALTER TABLE "application_status_history" DROP CONSTRAINT "${constraint}"`);
    }
  });

  it('never reuses a status sequence after undo', async () => {
    const original = await createStoredApplication();

    for (const status of ['IN_PROGRESS', 'OFFER_RECEIVED'] as const) {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status })
        .expect(200);
    }

    const beforeUndo = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: original.id }, orderBy: { sequence: 'asc' },
    });
    expect(beforeUndo.map((change) => change.sequence)).toEqual([1, 2]);

    const undone = await request(app.getHttpServer())
      .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(undone.body).toMatchObject({ id: original.id, status: 'IN_PROGRESS', appliedAt: '2020-01-01' });
    expect(undone.body).not.toHaveProperty('userId');
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: original.id } }))
      .toMatchObject([{ id: beforeUndo[0].id, sequence: 1 }]);

    await request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'REJECTED' })
      .expect(200);

    const afterNewChange = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: original.id }, orderBy: { sequence: 'asc' },
    });
    expect(afterNewChange.map((change) => [change.sequence, change.fromStatus, change.toStatus]))
      .toEqual([[1, 'AWAITING_RESPONSE', 'IN_PROGRESS'], [3, 'IN_PROGRESS', 'REJECTED']]);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).lastEventSequence).toBe(3);
  });

  it('rejects duplicate sequence positions for one application in PostgreSQL', async () => {
    const original = await createStoredApplication();
    await request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);

    await expect(prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 1,
        fromStatus: 'IN_PROGRESS', toStatus: 'OFFER_RECEIVED' },
    })).rejects.toThrow();

    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(1);
  });

  it('undoes successive changes until the initial status and keeps the application', async () => {
    const original = await createStoredApplication();

    for (const status of ['IN_PROGRESS', 'HIRED', 'AWAITING_RESPONSE'] as const) {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status })
        .expect(200);
    }

    for (const [index, status] of ['HIRED', 'IN_PROGRESS', 'AWAITING_RESPONSE'].entries()) {
      const { body } = await request(app.getHttpServer())
        .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(200);
      expect(body.status).toBe(status);
      expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(2 - index);
    }

    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status)
      .toBe('AWAITING_RESPONSE');
    await request(app.getHttpServer())
      .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(400);
  });

  it('requires authentication and returns 404 for missing or foreign undo targets', async () => {
    const otherUser = await register();
    const foreign = await createStoredApplication(otherUser.id);
    await request(app.getHttpServer())
      .patch(`/applications/${foreign.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', otherUser.cookie)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);
    const foreignBeforeUndo = await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } });
    const historyBeforeUndo = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: foreign.id },
    });

    await request(app.getHttpServer())
      .post(`/applications/${foreign.id}/status/undo`).set('Origin', 'http://localhost:5173')
      .expect(401);
    for (const id of [randomUUID(), foreign.id]) {
      await request(app.getHttpServer())
        .post(`/applications/${id}/status/undo`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(404);
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreignBeforeUndo);
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: foreign.id } }))
      .toEqual(historyBeforeUndo);
  });

  it('uses sequence for undo when status changes share a timestamp', async () => {
    const original = await createStoredApplication();
    const sharedTime = new Date('2020-01-02T12:00:00.000Z');
    await prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 1, fromStatus: 'AWAITING_RESPONSE',
        toStatus: 'IN_PROGRESS', createdAt: sharedTime },
    });
    await prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 2, fromStatus: 'IN_PROGRESS',
        toStatus: 'OFFER_RECEIVED', createdAt: sharedTime },
    });
    await prisma.application.update({
      where: { id: original.id },
      data: { status: 'OFFER_RECEIVED', lastEventSequence: 2, lastEventAt: sharedTime },
    });

    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: original.id }, orderBy: { sequence: 'asc' },
    });
    expect(history.map((change) => change.createdAt.toISOString()))
      .toEqual([sharedTime.toISOString(), sharedTime.toISOString()]);
    expect(history.map((change) => change.sequence)).toEqual([1, 2]);

    const { body } = await request(app.getHttpServer())
      .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(body.status).toBe('IN_PROGRESS');
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: original.id } }))
      .toMatchObject([{ id: history[0].id, sequence: 1 }]);
  });

  it('serializes concurrent undo and status change on the same application', async () => {
    const original = await createStoredApplication();
    await request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);

    const [undoResponse, changeResponse] = await Promise.all([
      request(app.getHttpServer())
        .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie),
      request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status: 'HIRED' }),
    ]);

    expect(undoResponse.status).toBe(200);
    expect(changeResponse.status).toBe(200);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: original.id } });
    const history = await prisma.applicationStatusHistory.findMany({ where: { applicationId: original.id } });
    expect(history).toHaveLength(1);
    const undoHappenedFirst = undoResponse.body.status === 'AWAITING_RESPONSE';
    expect(undoResponse.body).toMatchObject({
      id: original.id, status: undoHappenedFirst ? 'AWAITING_RESPONSE' : 'IN_PROGRESS',
    });
    expect(changeResponse.body).toMatchObject({ id: original.id, status: 'HIRED' });
    expect(history[0]).toMatchObject({
      sequence: undoHappenedFirst ? 2 : 1,
      fromStatus: 'AWAITING_RESPONSE',
      toStatus: undoHappenedFirst ? 'HIRED' : 'IN_PROGRESS',
    });
    expect(stored.lastEventSequence).toBe(2);
    expect(stored.status).toBe(history[0].toStatus);
  });

  it('serializes concurrent undo requests in LIFO order', async () => {
    const original = await createStoredApplication();
    for (const status of ['IN_PROGRESS', 'OFFER_RECEIVED'] as const) {
      await request(app.getHttpServer())
        .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .send({ status })
        .expect(200);
    }

    const responses = await Promise.all(Array.from({ length: 2 }, () => request(app.getHttpServer())
      .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)));

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(responses.map((response) => response.body.status).sort())
      .toEqual(['AWAITING_RESPONSE', 'IN_PROGRESS']);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(0);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status)
      .toBe('AWAITING_RESPONSE');
  });

  it('rolls back undo when deleting the history record fails', async () => {
    const original = await createStoredApplication();
    await request(app.getHttpServer())
      .patch(`/applications/${original.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);
    const lastChange = await prisma.applicationStatusHistory.findFirstOrThrow({
      where: { applicationId: original.id },
    });
    const guardTable = `undo_guard_${randomUUID().replaceAll('-', '')}`;
    await prisma.$executeRawUnsafe(
      `CREATE TABLE "${guardTable}" ("historyId" TEXT NOT NULL REFERENCES "application_status_history"("id") ON DELETE RESTRICT)`,
    );

    try {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "${guardTable}" ("historyId") VALUES ($1)`, lastChange.id,
      );

      await request(app.getHttpServer())
        .post(`/applications/${original.id}/status/undo`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(500);

      expect((await prisma.application.findUniqueOrThrow({ where: { id: original.id } })).status)
        .toBe('IN_PROGRESS');
      expect(await prisma.applicationStatusHistory.findUniqueOrThrow({ where: { id: lastChange.id } }))
        .toEqual(lastChange);
    } finally {
      await prisma.$executeRawUnsafe(`DROP TABLE "${guardTable}"`);
    }
  });

  it('compares an edited date with the earliest remaining event in the stored time zone', async () => {
    const original = await createStoredApplication(owner.id, '2019-12-01', 'America/Los_Angeles');
    const note = await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 1,
        content: 'Earlier note', createdAt: new Date('2019-12-28T12:00:00.000Z') },
    });
    await prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 2, fromStatus: 'AWAITING_RESPONSE',
        toStatus: 'IN_PROGRESS', createdAt: new Date('2020-01-01T00:30:00.000Z') },
    });
    await prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 3, fromStatus: 'IN_PROGRESS',
        toStatus: 'OFFER_RECEIVED', createdAt: new Date('2020-01-02T00:00:00.000Z') },
    });

    await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ appliedAt: '2019-12-28' })
      .expect(200);
    await expectInvalidEdit(original.id, { appliedAt: '2019-12-29' });

    await prisma.applicationNote.delete({ where: { id: note.id } });
    const equalToFirstStatus = await request(app.getHttpServer())
      .patch(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ appliedAt: '2019-12-31' })
      .expect(200);
    expect(equalToFirstStatus.body.appliedAt).toBe('2019-12-31');
    await expectInvalidEdit(original.id, { appliedAt: '2020-01-01' });
  });

  it('deletes an owner application and cascades its history and notes', async () => {
    const original = await createStoredApplication();
    await prisma.applicationStatusHistory.create({
      data: { id: randomUUID(), applicationId: original.id, sequence: 1,
        fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
    });
    await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: original.id, content: 'Interview', sequence: 2 },
    });

    const response = await request(app.getHttpServer())
      .delete(`/applications/${original.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .expect(204);

    expect(response.text).toBe('');
    expect(await prisma.application.findUnique({ where: { id: original.id } })).toBeNull();
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: original.id } })).toBe(0);
    expect(await prisma.applicationNote.count({ where: { applicationId: original.id } })).toBe(0);
  });

  it('returns 404 for missing and other-user deletes without affecting their applications', async () => {
    const otherUser = await register();
    const foreign = await createStoredApplication(otherUser.id);

    for (const id of [randomUUID(), foreign.id]) {
      await request(app.getHttpServer())
        .delete(`/applications/${id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie)
        .expect(404);
    }

    expect(await prisma.application.findUniqueOrThrow({ where: { id: foreign.id } })).toEqual(foreign);
  });

  it('shares sequences between notes and status changes without reusing deleted positions', async () => {
    const application = await createStoredApplication();
    const baseUrl = `/applications/${application.id}`;
    const firstNote = await request(app.getHttpServer())
      .post(`${baseUrl}/notes`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'First' }).expect(201);
    await request(app.getHttpServer())
      .patch(`${baseUrl}/status`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(200);
    const secondNote = await request(app.getHttpServer())
      .post(`${baseUrl}/notes`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Second' }).expect(201);
    await request(app.getHttpServer())
      .patch(`${baseUrl}/status`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ status: 'OFFER_RECEIVED' }).expect(200);

    const notes = await prisma.applicationNote.findMany({
      where: { applicationId: application.id }, orderBy: { sequence: 'asc' },
    });
    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: application.id }, orderBy: { sequence: 'asc' },
    });
    expect(notes.map((note) => note.sequence)).toEqual([1, 3]);
    expect(history.map((change) => change.sequence)).toEqual([2, 4]);
    expect(notes[0].id).toBe(firstNote.body.id);
    expect(notes[1].id).toBe(secondNote.body.id);
    const orderedTimestamps = [notes[0].createdAt, history[0].createdAt, notes[1].createdAt, history[1].createdAt];
    expect(orderedTimestamps.every((date, index) => index === 0 || date >= orderedTimestamps[index - 1])).toBe(true);
    const beforeRemoval = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(beforeRemoval.lastEventSequence).toBe(4);
    expect(beforeRemoval.lastEventAt).toEqual(history[1].createdAt);

    await request(app.getHttpServer()).post(`${baseUrl}/status/undo`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(200);
    await request(app.getHttpServer()).delete(`${baseUrl}/notes/${secondNote.body.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);
    expect(await prisma.applicationStatusHistory.findMany({ where: { applicationId: application.id } }))
      .toMatchObject([{ sequence: 2, toStatus: 'IN_PROGRESS' }]);
    expect(await prisma.applicationNote.findMany({ where: { applicationId: application.id } }))
      .toMatchObject([{ sequence: 1, content: 'First' }]);
    const afterRemoval = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(afterRemoval.lastEventSequence).toBe(4);
    expect(afterRemoval.lastEventAt).toEqual(beforeRemoval.lastEventAt);

    await request(app.getHttpServer())
      .patch(`${baseUrl}/status`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ status: 'REJECTED' }).expect(200);
    const latest = await prisma.applicationStatusHistory.findFirstOrThrow({
      where: { applicationId: application.id }, orderBy: { sequence: 'desc' },
    });
    expect(latest.sequence).toBe(5);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).lastEventAt)
      .toEqual(latest.createdAt);
  });

  it('serializes concurrent note and status writes on one application', async () => {
    const application = await createStoredApplication();
    const baseUrl = `/applications/${application.id}`;

    const [noteResponse, statusResponse] = await Promise.all([
      request(app.getHttpServer()).post(`${baseUrl}/notes`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send({ content: 'Concurrent' }),
      request(app.getHttpServer()).patch(`${baseUrl}/status`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }),
    ]);

    expect(noteResponse.status).toBe(201);
    expect(statusResponse.status).toBe(200);
    const [note, change, stored] = await Promise.all([
      prisma.applicationNote.findFirstOrThrow({ where: { applicationId: application.id } }),
      prisma.applicationStatusHistory.findFirstOrThrow({ where: { applicationId: application.id } }),
      prisma.application.findUniqueOrThrow({ where: { id: application.id } }),
    ]);
    expect([note.sequence, change.sequence].sort()).toEqual([1, 2]);
    expect(stored.lastEventSequence).toBe(2);
    expect(stored.lastEventAt).toEqual(note.sequence === 2 ? note.createdAt : change.createdAt);
    expect(note.sequence === 1 ? note.createdAt <= change.createdAt : change.createdAt <= note.createdAt).toBe(true);
  });

  it('preserves both concurrent notes and their shared event sequence', async () => {
    const application = await createStoredApplication();
    const contents = ['First concurrent note', 'Second concurrent note'];
    const requests = contents.map((content) => request(app.getHttpServer())
      .post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content }).timeout({ deadline: 6000 }));
    const settled = new Set<request.Test>();
    let pending: Promise<request.Response[]> | undefined;

    try {
      await prisma.$transaction(async (tx) => {
        const [{ pid }] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
        await tx.$queryRaw`SELECT id FROM application WHERE id = ${application.id} FOR UPDATE`;
        pending = Promise.all(requests.map((httpRequest) => httpRequest.then((response) => response)
          .finally(() => settled.add(httpRequest))));
        void pending.catch(() => {});

        let waiting = 0;
        const deadline = performance.now() + 4000;
        while (waiting < 2 && settled.size === 0 && performance.now() < deadline) {
          // Queued row-lock waiters can block one another instead of the barrier transaction directly.
          const [row] = await prisma.$queryRaw<Array<{ waiting: number }>>`
            WITH RECURSIVE blocked AS (
              SELECT pid FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))
              UNION
              SELECT activity.pid FROM pg_stat_activity AS activity
                JOIN blocked ON blocked.pid = ANY(pg_blocking_pids(activity.pid))
            )
            SELECT count(*)::integer AS waiting FROM blocked
              JOIN pg_stat_activity AS activity USING (pid) WHERE activity.query LIKE '%FOR UPDATE%'
          `;
          waiting = row.waiting;
          if (waiting < 2) {
            await delay(15);
          }
        }
        expect(waiting).toBe(2);
        expect(settled.size).toBe(0);
      }, { timeout: 10000 });

      const responses = await pending!;
      expect(responses.map((response) => response.status)).toEqual([201, 201]);
      expect(responses.map((response) => response.body.content)).toEqual(contents);
      const notes = await prisma.applicationNote.findMany({
        where: { applicationId: application.id }, orderBy: { sequence: 'asc' },
      });
      expect(notes).toHaveLength(2);
      expect(notes.map((note) => note.id).sort()).toEqual(responses.map((response) => response.body.id).sort());
      expect(new Set(notes.map((note) => note.id)).size).toBe(2);
      expect(notes.map((note) => note.content).sort()).toEqual([...contents].sort());
      expect(notes.map((note) => note.sequence)).toEqual([1, 2]);

      const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
      expect(stored.lastEventSequence).toBe(2);
      expect(stored.lastEventAt).toEqual(notes[1].createdAt);
      expect(notes[1].createdAt.getTime()).toBeGreaterThanOrEqual(notes[0].createdAt.getTime());
      const { body: timeline } = await request(app.getHttpServer())
        .get(`/applications/${application.id}/timeline`).set('Cookie', owner.cookie).expect(200);
      expect(timeline.events).toEqual([
        { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt: '2020-01-01' },
        ...notes.map((note) => ({
          type: 'NOTE_CREATED', id: note.id, content: note.content,
          sequence: note.sequence, createdAt: note.createdAt.toISOString(),
        })),
      ]);
    } finally {
      for (const httpRequest of requests) {
        if (!settled.has(httpRequest)) {
          httpRequest.abort();
        }
      }
      await pending?.catch(() => {});
    }
  });

  it('rolls back a failed note insert without advancing the event counter', async () => {
    const application = await createStoredApplication();
    const constraint = `note_failure_${randomUUID().replaceAll('-', '')}`;
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "application_note" ADD CONSTRAINT "${constraint}" CHECK ("content" <> 'Blocked')`,
    );

    try {
      await request(app.getHttpServer())
        .post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send({ content: 'Blocked' }).expect(500);

      expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(0);
      const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
      expect(stored.lastEventSequence).toBe(0);
      expect(stored.lastEventAt).toBeNull();
    } finally {
      await prisma.$executeRawUnsafe(`ALTER TABLE "application_note" DROP CONSTRAINT "${constraint}"`);
    }
  });

  it('waits for the application lock, reads committed controls and timestamps the event afterwards', async () => {
    const application = await createStoredApplication();
    const eventAt = new Date('2020-01-02T12:00:00.000Z');
    const { response, barrier } = await withWaitingRequest(application.id, async (tx) => {
      await tx.applicationStatusHistory.create({
        data: { id: randomUUID(), applicationId: application.id, sequence: 1,
          fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS', createdAt: eventAt },
      });
      await tx.application.update({ where: { id: application.id },
        data: { status: 'IN_PROGRESS', lastEventSequence: 1, lastEventAt: eventAt } });
    }, () => request(app.getHttpServer()).patch(`/applications/${application.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'HIRED' }));

    expect(response.status).toBe(200);
    const event = await prisma.applicationStatusHistory.findUniqueOrThrow({
      where: { applicationId_sequence: { applicationId: application.id, sequence: 2 } },
    });
    expect(event.fromStatus).toBe('IN_PROGRESS');
    expect(event.createdAt.getTime()).toBeGreaterThan(barrier.getTime());
  });

  it('validates a waiting date edit against an event committed by the lock holder', async () => {
    const application = await createStoredApplication(owner.id, '2020-01-01', 'UTC');
    const eventAt = new Date('2020-01-02T12:00:00.000Z');
    const { response } = await withWaitingRequest(application.id, async (tx) => {
      await tx.applicationNote.create({ data: { id: randomUUID(), applicationId: application.id,
        content: 'First', sequence: 1, createdAt: eventAt } });
      await tx.application.update({ where: { id: application.id },
        data: { lastEventSequence: 1, lastEventAt: eventAt } });
    }, () => request(app.getHttpServer()).patch(`/applications/${application.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ appliedAt: '2020-01-03' }));

    expect(response.status).toBe(400);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(stored.appliedAt.toISOString().slice(0, 10)).toBe('2020-01-01');
    expect(stored.lastEventSequence).toBe(1);
    expect(stored.lastEventAt).toEqual(eventAt);
  });

  it('rolls back an inserted note when updating the application fails', async () => {
    const application = await createStoredApplication();
    const suffix = randomUUID().replaceAll('-', '');
    const functionName = `reject_note_counter_${suffix}`;
    const triggerName = `reject_note_counter_${suffix}`;
    await prisma.$executeRawUnsafe(`
      CREATE FUNCTION "${functionName}"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW."id" = '${application.id}' AND NEW."lastEventSequence" > OLD."lastEventSequence" THEN
          IF EXISTS (SELECT 1 FROM application_note WHERE "applicationId" = NEW."id"
                     AND sequence = NEW."lastEventSequence") THEN
            RAISE EXCEPTION 'note insert observed before counter failure';
          END IF;
          RAISE EXCEPTION 'counter updated without inserted note';
        END IF;
        RETURN NEW;
      END $$
    `);
    try {
      await prisma.$executeRawUnsafe(`CREATE TRIGGER "${triggerName}" BEFORE UPDATE ON application
        FOR EACH ROW EXECUTE FUNCTION "${functionName}"()`);
      const service = app.get(ApplicationsService);

      await expect(service.createNote(owner.id, application.id, { content: 'Rollback' }))
        .rejects.toThrow('note insert observed before counter failure');

      expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(0);
      expect(await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).toEqual(application);
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${triggerName}" ON application`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION "${functionName}"()`);
    }
  });

  it('rejects clock regression without persisting a note or status change', async () => {
    const application = await createStoredApplication();
    const future = new Date('2999-01-01T00:00:00.000Z');
    await prisma.application.update({ where: { id: application.id }, data: { lastEventAt: future } });

    await request(app.getHttpServer()).post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'New' }).expect(409);
    await request(app.getHttpServer()).patch(`/applications/${application.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(409);

    expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(0);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(stored.lastEventSequence).toBe(0);
    expect(stored.lastEventAt).toEqual(future);
    expect(stored.status).toBe('AWAITING_RESPONSE');
  });

  it('uses the stored time zone to validate new event dates', async () => {
    const [{ databaseTime }] = await prisma.$queryRaw<Array<{ databaseTime: Date }>>`
      SELECT (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3) AS "databaseTime"
    `;
    const appliedDate = formatCalendarDate(databaseTime, parseTimeZone('Pacific/Kiritimati'));
    const valid = await createStoredApplication(owner.id, appliedDate, 'Pacific/Kiritimati');
    const invalid = await createStoredApplication(owner.id, appliedDate, 'Etc/GMT+12');

    await request(app.getHttpServer()).post(`/applications/${valid.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Allowed' }).expect(201);
    await request(app.getHttpServer()).post(`/applications/${invalid.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Rejected' }).expect(400);
    await request(app.getHttpServer()).patch(`/applications/${invalid.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(400);

    expect(await prisma.applicationNote.count({ where: { applicationId: invalid.id } })).toBe(0);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: invalid.id } })).toBe(0);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: invalid.id } })).lastEventSequence).toBe(0);
  });

  it('allows editing appliedAt past a removed event without using lastEventAt as a bound', async () => {
    const application = await createStoredApplication();
    const recordedAt = new Date('2020-01-02T12:00:00.000Z');
    const note = await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: application.id, content: 'Temporary', sequence: 1, createdAt: recordedAt },
    });
    await prisma.application.update({
      where: { id: application.id }, data: { lastEventSequence: 1, lastEventAt: recordedAt },
    });
    expect('2020-01-03' > formatCalendarDate(recordedAt, parseTimeZone(timeZone))).toBe(true);
    await request(app.getHttpServer()).delete(`/applications/${application.id}/notes/${note.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);

    const { body } = await request(app.getHttpServer())
      .patch(`/applications/${application.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ appliedAt: '2020-01-03' }).expect(200);

    expect(body.appliedAt).toBe('2020-01-03');
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(stored.lastEventSequence).toBe(1);
    expect(stored.lastEventAt).toEqual(recordedAt);
  });
});
