import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { withRetry } from "@/lib/db-retry";

// One client per process: each instance opens its own connection pool, and the
// dev server would otherwise create a new one on every hot reload.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaRetried?: PrismaClient;
};

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    // Fail fast instead of hanging when the pooler is slow or the socket is
    // already gone: a stuck query blocks the whole "use cache" render, which is
    // how a dropped connection used to show up as a prerender timeout.
    connectionTimeoutMillis: 10_000,
    // Recycle idle sockets promptly so they cannot outlive the pooler's own
    // idle timeout and get handed out already closed.
    idleTimeoutMillis: 10_000,
    application_name: "aktualin",
  });
  return new PrismaClient({ adapter });
}

// Reads retry once when the pooler has closed a socket underneath them;
// see src/lib/db-retry.ts. Both the client and its wrapper are per-process
// singletons — otherwise every hot reload would open another pool, or stack a
// second retry proxy on top of the first.
const base = globalForPrisma.prisma ?? (globalForPrisma.prisma = createPrismaClient());

export const prisma =
  globalForPrisma.prismaRetried ?? (globalForPrisma.prismaRetried = withRetry(base));
