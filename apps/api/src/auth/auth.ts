import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { prismaAdapter } from '@better-auth/prisma-adapter';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { containsNul } from '../common/no-nul.pipe.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export function getAuthOptions() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must contain at least 32 characters');
  }
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!baseURL || !URL.canParse(baseURL) || !['http:', 'https:'].includes(new URL(baseURL).protocol)) {
    throw new Error('BETTER_AUTH_URL must be an HTTP(S) URL');
  }
  const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? '').split(',').map((value) => value.trim());
  if (trustedOrigins.some((value) => {
    if (!value || value.includes('*') || !URL.canParse(value)) {
      return true;
    }
    const url = new URL(value);
    return !['http:', 'https:'].includes(url.protocol) || value !== url.origin;
  })) {
    throw new Error('BETTER_AUTH_TRUSTED_ORIGINS must contain explicit HTTP(S) origins');
  }

  return {
    appName: 'Nexo',
    baseURL,
    secret,
    trustedOrigins,
    hooks: {
      before: createAuthMiddleware(async (context) => {
        // These default auth inputs reach text columns or database lookups. Passwords are hashed instead.
        const fields = ['name', 'email', 'image', 'token', 'accountId', 'userId', 'providerId'];
        for (const input of [context.body, context.query, context.params]) {
          if (fields.some((field) => containsNul(input?.[field]))) {
            throw new APIError('BAD_REQUEST', { message: 'Text must not contain NUL characters' });
          }
        }
      }),
    },
    emailAndPassword: { enabled: true },
    advanced: {
      disableCSRFCheck: false,
      disableOriginCheck: false,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' as const },
    },
  } satisfies BetterAuthOptions;
}

export function createAuth(prisma: PrismaService) {
  return betterAuth({
    ...getAuthOptions(),
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
  });
}
