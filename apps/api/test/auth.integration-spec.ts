import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Authentication (PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const origin = 'http://localhost:5173';
  const password = 'Nexo-test-password-123!';

  beforeAll(async () => {
    loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
    const { getTestDatabaseConfiguration } = await import(new URL('../scripts/test-database.mjs', import.meta.url).href);
    process.env.DATABASE_URL = getTestDatabaseConfiguration(process.env).databaseUrl;
    app = await NestFactory.create(AppModule, { bodyParser: false, logger: false, abortOnError: false });
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    try {
      if (userIds.length) {
        await prisma.$executeRaw`DELETE FROM "user" WHERE id IN (${Prisma.join(userIds)})`;
      }
    } finally {
      await app?.close();
    }
  });

  async function signUp() {
    const email = `auth-${randomUUID()}@example.com`;
    const response = await request(app.getHttpServer())
      .post('/api/auth/sign-up/email')
      .set('Origin', origin)
      .send({ name: 'Nexo Test', email, password });
    if (response.body.user?.id) {
      userIds.push(response.body.user.id);
    }
    expect(response.status).toBe(200);
    const cookies = response.headers['set-cookie'] as unknown as string[];
    expect(cookies, 'Sign-up must return a Set-Cookie array').toBeInstanceOf(Array);
    expect(cookies.length, 'Sign-up must return at least one cookie').toBeGreaterThan(0);
    return { response, email, cookie: cookies.map((value) => value.split(';')[0]).join('; ') };
  }

  it('keeps the existing root endpoint public', async () => {
    await request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');
  });

  it('rejects access to a protected endpoint without a session', async () => {
    await request(app.getHttpServer()).get('/me').expect(401);
  });

  it('registers a user, stores a password hash and issues an HttpOnly cookie', async () => {
    const { response, email, cookie } = await signUp();
    expect(response.body.user).toMatchObject({ email, name: 'Nexo Test' });
    expect((response.headers['set-cookie'] as unknown as string[]).join(';')).toContain('HttpOnly');
    const accounts = await prisma.$queryRaw<{ password: string }[]>`SELECT password FROM account WHERE "userId" = ${response.body.user.id}`;
    expect(accounts[0].password).toBeTruthy();
    expect(accounts[0].password).not.toBe(password);
    const me = await request(app.getHttpServer()).get('/me').set('Cookie', cookie).expect(200);
    expect(me.body.user.id).toBe(response.body.user.id);
  });

  it('logs in with email/password and recovers the current session', async () => {
    const { email } = await signUp();
    const login = await request(app.getHttpServer()).post('/api/auth/sign-in/email')
      .set('Origin', origin).send({ email, password }).expect(200);
    const cookies = login.headers['set-cookie'] as unknown as string[];
    const cookie = cookies.map((value) => value.split(';')[0]).join('; ');
    const session = await request(app.getHttpServer()).get('/api/auth/get-session')
      .set('Cookie', cookie).expect(200);
    expect(session.body.user.email).toBe(email);
  });

  it('invalidates the session on logout, including replay of the old cookie', async () => {
    const { cookie } = await signUp();
    await request(app.getHttpServer()).post('/api/auth/sign-out')
      .set('Origin', origin).set('Cookie', cookie).send({}).expect(200);
    await request(app.getHttpServer()).get('/me').set('Cookie', cookie).expect(401);
    const session = await request(app.getHttpServer()).get('/api/auth/get-session')
      .set('Cookie', cookie).expect(200);
    expect(session.body).toBeNull();
  });

  it('rejects invalid credentials without issuing a session cookie', async () => {
    const { email } = await signUp();
    const response = await request(app.getHttpServer()).post('/api/auth/sign-in/email')
      .set('Origin', origin).send({ email, password: 'incorrect-password' }).expect(401);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('rejects registration from an untrusted origin', async () => {
    const email = `blocked-${randomUUID()}@example.com`;
    expect(await prisma.user.count({ where: { email } })).toBe(0);
    expect(await prisma.account.count({ where: { user: { email } } })).toBe(0);
    expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);

    try {
      const response = await request(app.getHttpServer()).post('/api/auth/sign-up/email')
        .set('Origin', 'http://untrusted.example')
        .send({ name: 'Nexo Test', email, password });

      expect(response.status).toBe(403);
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(await prisma.user.count({ where: { email } })).toBe(0);
      expect(await prisma.account.count({ where: { user: { email } } })).toBe(0);
      expect(await prisma.session.count({ where: { user: { email } } })).toBe(0);
    } finally {
      await prisma.user.deleteMany({ where: { email } });
    }
  });

  it('returns no current session without a cookie', async () => {
    const response = await request(app.getHttpServer()).get('/api/auth/get-session').expect(200);
    expect(response.body).toBeNull();
  });

  it('allows credentialed browser requests only for the configured frontend origin', async () => {
    const allowed = await request(app.getHttpServer()).options('/api/auth/sign-in/email')
      .set('Origin', origin).set('Access-Control-Request-Method', 'POST');
    expect(allowed.headers['access-control-allow-origin']).toBe(origin);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    const blocked = await request(app.getHttpServer()).options('/api/auth/sign-in/email')
      .set('Origin', 'http://untrusted.example').set('Access-Control-Request-Method', 'POST');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});
