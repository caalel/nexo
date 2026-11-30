import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Application timeline (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  const userIds: string[] = [];
  const appliedAt = '2020-02-29';
  const timeZone = 'America/Sao_Paulo';
  const appliedEvent = { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt };

  async function register() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Timeline Test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' });

    expect(response.status).toBe(200);
    userIds.push(response.body.user.id);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    return {
      id: response.body.user.id as string,
      cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
    };
  }

  async function createApplication(userId = owner.id, zone = timeZone) {
    return prisma.application.create({
      data: { id: randomUUID(), userId, title: 'Role', appliedAt: new Date(`${appliedAt}T00:00:00.000Z`), timeZone: zone },
    });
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

  it('returns only the virtual applied event without persisting activity or changing the application', async () => {
    const application = await createApplication();

    const { body } = await request(app.getHttpServer())
      .get(`/applications/${application.id}/timeline`)
      .set('Cookie', owner.cookie)
      .expect(200);

    expect(body).toEqual({ timeZone, events: [appliedEvent] });
    expect(await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).toEqual(application);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(0);
    expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(0);
  });

  it('interleaves notes and status changes with their exact public fields and UTC timestamps', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}`;
    const first = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'First interview' }).expect(201);
    await request(app.getHttpServer()).patch(`${url}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(200);
    const second = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Follow up' }).expect(201);
    await request(app.getHttpServer()).patch(`${url}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'OFFER_RECEIVED' }).expect(200);
    const history = await prisma.applicationStatusHistory.findMany({
      where: { applicationId: application.id }, orderBy: { sequence: 'asc' },
    });
    const beforeRead = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });

    const { body } = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);

    expect(body).toEqual({
      timeZone,
      events: [
        appliedEvent,
        { type: 'NOTE_CREATED', id: first.body.id, sequence: 1, createdAt: first.body.createdAt, content: 'First interview' },
        { type: 'STATUS_CHANGED', sequence: 2, createdAt: history[0].createdAt.toISOString(), fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
        { type: 'NOTE_CREATED', id: second.body.id, sequence: 3, createdAt: second.body.createdAt, content: 'Follow up' },
        { type: 'STATUS_CHANGED', sequence: 4, createdAt: history[1].createdAt.toISOString(), fromStatus: 'IN_PROGRESS', toStatus: 'OFFER_RECEIVED' },
      ],
    });
    expect(await prisma.application.findUniqueOrThrow({ where: { id: application.id } })).toEqual(beforeRead);
  });

  it('orders by shared sequence regardless of insertion order with equal and increasing timestamps', async () => {
    const { body: application } = await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ title: 'Role', appliedAt, timeZone }).expect(201);
    const later = new Date('2020-03-03T12:00:00.000Z');
    const earlier = new Date('2020-03-02T12:00:00.000Z');
    // Seed atomically to guarantee equal timestamps and a different physical insertion order.
    const { firstNote, lastNote } = await prisma.$transaction(async (tx) => {
      const lastNote = await tx.applicationNote.create({
        data: { id: randomUUID(), applicationId: application.id, content: 'Third', sequence: 3, createdAt: later },
      });
      const firstNote = await tx.applicationNote.create({
        data: { id: randomUUID(), applicationId: application.id, content: 'First', sequence: 1, createdAt: earlier },
      });
      await tx.applicationStatusHistory.create({
        data: { id: randomUUID(), applicationId: application.id, sequence: 2, createdAt: earlier,
          fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
      });
      await tx.application.update({
        where: { id: application.id },
        data: { status: 'IN_PROGRESS', lastEventSequence: 3, lastEventAt: later },
      });

      return { firstNote, lastNote };
    });

    const { body } = await request(app.getHttpServer()).get(`/applications/${application.id}/timeline`)
      .set('Cookie', owner.cookie).expect(200);

    expect(body.events).toEqual([
      appliedEvent,
      { type: 'NOTE_CREATED', id: firstNote.id, sequence: 1, createdAt: earlier.toISOString(), content: 'First' },
      { type: 'STATUS_CHANGED', sequence: 2, createdAt: earlier.toISOString(), fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
      { type: 'NOTE_CREATED', id: lastNote.id, sequence: 3, createdAt: later.toISOString(), content: 'Third' },
    ]);
  });

  it('updates note content without changing event identity, sequence, timestamps or application event controls', async () => {
    const { body: application } = await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ title: 'Role', appliedAt, timeZone }).expect(201);
    const url = `/applications/${application.id}`;
    const { body: note } = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Original' }).expect(201);
    const { body: before } = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);
    const beforeEdit = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });

    await request(app.getHttpServer()).patch(`${url}/notes/${note.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Revised' }).expect(200);
    const { body: after } = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);

    expect(before.events).toEqual([
      appliedEvent,
      { type: 'NOTE_CREATED', id: note.id, sequence: 1, createdAt: note.createdAt, content: 'Original' },
    ]);
    expect(after).toEqual({
      timeZone,
      events: [appliedEvent, { ...before.events[1], content: 'Revised' }],
    });
    const afterEdit = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(afterEdit.lastEventSequence).toBe(beforeEdit.lastEventSequence);
    expect(afterEdit.lastEventAt).toEqual(beforeEdit.lastEventAt);
    expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(1);
    expect(await prisma.applicationStatusHistory.count({ where: { applicationId: application.id } })).toBe(0);
  });

  it('omits deleted notes and undone changes while preserving sequence gaps', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}`;
    const first = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Deleted' }).expect(201);
    await request(app.getHttpServer()).patch(`${url}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(200);
    const remaining = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Remaining' }).expect(201);
    await request(app.getHttpServer()).delete(`${url}/notes/${first.body.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);

    const afterDelete = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);
    expect(afterDelete.body.events).toEqual([
      appliedEvent,
      expect.objectContaining({ type: 'STATUS_CHANGED', sequence: 2 }),
      { type: 'NOTE_CREATED', id: remaining.body.id, sequence: 3, createdAt: remaining.body.createdAt, content: 'Remaining' },
    ]);

    await request(app.getHttpServer()).post(`${url}/status/undo`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(200);
    const afterUndo = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);
    expect(afterUndo.body.events).toEqual([
      appliedEvent,
      { type: 'NOTE_CREATED', id: remaining.body.id, sequence: 3, createdAt: remaining.body.createdAt, content: 'Remaining' },
    ]);

    await request(app.getHttpServer()).patch(`${url}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'REJECTED' }).expect(200);
    const afterNewEvent = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);
    expect(afterNewEvent.body.events).toEqual([
      ...afterUndo.body.events,
      { type: 'STATUS_CHANGED', sequence: 4, createdAt: expect.any(String), fromStatus: 'AWAITING_RESPONSE', toStatus: 'REJECTED' },
    ]);

    await request(app.getHttpServer()).post(`${url}/status/undo`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(200);
    await request(app.getHttpServer()).delete(`${url}/notes/${remaining.body.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);
    const afterRemovingAll = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);
    expect(afterRemovingAll.body).toEqual({ timeZone, events: [appliedEvent] });
  });

  it.each(['UTC', 'Asia/Tokyo', 'US/Eastern'])('returns the stored time zone %s without conversion', async (zone) => {
    const application = await createApplication(owner.id, zone);

    const { body } = await request(app.getHttpServer()).get(`/applications/${application.id}/timeline`)
      .set('Cookie', owner.cookie).expect(200);

    expect(body).toEqual({ timeZone: zone, events: [appliedEvent] });
  });

  it('preserves real event timestamps in UTC for a Tokyo application and keeps appliedAt date-only', async () => {
    const { body: application } = await request(app.getHttpServer()).post('/applications').set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ title: 'Role', appliedAt, timeZone: 'Asia/Tokyo' }).expect(201);
    const url = `/applications/${application.id}`;
    const { body: note } = await request(app.getHttpServer()).post(`${url}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Tokyo interview' }).expect(201);
    await request(app.getHttpServer()).patch(`${url}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ status: 'IN_PROGRESS' }).expect(200);
    const stored = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    const storedNote = await prisma.applicationNote.findUniqueOrThrow({ where: { id: note.id } });
    const storedChange = await prisma.applicationStatusHistory.findFirstOrThrow({ where: { applicationId: application.id } });

    const { body } = await request(app.getHttpServer()).get(`${url}/timeline`)
      .set('Cookie', owner.cookie).expect(200);

    expect(stored.timeZone).toBe('Asia/Tokyo');
    expect(body).toEqual({
      timeZone: stored.timeZone,
      events: [
        appliedEvent,
        { type: 'NOTE_CREATED', id: storedNote.id, sequence: 1, createdAt: storedNote.createdAt.toISOString(), content: 'Tokyo interview' },
        { type: 'STATUS_CHANGED', sequence: 2, createdAt: storedChange.createdAt.toISOString(), fromStatus: 'AWAITING_RESPONSE', toStatus: 'IN_PROGRESS' },
      ],
    });
    expect(body.events[0].appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(body.events[0]).not.toHaveProperty('createdAt');
    expect(body.events[1].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(body.events[2].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });

  it('requires an authenticated session', async () => {
    const application = await createApplication();

    await request(app.getHttpServer()).get(`/applications/${application.id}/timeline`).expect(401);
  });

  it('returns the same 404 for missing and foreign applications, even with a userId query', async () => {
    const other = await register();
    const application = await createApplication(other.id);
    await request(app.getHttpServer()).post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', other.cookie).send({ content: 'Private' }).expect(201);
    await request(app.getHttpServer()).patch(`/applications/${application.id}/status`).set('Origin', 'http://localhost:5173')
      .set('Cookie', other.cookie).send({ status: 'IN_PROGRESS' }).expect(200);

    for (const id of [randomUUID(), application.id]) {
      const { body } = await request(app.getHttpServer()).get(`/applications/${id}/timeline`)
        .query({ userId: other.id }).set('Cookie', owner.cookie).expect(404);

      expect(body).toEqual({ message: 'Application not found', error: 'Not Found', statusCode: 404 });
    }

    const ownResponse = await request(app.getHttpServer()).get(`/applications/${application.id}/timeline`)
      .set('Cookie', other.cookie).expect(200);
    expect(ownResponse.body.events).toHaveLength(3);
  });
});
