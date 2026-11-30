import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import type { Prisma } from '../src/generated/prisma/client.js';
import { createPdf } from './fixtures/pdf.js';

describe('Application resume association (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  let other: { id: string; cookie: string };
  const userIds: string[] = [];
  const base = { title: 'Role', appliedAt: '2020-01-01', timeZone: 'UTC' };

  async function register() {
    const { body, headers } = await request(app.getHttpServer()).post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Association test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' }).expect(200);
    userIds.push(body.user.id);
    return { id: body.user.id as string, cookie: (headers['set-cookie'] as unknown as string[]).map((cookie) => cookie.split(';')[0]).join('; ') };
  }

  beforeAll(async () => {
    loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
    const { getTestDatabaseConfiguration } = await import(new URL('../scripts/test-database.mjs', import.meta.url).href);
    process.env.DATABASE_URL = getTestDatabaseConfiguration(process.env).databaseUrl;
    app = await NestFactory.create(AppModule, { bodyParser: false, logger: false, abortOnError: false });
    await app.init();
    prisma = app.get(PrismaService);
    owner = await register();
    other = await register();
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

  function create(input: object = base, cookie = owner.cookie) {
    return request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173').set('Cookie', cookie).send(input);
  }

  function associate(id: string, resumeId: string | null) {
    return request(app.getHttpServer()).patch(`/applications/${id}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ resumeId });
  }

  async function resume(userId = owner.id) {
    const content = createPdf();
    return prisma.resume.create({ data: { id: randomUUID(), userId, fileName: 'cv.pdf', fileSize: content.length, content } });
  }

  async function ageApplication(id: string) {
    return prisma.application.update({ where: { id }, data: { updatedAt: new Date('2020-01-01') } });
  }

  // Hold a real row lock and observe the HTTP transaction waiting before releasing it.
  async function whileRowLocked(
    table: 'resume' | 'application',
    id: string,
    start: () => request.Test,
    action: (tx: Prisma.TransactionClient) => Promise<unknown>,
  ) {
    let pending: Promise<request.Response> | undefined;
    let http: request.Test | undefined;
    let settled = false;
    try {
      await prisma.$transaction(async (tx) => {
        const [{ pid }] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
        if (table === 'resume') {
          await tx.$queryRaw`SELECT id FROM resume WHERE id = ${id} FOR UPDATE`;
        } else {
          await tx.$queryRaw`SELECT id FROM application WHERE id = ${id} FOR UPDATE`;
        }
        http = start().timeout({ deadline: 6000 });
        pending = http.then((response) => {
          settled = true;
          return response;
        }, (error: unknown) => {
          settled = true;
          throw error;
        });
        void pending.catch(() => {});

        let waiting = false;
        const deadline = performance.now() + 4000;
        while (!waiting && !settled && performance.now() < deadline) {
          const [row] = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
            SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))) AS waiting
          `;
          waiting = row.waiting;
          if (!waiting) {
            await delay(15);
          }
        }
        expect(waiting).toBe(true);
        expect(settled).toBe(false);
        await action(tx);
      }, { timeout: 10000 });
      return await pending!;
    } finally {
      if (!settled) {
        http?.abort();
      }
      await pending?.catch(() => {});
    }
  }

  it('creates applications with omitted, null and owned resume IDs without exposing binary content', async () => {
    const cv = await resume();
    for (const extra of [{}, { resumeId: null }, { resumeId: cv.id }]) {
      const { body } = await create({ ...base, ...extra }).expect(201);

      expect(body.resumeId).toBe('resumeId' in extra ? extra.resumeId : null);
      expect(Object.keys(body).sort()).toEqual(['id', 'title', 'company', 'url', 'appliedAt', 'timeZone', 'status', 'resumeId', 'createdAt', 'updatedAt'].sort());
      expect((await prisma.application.findUniqueOrThrow({ where: { id: body.id } })).resumeId).toBe(body.resumeId);
    }
  });

  it('rejects creation with nonexistent or foreign resumes without creating applications', async () => {
    const foreign = await resume(other.id);
    const count = await prisma.application.count({ where: { userId: owner.id } });
    for (const resumeId of [randomUUID(), foreign.id]) {
      await create({ ...base, resumeId }).expect(404);
    }
    expect(await prisma.application.count({ where: { userId: owner.id } })).toBe(count);
  });

  it('associates, replaces and detaches while updating timestamps only on effective changes and leaving timeline unchanged', async () => {
    const first = await resume();
    const second = await resume();
    const { body: application } = await create().expect(201);
    const path = `/applications/${application.id}`;
    const timeline = await request(app.getHttpServer()).get(`${path}/timeline`).set('Cookie', owner.cookie).expect(200);
    const before = await ageApplication(application.id);

    const noChange = await associate(application.id, null).expect(200);
    expect(noChange.body.updatedAt).toBe(before.updatedAt.toISOString());
    for (const resumeId of [first.id, second.id, null]) {
      const aged = await ageApplication(application.id);
      const changed = await associate(application.id, resumeId).expect(200);
      expect(changed.body.resumeId).toBe(resumeId);
      expect(new Date(changed.body.updatedAt).getTime()).toBeGreaterThan(aged.updatedAt.getTime());
      const repeated = await associate(application.id, resumeId).expect(200);
      expect(repeated.body).toEqual(changed.body);
    }

    const after = await request(app.getHttpServer()).get(`${path}/timeline`).set('Cookie', owner.cookie).expect(200);
    expect(after.body).toEqual(timeline.body);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(stored.lastEventSequence).toBe(0);
    expect(stored.lastEventAt).toBeNull();
  });

  it.each(['REJECTED', 'WITHDRAWN', 'HIRED', 'NO_RESPONSE', 'OFFER_RECEIVED', 'IN_PROGRESS'] as const)
    ('allows association, replacement and detachment with status %s', async (status) => {
      const first = await resume();
      const second = await resume();
      const { body } = await create().expect(201);
      await prisma.application.update({ where: { id: body.id }, data: { status } });
      for (const resumeId of [first.id, second.id, null]) {
        const response = await associate(body.id, resumeId).expect(200);
        expect(response.body).toMatchObject({ status, resumeId });
      }
    });

  it('isolates application and resume ownership and preserves data on rejected requests', async () => {
    const ownResume = await resume();
    const foreignResume = await resume(other.id);
    const { body: owned } = await create({ ...base, resumeId: ownResume.id }).expect(201);
    const { body: foreign } = await create(base, other.cookie).expect(201);
    const before = await prisma.application.findUniqueOrThrow({ where: { id: owned.id } });
    for (const id of [foreign.id, randomUUID()]) {
      await associate(id, ownResume.id).expect(404);
      await associate(id, null).expect(404);
    }
    for (const resumeId of [foreignResume.id, randomUUID()]) {
      await associate(owned.id, resumeId).expect(404);
    }
    expect(await prisma.application.findUniqueOrThrow({ where: { id: owned.id } })).toEqual(before);
  });

  it('requires authentication for association and creation', async () => {
    await request(app.getHttpServer()).patch('/applications/missing/resume').set('Origin', 'http://localhost:5173').send({ resumeId: null }).expect(401);
    await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173').send({ ...base, resumeId: null }).expect(401);
  });

  it('rejects URL-encoded association bodies even when they contain a valid resume ID', async () => {
    const cv = await resume();
    const { body } = await create().expect(201);

    await request(app.getHttpServer()).patch(`/applications/${body.id}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .type('form').send({ resumeId: cv.id }).expect(400);

    expect((await prisma.application.findUniqueOrThrow({ where: { id: body.id } })).resumeId).toBeNull();
  });

  it('rejects invalid association bodies, invalid creation IDs and generic resume edits', async () => {
    const { body } = await create().expect(201);
    const path = `/applications/${body.id}`;
    for (const input of [{}, [], { resumeId: '', extra: true }, { resumeId: null, extra: true },
      ...['', ' \t ', 12, true, [], {}].map((resumeId) => ({ resumeId }))]) {
      await request(app.getHttpServer()).patch(`${path}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send(input).expect(400);
    }
    await request(app.getHttpServer()).patch(`${path}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(400);
    await request(app.getHttpServer()).patch(`${path}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .set('Content-Type', 'application/json').send('{broken').expect(400);
    for (const primitive of [null, true, 12, 'text']) {
      await request(app.getHttpServer()).patch(`${path}/resume`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
        .set('Content-Type', 'application/json').send(JSON.stringify(primitive)).expect(400);
    }
    for (const resumeId of ['', ' ', 12, true, [], {}]) {
      await create({ ...base, resumeId }).expect(400);
    }
    for (const resumeId of [null, 'resume-id']) {
      await request(app.getHttpServer()).patch(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ resumeId }).expect(400);
    }
  });

  it('reuses a resume and relies on SetNull for all associations when deleting it', async () => {
    const cv = await resume();
    const applications = await Promise.all([create({ ...base, resumeId: cv.id }).expect(201), create({ ...base, resumeId: cv.id }).expect(201)]);
    const before = await prisma.application.findMany({ where: { id: { in: applications.map(({ body }) => body.id) } } });

    await request(app.getHttpServer()).delete(`/resumes/${cv.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(204);

    for (const record of before) {
      expect(await prisma.application.findUniqueOrThrow({ where: { id: record.id } })).toEqual({ ...record, resumeId: null });
    }
  });

  it('preserves the resume when deleting an application', async () => {
    const cv = await resume();
    const { body } = await create({ ...base, resumeId: cv.id }).expect(201);

    await request(app.getHttpServer()).delete(`/applications/${body.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(204);

    expect(await prisma.resume.findUniqueOrThrow({ where: { id: cv.id } })).toEqual(cv);
  });

  it('includes resumeId without PDF content in list, detail, edit, status and undo responses', async () => {
    const cv = await resume();
    const { body } = await create({ ...base, resumeId: cv.id }).expect(201);
    const path = `/applications/${body.id}`;
    const responses = [
      await request(app.getHttpServer()).get(path).set('Cookie', owner.cookie).expect(200),
      await request(app.getHttpServer()).patch(path).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ title: 'Updated' }).expect(200),
      await request(app.getHttpServer()).patch(`${path}/status`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(200),
      await request(app.getHttpServer()).post(`${path}/status/undo`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(200),
    ];
    const list = await request(app.getHttpServer()).get('/applications').set('Cookie', owner.cookie).expect(200);
    const bodies = [...responses.map((response) => response.body), list.body.find((item: { id: string }) => item.id === body.id)];
    for (const responseBody of bodies) {
      expect(responseBody.resumeId).toBe(cv.id);
      expect(responseBody).not.toHaveProperty('content');
      expect(responseBody).not.toHaveProperty('resume');
    }
  });

  it.each(['create', 'associate'] as const)('returns 404 when resume deletion wins against %s', async (operation) => {
    const cv = await resume();
    const { body } = await create().expect(201);
    const applications = await prisma.application.findMany({ where: { userId: owner.id }, orderBy: { id: 'asc' } });
    const response = await whileRowLocked('resume', cv.id,
      () => operation === 'create' ? create({ ...base, resumeId: cv.id }) : associate(body.id, cv.id),
      (tx) => tx.resume.delete({ where: { id: cv.id } }),
    );

    expect(response.status).toBe(404);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: body.id } })).resumeId).toBeNull();
    expect(await prisma.application.count({ where: { resumeId: cv.id } })).toBe(0);
    expect(await prisma.application.findMany({ where: { userId: owner.id }, orderBy: { id: 'asc' } })).toEqual(applications);
  });

  it('rechecks resume ownership after waiting for a concurrent ownership change', async () => {
    const cv = await resume();
    const { body } = await create().expect(201);

    const response = await whileRowLocked('resume', cv.id, () => associate(body.id, cv.id),
      (tx) => tx.resume.update({ where: { id: cv.id }, data: { userId: other.id } }),
    );

    expect(response.status).toBe(404);
    expect((await prisma.application.findUniqueOrThrow({ where: { id: body.id } })).resumeId).toBeNull();
  });

  it('lets association commit before a waiting resume deletion applies SetNull without deadlocking', async () => {
    const cv = await resume();
    const { body } = await create().expect(201);
    let deletion: Promise<request.Response> | undefined;
    let deletionHttp: request.Test | undefined;
    try {
      const associated = await whileRowLocked('application', body.id, () => associate(body.id, cv.id), async (tx) => {
        const [{ pid }] = await tx.$queryRaw<Array<{ pid: number }>>`SELECT pg_backend_pid() AS pid`;
        deletionHttp = request(app.getHttpServer()).delete(`/resumes/${cv.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).timeout({ deadline: 6000 });
        deletion = deletionHttp.then((response) => response);
        void deletion.catch(() => {});

        let waiting = false;
        const deadline = performance.now() + 4000;
        while (!waiting && performance.now() < deadline) {
          const [row] = await prisma.$queryRaw<Array<{ waiting: boolean }>>`
            SELECT EXISTS (
              SELECT 1 FROM pg_stat_activity deleting JOIN pg_stat_activity assigning
              ON assigning.pid = ANY(pg_blocking_pids(deleting.pid))
              WHERE ${pid} = ANY(pg_blocking_pids(assigning.pid))
            ) AS waiting
          `;
          waiting = row.waiting;
          if (!waiting) {
            await delay(15);
          }
        }
        expect(waiting).toBe(true);
      });

      expect(associated.status).toBe(200);
      expect(associated.body.resumeId).toBe(cv.id);
      expect((await deletion!).status).toBe(204);
      expect((await prisma.application.findUniqueOrThrow({ where: { id: body.id } })).resumeId).toBeNull();
    } finally {
      deletionHttp?.abort();
      await deletion?.catch(() => {});
    }
  });

  it('serializes repeated concurrent associations without changing updatedAt', async () => {
    const cv = await resume();
    const { body } = await create({ ...base, resumeId: cv.id }).expect(201);
    const before = await ageApplication(body.id);

    const responses = await Promise.all([associate(body.id, cv.id).expect(200), associate(body.id, cv.id).expect(200)]);

    expect(responses.map((response) => response.body.updatedAt)).toEqual([before.updatedAt.toISOString(), before.updatedAt.toISOString()]);
  });

  it('preserves a valid final association when different resumes are assigned concurrently', async () => {
    const first = await resume();
    const second = await resume();
    const { body } = await create().expect(201);

    const responses = await Promise.all([associate(body.id, first.id).expect(200), associate(body.id, second.id).expect(200)]);

    expect(responses.map((response) => response.body.resumeId).sort()).toEqual([first.id, second.id].sort());
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: body.id } });
    expect([first.id, second.id]).toContain(stored.resumeId);
    expect(stored.lastEventSequence).toBe(0);
  });
});
