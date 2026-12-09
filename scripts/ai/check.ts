/**
 * One very short call to prove the gateway works end to end.
 *
 *   npx tsx scripts/ai/check.ts
 *
 * It prints provider, model, token counts and cost — never the API key.
 * max_tokens is capped low so the run costs close to nothing.
 */
import "dotenv/config";
import { prisma } from "../../src/lib/prisma";
import { ensureActiveProvider } from "../../src/lib/ai/provider";
import { runChat } from "../../src/lib/ai/client";

function usd(value: number) {
  return `$${value.toFixed(6)}`;
}

async function main() {
  const provider = await ensureActiveProvider();
  // The connectivity check uses the provider's configured model unless
  // AI_CHECK_MODEL overrides it for a one-off probe.
  const checkModel = process.env.AI_CHECK_MODEL?.trim() || provider.model;

  console.log(`Provider : ${provider.label}`);
  console.log(`Model    : ${provider.model}`);
  if (checkModel !== provider.model) console.log(`Model uji : ${checkModel} (gratis)`);
  console.log(`Base URL : ${provider.baseUrl}`);
  console.log(`Budget   : $${provider.budgetUsd.toFixed(2)} (terpakai $${provider.spentUsd.toFixed(4)})`);

  const result = await runChat({
    kind: "connectivity-check",
    model: checkModel,
    maxTokens: 80,
    temperature: 0,
    totalItems: 1,
    messages: [
      {
        role: "system",
        content: "Jawab sesingkat mungkin. Jangan menambah penjelasan.",
      },
      { role: "user", content: "Balas dengan satu kata: OK" },
    ],
  });

  console.log("--- hasil panggilan ---");
  console.log(`Balasan      : ${result.text || "(kosong)"}`);
  console.log(`Prompt token : ${result.usage.promptTokens}`);
  console.log(`Output token : ${result.usage.completionTokens}`);
  console.log(`Total token  : ${result.usage.totalTokens}`);
  console.log(
    `Biaya        : ${usd(result.costUsd)}${result.estimatedCost ? " (estimasi)" : ""}`,
  );
  console.log(`Latensi      : ${result.latencyMs} ms`);
  console.log(`Run ID       : ${result.runId}`);
}

main()
  .catch((error) => {
    console.error(
      "Pemeriksaan AI gagal:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
