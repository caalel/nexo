import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { PrismaService } from '../dist/prisma/prisma.service.js';

const app = await NestFactory.createApplicationContext(AppModule, { logger: false });

try {
  const prisma = app.get(PrismaService);
  const rows = await prisma.$queryRaw`SELECT 1 AS result`;
  if (rows[0]?.result !== 1) {
    throw new Error('Unexpected database response');
  }
  console.log('Prisma connection successful: SELECT 1 returned 1.');
} finally {
  await app.close();
}
