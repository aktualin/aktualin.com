/**
 * Creates (or promotes) a Supabase Auth account and its ADMIN metadata row.
 *
 *   npm run user:admin -- private.adamhavva@gmail.com "Adam Havva" [password]
 *
 * Without a password a random one is generated and printed once. Supabase Auth
 * holds the credential; public."User" is metadata keyed by the auth UUID.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

function admin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function findAuthUser(supabase: ReturnType<typeof admin>, email: string) {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
  }
}

async function main() {
  const email = (process.argv[2] ?? process.env.BOOTSTRAP_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const name = (process.argv[3] ?? process.env.BOOTSTRAP_ADMIN_NAME ?? "").trim();
  const passwordArg = (process.argv[4] ?? "").trim();

  if (!email) {
    throw new Error(
      "Usage: npm run user:admin -- <email> [name] [password]\nOr set BOOTSTRAP_ADMIN_EMAIL.",
    );
  }

  const supabase = admin();
  let authUser = await findAuthUser(supabase, email);
  let password: string | null = null;

  if (!authUser) {
    password = passwordArg || randomBytes(9).toString("base64url");
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name: name || email.split("@")[0] },
    });
    if (error) throw new Error(`createUser: ${error.message}`);
    authUser = data.user;
    console.log(`Created Supabase Auth user ${email} (${authUser.id}).`);
  } else {
    console.log(`Supabase Auth user ${email} already exists (${authUser.id}).`);
    if (passwordArg) {
      const { error } = await supabase.auth.admin.updateUserById(authUser.id, {
        password: passwordArg,
      });
      if (error) throw new Error(`updateUserById: ${error.message}`);
      console.log("Password reset.");
    }
  }

  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, role: true },
  });

  if (existing) {
    if (existing.id !== authUser.id) {
      await prisma.user.update({ where: { id: existing.id }, data: { id: authUser.id } });
    }
    await prisma.user.update({
      where: { id: authUser.id },
      data: { role: "ADMIN", isActive: true, ...(name ? { name } : {}) },
    });
    console.log(`Promoted ${email} to ADMIN (metadata ${authUser.id}).`);
  } else {
    await prisma.user.create({
      data: {
        id: authUser.id,
        email,
        name: name || email.split("@")[0],
        role: "ADMIN",
        isActive: true,
      },
    });
    console.log(`Created ADMIN metadata for ${email} (${authUser.id}).`);
  }

  if (password) {
    console.log(`\nPassword (shown once): ${password}`);
    console.log("Change it after the first sign-in.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
