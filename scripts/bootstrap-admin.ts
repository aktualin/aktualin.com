/**
 * Creates (or promotes) the first Sign in with Vercel administrator.
 *
 *   npm run user:admin -- private.adamhavva@gmail.com "Adam Havva"
 *
 * There is no password: the row is an invite. The first Vercel login whose
 * email matches will bind its OIDC `sub` to this account.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const email = (process.argv[2] ?? process.env.BOOTSTRAP_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const name = (process.argv[3] ?? process.env.BOOTSTRAP_ADMIN_NAME ?? "").trim();

  if (!email) {
    throw new Error(
      "Usage: npm run user:admin -- <email> [name]\nOr set BOOTSTRAP_ADMIN_EMAIL.",
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, role: true },
  });

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: {
        role: "ADMIN",
        isActive: true,
        ...(name ? { name } : {}),
      },
    });
    console.log(`Promoted existing account ${email} (${existing.id}) to ADMIN.`);
    return;
  }

  const created = await prisma.user.create({
    data: {
      email,
      name: name || email.split("@")[0],
      role: "ADMIN",
      isActive: true,
    },
    select: { id: true },
  });
  console.log(`Created ADMIN ${email} (${created.id}). Sign in with Vercel to bind it.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
