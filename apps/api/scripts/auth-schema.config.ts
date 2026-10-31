import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { betterAuth } from 'better-auth';
import { getAuthOptions } from '../src/auth/auth.js';

loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));

// The CLI's --adapter flag generates the schema without constructing a Prisma client.
export const auth = betterAuth(getAuthOptions());
