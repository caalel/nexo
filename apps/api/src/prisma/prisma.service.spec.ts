import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaModule } from './prisma.module.js';
import { PrismaService } from './prisma.service.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Prisma lifecycle', () => {
  it('connects on initialization and disconnects when the Nest context closes', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@127.0.0.1:5432/test');
    const context = await Test.createTestingModule({ imports: [PrismaModule] }).compile();
    const prisma = context.get(PrismaService);
    const connect = vi.spyOn(prisma, '$connect').mockResolvedValue();
    const disconnect = vi.spyOn(prisma, '$disconnect').mockResolvedValue();

    try {
      await context.init();
      expect(connect).toHaveBeenCalledOnce();
    } finally {
      await context.close();
    }

    expect(disconnect).toHaveBeenCalledOnce();
  });

  it('rejects startup when DATABASE_URL is missing', async () => {
    vi.stubEnv('DATABASE_URL', undefined);

    await expect(
      Test.createTestingModule({ imports: [PrismaModule] }).compile(),
    ).rejects.toThrow('DATABASE_URL must be configured');
  });

  it('propagates connection failures during initialization', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://test:test@127.0.0.1:5432/test');
    const context = await Test.createTestingModule({ imports: [PrismaModule] }).compile();
    const prisma = context.get(PrismaService);
    vi.spyOn(prisma, '$connect').mockRejectedValue(new Error('Database unavailable'));
    vi.spyOn(prisma, '$disconnect').mockResolvedValue();

    try {
      await expect(prisma.onModuleInit()).rejects.toThrow('Database unavailable');
    } finally {
      await context.close();
    }
  });
});
