import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createPdf, createXrefStreamPdf } from './fixtures/pdf.js';

describe('API input security (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let cookie: string;
  let userId: string;
  const origin = 'http://localhost:5173';
  const opportunityId = randomUUID();
  const applicationId = randomUUID();
  const noteId = randomUUID();
  const resumeId = randomUUID();
  const applicationInput = { title: 'Role', appliedAt: '2020-01-01', timeZone: 'UTC' };

  beforeAll(async () => {
    loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
    const { getTestDatabaseConfiguration } = await import(new URL('../scripts/test-database.mjs', import.meta.url).href);
    process.env.DATABASE_URL = getTestDatabaseConfiguration(process.env).databaseUrl;
    app = await NestFactory.create(AppModule, { bodyParser: false, logger: false, abortOnError: false });
    await app.init();
    prisma = app.get(PrismaService);
    const signup = await request(app.getHttpServer()).post('/api/auth/sign-up/email')
      .set('Origin', origin)
      .send({ name: 'Ação 日本語 👩🏽‍💻 e\u0301', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' })
      .expect(200);
    userId = signup.body.user.id;
    expect(signup.body.user.name).toBe('Ação 日本語 👩🏽‍💻 e\u0301');
    cookie = (signup.headers['set-cookie'] as unknown as string[]).map((value) => value.split(';')[0]).join('; ');
    await prisma.opportunity.create({ data: { id: opportunityId, userId, title: 'Role' } });
    await prisma.application.create({
      data: { id: applicationId, userId, ...applicationInput, appliedAt: new Date('2020-01-01') },
    });
    await prisma.applicationNote.create({ data: { id: noteId, applicationId, content: 'Note', sequence: 1 } });
    const pdf = createPdf();
    await prisma.resume.create({ data: { id: resumeId, userId, fileName: 'resume.pdf', fileSize: pdf.length, content: pdf } });
  });

  afterAll(async () => {
    try {
      if (userId) {
        await prisma.user.delete({ where: { id: userId } });
      }
    } finally {
      await app?.close();
    }
  });

  function snapshot() {
    return Promise.all([
      prisma.opportunity.findMany({ where: { userId }, orderBy: { id: 'asc' } }),
      prisma.application.findMany({ where: { userId }, orderBy: { id: 'asc' } }),
      prisma.applicationNote.findMany({ where: { application: { userId } }, orderBy: { id: 'asc' } }),
      prisma.applicationStatusHistory.findMany({ where: { application: { userId } }, orderBy: { id: 'asc' } }),
      prisma.resume.findMany({ where: { userId }, orderBy: { id: 'asc' } }),
    ]);
  }

  const nulBodies = [
    ...['title', 'company', 'url'].flatMap((field) => [
      ['post', '/opportunities', { title: 'Role', [field]: 'https://example.com/\u0000' }],
      ['patch', `/opportunities/${opportunityId}`, { [field]: 'https://example.com/\u0000' }],
      ['post', '/applications', { ...applicationInput, [field]: 'https://example.com/\u0000' }],
      ['patch', `/applications/${applicationId}`, { [field]: 'https://example.com/\u0000' }],
    ] as const),
    ['patch', `/opportunities/${opportunityId}/archive`, { archiveReason: 'reason\u0000' }],
    ['post', `/applications/${applicationId}/notes`, { content: 'note\u0000' }],
    ['patch', `/applications/${applicationId}/notes/${noteId}`, { content: 'note\u0000' }],
    ['post', '/applications', { ...applicationInput, resumeId: 'id\u0000' }],
    ['patch', `/applications/${applicationId}/resume`, { resumeId: 'id\u0000' }],
    ['post', '/applications', { ...applicationInput, timeZone: 'UTC\u0000' }],
    ['post', '/applications', { ...applicationInput, appliedAt: '2020-01-01\u0000' }],
    ['patch', `/applications/${applicationId}`, { appliedAt: '2020-01-01\u0000' }],
    ['patch', `/applications/${applicationId}/status`, { status: 'HIRED\u0000' }],
  ] as const;

  it.each(nulBodies)('rejects NUL text: %s %s %j', async (method, path, body) => {
    const before = await snapshot();

    await request(app.getHttpServer())[method](path).set('Cookie', cookie).set('Origin', origin)
      .send(body).expect(400);

    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['patch', '/opportunities/id%00', { title: 'Changed' }],
    ['delete', '/opportunities/id%00', {}],
    ['patch', '/opportunities/id%00/archive', {}],
    ['patch', '/opportunities/id%00/reopen', {}],
    ...['', '/timeline', '/notes'].map((suffix) => ['get', `/applications/id%00${suffix}`, {}]),
    ['patch', '/applications/id%00', { title: 'Changed' }],
    ['delete', '/applications/id%00', {}],
    ['patch', '/applications/id%00/status', { status: 'HIRED' }],
    ['post', '/applications/id%00/status/undo', {}],
    ['patch', '/applications/id%00/resume', { resumeId: null }],
    ['post', '/applications/id%00/notes', { content: 'Note' }],
    ['patch', `/applications/${applicationId}/notes/id%00`, { content: 'Note' }],
    ['delete', `/applications/${applicationId}/notes/id%00`, {}],
    ['patch', `/applications/id%00/notes/${noteId}`, { content: 'Note' }],
    ['delete', `/applications/id%00/notes/${noteId}`, {}],
    ['get', '/resumes/id%00', {}],
    ['get', '/resumes/id%00/download', {}],
    ['delete', '/resumes/id%00', {}],
  ] as [Method, string, object][])('rejects NUL route IDs: %s %s', async (method, path, body) => {
    const before = await snapshot();

    await request(app.getHttpServer())[method](path).set('Cookie', cookie).set('Origin', origin)
      .send(body).expect(400);

    expect(await snapshot()).toEqual(before);
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const mutations: [Method, string, object][] = [
    ['post', '/opportunities', { title: 'Blocked' }],
    ['patch', `/opportunities/${opportunityId}`, { title: 'Blocked' }],
    ['patch', `/opportunities/${opportunityId}/archive`, {}],
    ['patch', `/opportunities/${opportunityId}/reopen`, {}],
    ['delete', `/opportunities/${opportunityId}`, {}],
    ['post', '/applications', applicationInput],
    ['patch', `/applications/${applicationId}`, { title: 'Blocked' }],
    ['patch', `/applications/${applicationId}/status`, { status: 'HIRED' }],
    ['post', `/applications/${applicationId}/status/undo`, {}],
    ['patch', `/applications/${applicationId}/resume`, { resumeId }],
    ['post', `/applications/${applicationId}/notes`, { content: 'Blocked' }],
    ['patch', `/applications/${applicationId}/notes/${noteId}`, { content: 'Blocked' }],
    ['delete', `/applications/${applicationId}/notes/${noteId}`, {}],
    ['delete', `/applications/${applicationId}`, {}],
    ['delete', `/resumes/${resumeId}`, {}],
  ];

  it.each(mutations)('blocks untrusted mutations before persistence: %s %s', async (method, path, body) => {
    const before = await snapshot();

    await request(app.getHttpServer())[method](path).set('Cookie', cookie)
      .set('Origin', 'https://untrusted.example').send(body).expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it.each([
    'null', 'not an origin', `${origin}/path`, `${origin}/`, `${origin}?query`, `${origin}#fragment`,
    'https://localhost:5173', 'http://localhost:5174', 'http://localhost:5173.evil.example',
    'http://localhost:5173@evil.example', 'http://user@localhost:5173', `${origin}, ${origin}`,
  ])('rejects an invalid or mismatched origin: %s', async (untrusted) => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set('Origin', untrusted).send({ title: 'Blocked' }).expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it.each([
    {},
    { Referer: `${origin}/opportunities` },
    { 'Sec-Fetch-Site': 'same-origin' },
    { Referer: `${origin}/opportunities`, 'Sec-Fetch-Site': 'same-origin' },
  ])('rejects missing Origin regardless of complementary headers: %j', async (headers) => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set(headers).send({ title: 'Blocked' }).expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it.each(mutations)('requires Origin for every mutation: %s %s', async (method, path, body) => {
    const before = await snapshot();

    await request(app.getHttpServer())[method](path).set('Cookie', cookie).send(body).expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it('requires Origin for multipart uploads', async () => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/resumes').set('Cookie', cookie)
      .attach('file', createPdf(), 'resume.pdf').expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it('blocks URL-encoded cross-origin requests without creating an opportunity', async () => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set('Origin', 'https://untrusted.example').type('form').send({ title: 'Blocked' }).expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it('rejects NUL in URL-encoded optional fields without persistence', async () => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set('Origin', origin).type('form').send({ title: 'Role', company: 'company\u0000' }).expect(400);

    expect(await snapshot()).toEqual(before);
  });

  it('blocks multipart cross-origin uploads without creating a resume', async () => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/resumes').set('Cookie', cookie)
      .set('Origin', 'https://untrusted.example').attach('file', createPdf(), 'resume.pdf').expect(403);

    expect(await snapshot()).toEqual(before);
  });

  it('rejects a multipart filename containing NUL without persistence', async () => {
    const before = await snapshot();

    await request(app.getHttpServer()).post('/resumes').set('Cookie', cookie)
      .set('Origin', origin).attach('file', createPdf(), 'resume\u0000.pdf').expect(400);

    expect(await snapshot()).toEqual(before);
  });

  it('preserves Unicode text and binary PDF NUL bytes for trusted mutations', async () => {
    const title = 'Ação 日本語 👩🏽‍💻 e\u0301';
    const url = 'https://example.com/ação/日本語';
    const created = await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set('Origin', origin).send({ title, company: title, url }).expect(201);
    const form = await request(app.getHttpServer()).post('/opportunities').set('Cookie', cookie)
      .set('Origin', origin).type('form').send({ title }).expect(201);
    const pdf = createXrefStreamPdf();
    const resume = await request(app.getHttpServer()).post('/resumes').set('Cookie', cookie)
      .set('Origin', origin).attach('file', pdf, 'Currículo 日本語.pdf').expect(201);

    expect(created.body).toMatchObject({ title, company: title, url });
    expect(form.body.title).toBe(title);
    const stored = await prisma.resume.findUniqueOrThrow({ where: { id: resume.body.id } });
    expect(stored.fileName).toBe('Currículo 日本語.pdf');
    expect(Buffer.from(stored.content)).toEqual(pdf);

    const application = await request(app.getHttpServer()).post('/applications').set('Cookie', cookie)
      .set('Origin', origin).send({ ...applicationInput, title, company: title, url }).expect(201);
    const note = await request(app.getHttpServer()).post(`/applications/${application.body.id}/notes`)
      .set('Cookie', cookie).set('Origin', origin).send({ content: title }).expect(201);
    const archived = await request(app.getHttpServer()).patch(`/opportunities/${created.body.id}/archive`)
      .set('Cookie', cookie).set('Origin', origin).send({ archiveReason: title }).expect(200);

    expect(application.body).toMatchObject({ title, company: title, url });
    expect(note.body.content).toBe(title);
    expect(archived.body.archiveReason).toBe(title);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('permits trusted CORS preflight for %s', async (method) => {
    const response = await request(app.getHttpServer()).options('/opportunities')
      .set('Origin', origin).set('Access-Control-Request-Method', method)
      .set('Access-Control-Request-Headers', 'content-type').expect(204);

    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    expect(response.headers['access-control-allow-methods'].split(',')).toContain(method);
    expect(response.headers['access-control-allow-headers']).toBe('content-type');
  });

  it('keeps authenticated reads available with an untrusted or absent Origin', async () => {
    await request(app.getHttpServer()).get('/opportunities').set('Cookie', cookie).expect(200);
    await request(app.getHttpServer()).get('/opportunities').set('Cookie', cookie)
      .set('Origin', 'https://untrusted.example').expect(200);
  });

  it('does not grant CORS permission to an untrusted preflight', async () => {
    const response = await request(app.getHttpServer()).options('/resumes')
      .set('Origin', 'https://untrusted.example').set('Access-Control-Request-Method', 'POST').expect(204);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each(['name', 'image'])('rejects NUL in auth user %s without creating an account', async (field) => {
    const email = `${randomUUID()}@example.com`;

    const response = await request(app.getHttpServer()).post('/api/auth/sign-up/email').set('Origin', origin)
      .send({ name: 'Security Test', email, password: 'Test-password-123!', [field]: 'text\u0000' });
    const stored = await prisma.user.findUnique({ where: { email } });
    if (stored) {
      await prisma.user.delete({ where: { id: stored.id } });
    }

    expect(response.status).toBe(400);
    expect(stored).toBeNull();
  });

  it.each(['name', 'image'])('rejects NUL in auth user updates to %s', async (field) => {
    const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    await request(app.getHttpServer()).post('/api/auth/update-user').set('Cookie', cookie).set('Origin', origin)
      .send({ [field]: 'text\u0000' }).expect(400);

    expect(await prisma.user.findUniqueOrThrow({ where: { id: userId } })).toEqual(before);
  });

  it.each([
    ['/api/auth/revoke-session', { token: 'token\u0000' }],
    ['/api/auth/unlink-account', { accountId: 'id\u0000' }],
    ['/api/auth/reset-password', { token: 'token\u0000', newPassword: 'New-password-123!' }],
  ])('rejects NUL in auth database identifiers: %s', async (path, body) => {
    const before = await prisma.session.findMany({ where: { userId }, orderBy: { id: 'asc' } });

    await request(app.getHttpServer()).post(path).set('Cookie', cookie).set('Origin', origin).send(body).expect(400);

    expect(await prisma.session.findMany({ where: { userId }, orderBy: { id: 'asc' } })).toEqual(before);
  });
});
