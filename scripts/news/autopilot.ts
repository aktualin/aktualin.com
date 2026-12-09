import "dotenv/config";
import { runAutopilot } from "../../src/lib/news/autopilot";
import { prisma } from "../../src/lib/prisma";

function flagValue(argv: string[], name: string): string | undefined {
  const direct = argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = argv.indexOf(name);
  return index >= 0 ? argv[index + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const limit = Number(flagValue(argv, "--limit") ?? 1);
  const staleMinutes = Number(flagValue(argv, "--stale-minutes") ?? 30);
  const dailyCap = Number(flagValue(argv, "--daily-cap") ?? 96);
  const report = await runAutopilot({
    limit: Number.isFinite(limit) ? limit : 1,
    staleMinutes: Number.isFinite(staleMinutes) ? staleMinutes : 30,
    dailyCap: Number.isFinite(dailyCap) ? dailyCap : 96,
    dryRun: argv.includes("--dry-run"),
    skipIngest: argv.includes("--skip-ingest"),
    model: flagValue(argv, "--model"),
  });
  console.log("\n=== autopilot report ===");
  console.log(JSON.stringify(report, null, 2));
  if (report.stoppedReason?.startsWith("budget habis")) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error("[autopilot] Gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
