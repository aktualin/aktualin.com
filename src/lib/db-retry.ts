// Supabase's pooler closes sockets that sit unused for a while — a laptop going
// to sleep, a quiet gap between requests — and the very first query on such a
// socket fails with "Server has closed the connection" (P1017). The pool then
// drops the dead client and the next query succeeds, so it is a transient,
// one-shot fault that only reads may repeat: a write that failed this way might
// already have been committed, so it is surfaced instead of retried.

const CONNECTION_ERROR_HINTS = [
  "Server has closed the connection",
  "Connection terminated",
  "Connection ended unexpectedly",
  "Client has encountered a connection error",
  "timeout expired when trying to connect",
  "ECONNRESET",
  "EPIPE",
];

const CONNECTION_ERROR_CODES = new Set([
  "P1001", // could not connect to the database
  "P1002", // database unreachable, timed out
  "P1017", // server has closed the connection
  "P2024", // timed out getting a connection from the pool
  "ECONNRESET",
  "ECONNREFUSED",
]);

export function isDroppedConnection(error: unknown): boolean {
  let current: unknown = error;
  // Prisma wraps the driver error, and the cause may carry the real message.
  for (let depth = 0; current && depth < 3; depth += 1) {
    if (typeof current === "object" && current !== null) {
      const { code, message } = current as { code?: unknown; message?: unknown };
      if (typeof code === "string" && CONNECTION_ERROR_CODES.has(code)) return true;
      if (
        typeof message === "string" &&
        CONNECTION_ERROR_HINTS.some((hint) => message.includes(hint))
      ) {
        return true;
      }
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

async function withConnectionRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isDroppedConnection(error)) throw error;
    // Give the pool a moment to throw the dead client away before retrying.
    await new Promise((resolve) => setTimeout(resolve, 200));
    return run(); // a second failure propagates to the caller
  }
}

const READ_METHOD = /^(find|count|aggregate|groupBy)/;

function withReadRetry<T extends object>(delegate: T): T {
  return new Proxy(delegate, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (
        typeof value !== "function" ||
        typeof prop !== "string" ||
        !READ_METHOD.test(prop)
      ) {
        return value;
      }
      const method = value as (...args: unknown[]) => Promise<unknown>;
      return (...args: unknown[]) => withConnectionRetry(() => method.apply(target, args));
    },
  });
}

// Wraps a PrismaClient so reads transparently survive a connection the pooler
// has closed underneath them. Everything else — $transaction, $queryRaw, writes
// — is passed through untouched.
export function withRetry<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (typeof prop !== "string" || prop.startsWith("$") || prop.startsWith("_")) return value;
      if (typeof value === "object" && value !== null) return withReadRetry(value);
      return value;
    },
  });
}
