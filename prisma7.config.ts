import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrate runs over the session-mode pooler (DIRECT_URL); the app runtime
    // talks to the transaction-mode pooler (DATABASE_URL) via the pg adapter.
    url: env("DIRECT_URL"),
  },
});
