import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createPdf, createXrefStreamPdf } from './fixtures/pdf.js';

describe('Resumes (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: { id: string; cookie: string };
  const userIds: string[] = [];
  const pdf = createPdf();
  const maxSize = 5_000_000;

  async function register() {
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', 'http://localhost:5173')
      .send({ name: 'Resumes Test', email: `${randomUUID()}@example.com`, password: 'Test-password-123!' });
    if (response.body.user?.id) {
      userIds.push(response.body.user.id);
    }
    expect(response.status).toBe(200);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies.length).toBeGreaterThan(0);
    return { id: response.body.user.id as string, cookie: cookies.map((cookie) => cookie.split(';')[0]).join('; ') };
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

  function upload(content = pdf, filename = 'resume.pdf', cookie = owner.cookie) {
    return request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', cookie)
      .attach('file', content, { filename, contentType: 'application/pdf' });
  }

  it('uploads a PDF, preserves metadata and bytes, and permits duplicate names and content', async () => {
    const first = await upload().expect(201);
    const second = await upload().expect(201);

    expect(first.body).toEqual({
      id: expect.any(String), fileName: 'resume.pdf', fileSize: pdf.length, createdAt: expect.any(String),
    });
    expect(second.body.id).not.toBe(first.body.id);
    for (const response of [first, second]) {
      const stored = await prisma.resume.findUniqueOrThrow({ where: { id: response.body.id } });
      expect(stored.userId).toBe(owner.id);
      expect(stored.fileName).toBe('resume.pdf');
      expect(stored.fileSize).toBe(pdf.length);
      expect(stored.createdAt.toISOString()).toBe(response.body.createdAt);
      expect(Buffer.from(stored.content)).toEqual(pdf);
    }
  });

  it('screens basic PDF structure using bytes rather than client MIME type or extension', async () => {
    const response = await request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .attach('file', pdf, { filename: 'original.txt', contentType: 'text/plain' }).expect(201);

    expect(response.body.fileName).toBe('original.txt');
  });

  it('round trips a PDF containing binary cross-reference stream bytes', async () => {
    const content = createXrefStreamPdf();
    const { body } = await upload(content).expect(201);

    const downloaded = await request(app.getHttpServer()).get(`/resumes/${body.id}/download`)
      .set('Cookie', owner.cookie).expect(200);

    expect(downloaded.body).toEqual(content);
  });

  it('rejects missing, multiple and unexpected file fields without persisting records', async () => {
    const count = await prisma.resume.count({ where: { userId: owner.id } });

    await request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(400);
    await request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .attach('file', pdf, 'one.pdf').attach('file', pdf, 'two.pdf').expect(400);
    await request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .attach('other', pdf, 'resume.pdf').expect(400);

    expect(await prisma.resume.count({ where: { userId: owner.id } })).toBe(count);
  });

  it.each([Buffer.alloc(0), Buffer.from('not a PDF'), Buffer.from('%PDF-1.7\ninvalid\n%%EOF')])
    ('rejects empty content or content failing basic PDF structural screening %#', async (content) => {
      const count = await prisma.resume.count({ where: { userId: owner.id } });

      const { body } = await upload(content).expect(400);

      expect(body).toMatchObject({ statusCode: 400, error: 'Bad Request', message: expect.any(String) });
      expect(await prisma.resume.count({ where: { userId: owner.id } })).toBe(count);
    });

  it('accepts valid PDFs immediately below and at 5 MB, and rejects one byte more without persistence', async () => {
    for (const size of [maxSize - 1, maxSize]) {
      const content = createPdf(size);
      const { body } = await upload(content).expect(201);

      expect(body.fileSize).toBe(size);
      expect(Buffer.from((await prisma.resume.findUniqueOrThrow({ where: { id: body.id } })).content).equals(content)).toBe(true);
    }

    const query = {
      where: { userId: owner.id },
      orderBy: { id: 'asc' as const },
      select: { id: true, fileName: true, fileSize: true, createdAt: true },
    };
    const before = await prisma.resume.findMany(query);

    const rejected = await upload(createPdf(maxSize + 1)).expect(413);

    expect(rejected.body).toMatchObject({ statusCode: 413, message: expect.any(String) });
    expect(await prisma.resume.findMany(query)).toEqual(before);
  });

  it('lists only owned metadata newest first, breaks timestamp ties by descending ID and returns an empty array', async () => {
    const isolated = await register();
    const other = await register();
    const empty = await request(app.getHttpServer()).get('/resumes').set('Cookie', isolated.cookie).expect(200);
    expect(empty.body).toEqual([]);
    const createdAt = new Date('2026-01-01T12:00:00Z');
    const records = [
      { id: `a-${randomUUID()}`, userId: isolated.id, createdAt },
      { id: `z-${randomUUID()}`, userId: isolated.id, createdAt },
      { id: randomUUID(), userId: isolated.id, createdAt: new Date('2026-01-02T12:00:00Z') },
      { id: randomUUID(), userId: other.id, createdAt },
    ];
    await prisma.resume.createMany({ data: records.map((record) => ({ ...record, fileName: 'cv.pdf', fileSize: pdf.length, content: pdf })) });

    const { body } = await request(app.getHttpServer()).get('/resumes').set('Cookie', isolated.cookie).expect(200);

    expect(body).toEqual([records[2], records[1], records[0]].map((record) => ({
      id: record.id, fileName: 'cv.pdf', fileSize: pdf.length, createdAt: record.createdAt.toISOString(),
    })));
  });

  it('retrieves only metadata and downloads the exact original bytes with private attachment headers', async () => {
    const uploaded = await upload().expect(201);
    const path = `/resumes/${uploaded.body.id}`;

    const metadata = await request(app.getHttpServer()).get(path).set('Cookie', owner.cookie).expect(200);
    const download = await request(app.getHttpServer()).get(`${path}/download`).set('Cookie', owner.cookie).expect(200);

    expect(metadata.body).toEqual(uploaded.body);
    expect(download.body).toEqual(pdf);
    expect(download.headers['content-type']).toBe('application/pdf');
    expect(download.headers['content-length']).toBe(String(pdf.length));
    expect(download.headers['content-disposition']).toContain('attachment;');
    expect(download.headers['content-disposition']).toContain('resume.pdf');
    expect(download.headers['cache-control']).toContain('no-store');
    expect(download.headers['cache-control']).toContain('private');
  });

  it('preserves Unicode names and encodes unsafe characters in download headers', async () => {
    const fileName = 'Currículo "2026"; 50%.pdf';
    const { body } = await upload(pdf, fileName).expect(201);
    expect(body.fileName).toBe(fileName);
    const originalDownload = await request(app.getHttpServer()).get(`/resumes/${body.id}/download`)
      .set('Cookie', owner.cookie).expect(200);
    const originalDisposition = originalDownload.headers['content-disposition'] as string;
    expect(decodeURIComponent(originalDisposition.split("filename*=UTF-8''")[1])).toBe(fileName);
    const unsafeName = 'cv\r\nX-Injected: yes"\\.pdf';
    await prisma.resume.update({ where: { id: body.id }, data: { fileName: unsafeName } });

    const unicode = await request(app.getHttpServer()).get(`/resumes/${body.id}`).set('Cookie', owner.cookie).expect(200);
    const download = await request(app.getHttpServer()).get(`/resumes/${body.id}/download`).set('Cookie', owner.cookie).expect(200);

    expect(unicode.body.fileName).toBe(unsafeName);
    expect(download.headers['content-disposition']).toContain("filename*=UTF-8''");
    // eslint-disable-next-line no-control-regex -- Explicitly assert that header control characters were removed.
    expect(download.headers['content-disposition']).not.toMatch(/[\r\n\u0000]/);
    expect(decodeURIComponent(download.headers['content-disposition'].split("filename*=UTF-8''")[1]))
      .toBe(unsafeName.replace(/[\r\n]/g, '_'));
    expect(download.headers['x-injected']).toBeUndefined();
    expect(download.body).toEqual(pdf);
  });

  it('permanently deletes a resume and returns 404 on repeated deletion', async () => {
    const { body } = await upload().expect(201);

    const deleted = await request(app.getHttpServer()).delete(`/resumes/${body.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(204);

    expect(deleted.text).toBe('');
    expect(await prisma.resume.findUnique({ where: { id: body.id } })).toBeNull();
    await request(app.getHttpServer()).delete(`/resumes/${body.id}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);
  });

  it('rejects multipart text fields and unsupported query parameters', async () => {
    await request(app.getHttpServer()).post('/resumes').set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie)
      .field('userId', 'another-owner').attach('file', pdf, 'resume.pdf').expect(400);
    await request(app.getHttpServer()).get('/resumes?userId=another-owner').set('Cookie', owner.cookie).expect(400);
  });

  it('returns 404 for nonexistent and foreign resumes for metadata, download and deletion', async () => {
    const other = await register();
    const { body } = await upload(pdf, 'private.pdf', other.cookie).expect(201);

    for (const id of [randomUUID(), body.id]) {
      for (const [method, suffix] of [['get', ''], ['get', '/download'], ['delete', '']] as const) {
        await request(app.getHttpServer())[method](`/resumes/${id}${suffix}`).set('Origin', 'http://localhost:5173').set('Cookie', owner.cookie).expect(404);
      }
    }

    expect(await prisma.resume.findUnique({ where: { id: body.id } })).not.toBeNull();
  });

  it.each([['post', ''], ['get', ''], ['get', '/missing'], ['get', '/missing/download'], ['delete', '/missing']] as const)
    ('requires authentication for %s /resumes%s', async (method, suffix) => {
      await request(app.getHttpServer())[method](`/resumes${suffix}`).set('Origin', 'http://localhost:5173').expect(401);
    });

  it('deletes owned resumes through the database foreign key when their user is deleted', async () => {
    const temporaryOwner = await register();
    const { body } = await upload(pdf, 'cleanup.pdf', temporaryOwner.cookie).expect(201);

    await prisma.user.delete({ where: { id: temporaryOwner.id } });

    expect(await prisma.resume.findUnique({ where: { id: body.id } })).toBeNull();
  });
});
