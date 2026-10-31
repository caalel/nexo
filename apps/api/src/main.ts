import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { getAuthOptions } from './auth/auth.js';

async function bootstrap() {
  const envFile = new URL('../../../.env', import.meta.url);
  if (existsSync(envFile)) loadEnvFile(fileURLToPath(envFile));

  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.enableCors({ origin: getAuthOptions().trustedOrigins, credentials: true });
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
