import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Application notes (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  const userIds: string[] = [];

  async function register() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Notes Test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' });

    expect(response.status).toBe(200);
    userIds.push(response.body.user.id);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    return {
      id: response.body.user.id as string,
      cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; '),
    };
  }

  async function createApplication(userId = owner.id) {
    return prisma.application.create({
      data: { id: randomUUID(), userId, title: 'Role', appliedAt: new Date('2020-01-01T00:00:00.000Z'), timeZone: 'UTC' },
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

  it('creates a trimmed note with server timestamps and a public response', async () => {
    const application = await createApplication();

    const { body } = await request(app.getHttpServer())
      .post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie)
      .send({ content: '  Interview  ' })
      .expect(201);

    expect(body).toEqual({
      id: expect.any(String),
      applicationId: application.id,
      content: 'Interview',
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const stored = await prisma.applicationNote.findUniqueOrThrow({ where: { id: body.id } });
    expect(stored.content).toBe('Interview');
    expect(body.createdAt).toBe(stored.createdAt.toISOString());
    expect(body.updatedAt).toBe(stored.updatedAt.toISOString());
  });

  it('rejects invalid content and fields outside the note contract on create and edit', async () => {
    const application = await createApplication();
    const note = await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: application.id, content: 'Original', sequence: 1 },
    });

    for (const input of [{}, { content: null }, { content: 1 }, { content: ' \t ' }, { content: 'Valid', createdAt: '2020-01-01' }]) {
      await request(app.getHttpServer()).post(`/applications/${application.id}/notes`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send(input).expect(400);
      await request(app.getHttpServer()).patch(`/applications/${application.id}/notes/${note.id}`).set('Origin', 'http://localhost:5173')
        .set('Cookie', owner.cookie).send(input).expect(400);
    }

    expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(1);
    expect((await prisma.applicationNote.findUniqueOrThrow({ where: { id: note.id } })).content).toBe('Original');
  });

  it('lists notes by sequence, including an empty list', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}/notes`;
    expect((await request(app.getHttpServer()).get(url).set('Cookie', owner.cookie).expect(200)).body)
      .toEqual({ timeZone: 'UTC', notes: [] });

    const timestamp = new Date('2020-01-02T12:00:00.000Z');
    const notes = await Promise.all([
      prisma.applicationNote.create({ data: { id: 'b-' + randomUUID(), applicationId: application.id, content: 'B', sequence: 1, createdAt: timestamp } }),
      prisma.applicationNote.create({ data: { id: 'a-' + randomUUID(), applicationId: application.id, content: 'A', sequence: 2, createdAt: timestamp } }),
      prisma.applicationNote.create({ data: { id: randomUUID(), applicationId: application.id, content: 'Later', sequence: 3, createdAt: new Date('2020-01-03T12:00:00.000Z') } }),
    ]);

    const { body } = await request(app.getHttpServer()).get(url).set('Cookie', owner.cookie).expect(200);
    expect(body.timeZone).toBe('UTC');
    expect(body.notes.map((note: { id: string }) => note.id)).toEqual([notes[0].id, notes[1].id, notes[2].id]);
    expect(body.notes[0]).toEqual({
      id: notes[0].id, applicationId: application.id, content: 'B',
      createdAt: notes[0].createdAt.toISOString(), updatedAt: notes[0].updatedAt.toISOString(),
    });
  });

  it('enforces the same trimmed UTF-16 limit for creation and editing', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}/notes`;
    const { body: note } = await request(app.getHttpServer()).post(url).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: 'Original' }).expect(201);

    for (const content of ['x'.repeat(4999), 'x'.repeat(5000), '😀'.repeat(2500), `${'a'.repeat(4998)}\nb`]) {
      const input = { content: ` \n${content}\t ` };
      const created = await request(app.getHttpServer()).post(url).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send(input).expect(201);
      const updated = await request(app.getHttpServer()).patch(`${url}/${note.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send(input).expect(200);
      expect(created.body.content).toBe(content);
      expect(updated.body.content).toBe(content);
    }

    for (const content of [' \n ', 'x'.repeat(5001), '😀'.repeat(2501)]) {
      await request(app.getHttpServer()).post(url).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content }).expect(400);
      await request(app.getHttpServer()).patch(`${url}/${note.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content }).expect(400);
    }
  });

  it('edits and deletes one note without changing another', async () => {
    const application = await createApplication();
    const first = await prisma.applicationNote.create({ data: { id: randomUUID(), applicationId: application.id, content: 'First', sequence: 1 } });
    const second = await prisma.applicationNote.create({ data: { id: randomUUID(), applicationId: application.id, content: 'Second', sequence: 2 } });

    const { body } = await request(app.getHttpServer())
      .patch(`/applications/${application.id}/notes/${first.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).send({ content: '  Revised  ' }).expect(200);
    expect(body).toEqual({
      id: first.id, applicationId: application.id, content: 'Revised',
      createdAt: first.createdAt.toISOString(), updatedAt: expect.any(String),
    });

    const response = await request(app.getHttpServer())
      .delete(`/applications/${application.id}/notes/${first.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);
    expect(response.text).toBe('');
    expect(await prisma.applicationNote.findUnique({ where: { id: first.id } })).toBeNull();
    expect((await prisma.applicationNote.findUniqueOrThrow({ where: { id: second.id } })).content).toBe('Second');
  });

  it('requires authentication for every note endpoint', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}/notes`;
    await request(app.getHttpServer()).post(url).set('Origin', 'http://localhost:5173').send({ content: 'Note' }).expect(401);
    await request(app.getHttpServer()).get(url).expect(401);
    await request(app.getHttpServer()).patch(`${url}/${randomUUID()}`).set('Origin', 'http://localhost:5173').send({ content: 'Note' }).expect(401);
    await request(app.getHttpServer()).delete(`${url}/${randomUUID()}`).set('Origin', 'http://localhost:5173').expect(401);
  });

  it('rejects duplicate note sequences for one application in PostgreSQL', async () => {
    const application = await createApplication();
    await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: application.id, sequence: 1, content: 'First' },
    });

    await expect(prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: application.id, sequence: 1, content: 'Second' },
    })).rejects.toThrow();

    expect(await prisma.applicationNote.count({ where: { applicationId: application.id } })).toBe(1);
  });

  it('keeps the last assigned sequence and timestamp after deleting the latest note', async () => {
    const application = await createApplication();
    const url = `/applications/${application.id}/notes`;
    const first = await request(app.getHttpServer())
      .post(url).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'First' }).expect(201);
    const firstStored = await prisma.applicationNote.findUniqueOrThrow({ where: { id: first.body.id } });
    const beforeDelete = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(firstStored.sequence).toBe(1);
    expect(beforeDelete.lastEventSequence).toBe(1);
    expect(beforeDelete.lastEventAt).toEqual(firstStored.createdAt);

    await request(app.getHttpServer()).delete(`${url}/${first.body.id}`).set('Origin', 'http://localhost:5173')
      .set('Cookie', owner.cookie).expect(204);
    const afterDelete = await prisma.application.findUniqueOrThrow({ where: { id: application.id } });
    expect(afterDelete.lastEventSequence).toBe(1);
    expect(afterDelete.lastEventAt).toEqual(firstStored.createdAt);

    const second = await request(app.getHttpServer())
      .post(url).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Second' }).expect(201);
    const secondStored = await prisma.applicationNote.findUniqueOrThrow({ where: { id: second.body.id } });
    expect(secondStored.sequence).toBe(2);
    expect(secondStored.createdAt >= firstStored.createdAt).toBe(true);
  });

  it('hides missing and foreign applications and notes without changing another users data', async () => {
    const other = await register();
    const ownApplication = await createApplication();
    const foreignApplication = await createApplication(other.id);
    const foreignNote = await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: foreignApplication.id, content: 'Private', sequence: 1 },
    });
    const ownNote = await prisma.applicationNote.create({
      data: { id: randomUUID(), applicationId: ownApplication.id, content: 'Own', sequence: 1 },
    });
    const otherOwnApplication = await createApplication();

    for (const id of [randomUUID(), foreignApplication.id]) {
      const url = `/applications/${id}/notes`;
      await request(app.getHttpServer()).post(url).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'New' }).expect(404);
      await request(app.getHttpServer()).get(url).set('Cookie', owner.cookie).expect(404);
      await request(app.getHttpServer()).patch(`${url}/${foreignNote.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Changed' }).expect(404);
      await request(app.getHttpServer()).delete(`${url}/${foreignNote.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);
    }

    const ownUrl = `/applications/${ownApplication.id}/notes`;
    await request(app.getHttpServer()).patch(`${ownUrl}/${randomUUID()}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Changed' }).expect(404);
    await request(app.getHttpServer()).delete(`${ownUrl}/${randomUUID()}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);
    await request(app.getHttpServer()).patch(`${ownUrl}/${foreignNote.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Changed' }).expect(404);
    await request(app.getHttpServer()).delete(`${ownUrl}/${foreignNote.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);
    const otherOwnUrl = `/applications/${otherOwnApplication.id}/notes/${ownNote.id}`;
    await request(app.getHttpServer()).patch(otherOwnUrl).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).send({ content: 'Changed' }).expect(404);
    await request(app.getHttpServer()).delete(otherOwnUrl).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);

    expect((await prisma.applicationNote.findUniqueOrThrow({ where: { id: foreignNote.id } })).content).toBe('Private');
    expect((await prisma.applicationNote.findUniqueOrThrow({ where: { id: ownNote.id } })).content).toBe('Own');
    expect(await prisma.applicationNote.count({ where: { applicationId: foreignApplication.id } })).toBe(1);
  });
});
