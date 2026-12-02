import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuthOptions } from './auth.js';

afterEach(() => vi.unstubAllEnvs());

function configureEnvironment() {
  vi.stubEnv('BETTER_AUTH_SECRET', 'a-local-test-secret-with-at-least-32-characters');
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
  vi.stubEnv('BETTER_AUTH_TRUSTED_ORIGINS', 'http://localhost:5173');
}

describe('Authentication configuration', () => {
  it('restores test authentication settings after an environment override', () => {
    vi.stubEnv('BETTER_AUTH_TRUSTED_ORIGINS', 'http://localhost:9999');
    vi.unstubAllEnvs();

    expect(getAuthOptions().trustedOrigins).toEqual(['http://localhost:5173']);
  });

  it('enables email/password and HttpOnly cookies for explicit trusted origins', () => {
    configureEnvironment();
    const options = getAuthOptions();
    expect(options.emailAndPassword.enabled).toBe(true);
    expect(options.advanced.defaultCookieAttributes.httpOnly).toBe(true);
    expect(options.advanced.disableCSRFCheck).toBe(false);
    expect(options.advanced.disableOriginCheck).toBe(false);
    expect(options.trustedOrigins).toEqual(['http://localhost:5173']);
  });

  it('rejects a missing or short signing secret', () => {
    configureEnvironment();
    vi.stubEnv('BETTER_AUTH_SECRET', undefined);
    expect(() => getAuthOptions()).toThrow('BETTER_AUTH_SECRET');
    vi.stubEnv('BETTER_AUTH_SECRET', 'short');
    expect(() => getAuthOptions()).toThrow('BETTER_AUTH_SECRET');
  });

  it('rejects a missing BETTER_AUTH_URL', () => {
    configureEnvironment();
    vi.stubEnv('BETTER_AUTH_URL', undefined);
    expect(() => getAuthOptions()).toThrow('BETTER_AUTH_URL');
  });

  it('rejects an invalid BETTER_AUTH_URL', () => {
    configureEnvironment();
    vi.stubEnv('BETTER_AUTH_URL', 'not-a-url');
    expect(() => getAuthOptions()).toThrow('BETTER_AUTH_URL');
  });

  it('rejects BETTER_AUTH_URL protocols other than HTTP/HTTPS', () => {
    configureEnvironment();
    vi.stubEnv('BETTER_AUTH_URL', 'ftp://localhost:3000');
    expect(() => getAuthOptions()).toThrow('BETTER_AUTH_URL');
  });

  it.each(['*', 'http://*.example.com', 'http://localhost:5173/path', 'null', ''])(
    'rejects a permissive or invalid trusted origin: %s', (origin) => {
      configureEnvironment();
      vi.stubEnv('BETTER_AUTH_TRUSTED_ORIGINS', origin);
      expect(() => getAuthOptions()).toThrow('BETTER_AUTH_TRUSTED_ORIGINS');
    },
  );
});
