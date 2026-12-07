import "dotenv/config";
import { stdin, stdout } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";

// Bootstraps a password for one of the seeded accounts. Passwords never live in
// the seed or in git: run this once per user, on a machine that can reach the
// database.
//
//   npm run user:password -- redaksi@aktualin.com
//
// It also bumps sessionVersion, so every token issued before the password
// change stops working immediately.

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// When stdin is a pipe (CI, one-liners) read it once and treat each line as an
// answer; when it is a terminal, read keystrokes in raw mode so nothing echoes.
let pipedAnswers: string[] | null = null;

async function readPipedAnswers() {
  stdin.setEncoding("utf8");
  const chunks: string[] = [];
  for await (const chunk of stdin) chunks.push(chunk as string);
  return chunks.join("").split(/\r?\n/);
}

function promptHidden(prompt: string): Promise<string> {
  stdout.write(prompt);

  if (pipedAnswers) {
    const answer = pipedAnswers.shift() ?? "";
    stdout.write("\n");
    return Promise.resolve(answer);
  }

  return new Promise((resolve) => {
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n" || char === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          stdout.write("\n");
          process.exit(1);
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npm run user:password -- <email>");
    process.exit(1);
  }

  if (!stdin.isTTY) {
    pipedAnswers = await readPipedAnswers();
  }

  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: { id: true, name: true, email: true },
  });

  if (!user) {
    console.error(`Tidak ada pengguna dengan email ${email}`);
    process.exit(1);
  }

  const password = await promptHidden(`Kata sandi baru untuk ${user.email}: `);
  if (password.length < 10) {
    console.error("Gunakan minimal 10 karakter.");
    process.exit(1);
  }

  const confirm = await promptHidden("Ulangi: ");
  if (password !== confirm) {
    console.error("Kata sandi tidak sama.");
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(password),
      sessionVersion: { increment: 1 },
    },
  });

  // Bumping sessionVersion kills outstanding access tokens; revoking the refresh
  // rows stops them being silently re-minted.
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  console.log(`Kata sandi diatur untuk ${user.name} <${user.email}>. Sesi lama dicabut.`);
}

main().finally(() => prisma.$disconnect());
