import { ForbiddenException } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { vi } from 'vitest';
import { BusinessOriginGuard } from './business-origin.guard.js';

describe('BusinessOriginGuard', () => {
  let guard: BusinessOriginGuard;

  beforeEach(() => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'a-local-test-secret-with-at-least-32-characters');
    vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
    vi.stubEnv('BETTER_AUTH_TRUSTED_ORIGINS', 'http://localhost:5173,https://nexo.example');
    guard = new BusinessOriginGuard();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('requires an exact trusted Origin for %s', (method) => {
    for (const origin of ['http://localhost:5173', 'https://nexo.example']) {
      const context = new ExecutionContextHost([{ method, headers: { origin } }]);

      expect(guard.canActivate(context)).toBe(true);
    }

    for (const origin of [undefined, '', 'null', 'https://nexo.example:444', 'http://nexo.example', 'https://nexo.example.evil']) {
      const context = new ExecutionContextHost([{ method, headers: { origin } }]);

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    }
  });

  it.each(['GET', 'HEAD', 'OPTIONS'])('preserves %s without an Origin requirement', (method) => {
    const context = new ExecutionContextHost([{ method, headers: {} }]);

    expect(guard.canActivate(context)).toBe(true);
  });
});
