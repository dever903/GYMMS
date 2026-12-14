import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { createDevMemoryDb } from './dev-memory-db';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

const useDevMemoryDb =
  process.env.NODE_ENV === 'development' && process.env.DEV_IN_MEMORY_DB === 'true';

function initPrismaClient(): PrismaClient {
  if (useDevMemoryDb) {
    console.info('[GYM OS API] DEV_IN_MEMORY_DB=true -> using dev-only in-memory test database (no PostgreSQL required).');
    return createDevMemoryDb() as unknown as PrismaClient;
  }

  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

export const prisma = globalForPrisma.prisma ?? initPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
