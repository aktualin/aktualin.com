"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getStrings } from "@/lib/settings";
import { normalizeEmail } from "@/lib/newsletter/queries";
import { createUnsubscribeToken, hashIp } from "@/lib/newsletter/token";
import { sendWelcomeEmail } from "@/lib/newsletter/send";

export interface NewsletterFormState {
  status: "idle" | "success" | "info" | "error";
  message: string;
}

// A small in-memory limiter. It is per-process, so a serverless deployment may
// allow a few extra attempts across instances — enough to stop accidental
// double submits and naïve form spam without adding a database table.
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

type RateBucket = { count: number; resetAt: number };

const globalForLimit = globalThis as unknown as {
  newsletterRateLimit?: Map<string, RateBucket>;
};

const rateBuckets = (globalForLimit.newsletterRateLimit ??= new Map());

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    // Opportunistic cleanup so the map cannot grow forever in a long-lived
    // server process.
    if (rateBuckets.size > 500) {
      for (const [entryKey, entry] of rateBuckets) {
        if (entry.resetAt <= now) rateBuckets.delete(entryKey);
      }
    }
    return false;
  }

  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

const emailSchema = z.email().max(254);

async function clientIpHash(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for") ?? "";
  const ip =
    forwarded.split(",")[0]?.trim() ||
    headerList.get("x-real-ip")?.trim() ||
    "unknown";
  return hashIp(ip);
}

export async function subscribeAction(
  _previous: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const strings = await getStrings();

  // Honeypot: a real reader never fills this off-screen field. Pretend the
  // signup worked so the bot does not learn what tripped it.
  const honeypot = String(formData.get("website") ?? "").trim();
  if (honeypot) {
    return { status: "success", message: strings["newsletter.subscribeSuccess"] };
  }

  const rawEmail = String(formData.get("email") ?? "");
  const email = normalizeEmail(rawEmail);
  const parsed = emailSchema.safeParse(email);

  if (!parsed.success) {
    return { status: "error", message: strings["newsletter.invalidEmail"] };
  }

  const ipHash = await clientIpHash();
  if (isRateLimited(ipHash)) {
    return { status: "error", message: strings["newsletter.rateLimited"] };
  }

  const existing = await prisma.newsletterSubscriber.findUnique({
    where: { email: parsed.data },
    select: { id: true, status: true },
  });

  if (existing) {
    if (existing.status === "UNSUBSCRIBED") {
      // Reactivation is an explicit act: never flip a reader back to ACTIVE
      // just because someone typed their address into the footer again.
      return {
        status: "info",
        message: strings["newsletter.previouslyUnsubscribed"],
      };
    }
    if (existing.status === "BOUNCED") {
      return { status: "error", message: strings["newsletter.subscribeError"] };
    }
    return { status: "info", message: strings["newsletter.alreadySubscribed"] };
  }

  let subscriber: { email: string; unsubscribeToken: string };
  try {
    subscriber = await prisma.newsletterSubscriber.create({
      data: {
        email: parsed.data,
        status: "ACTIVE",
        source: "footer",
        unsubscribeToken: createUnsubscribeToken(),
        ipHash,
        confirmedAt: new Date(),
      },
      select: { email: true, unsubscribeToken: true },
    });
  } catch (error) {
    // Two requests for the same address can race between the find and create;
    // the unique index decides, and the loser reads as already subscribed.
    if ((error as { code?: string }).code === "P2002") {
      return { status: "info", message: strings["newsletter.alreadySubscribed"] };
    }
    console.error("newsletter: gagal menyimpan pelanggan", error);
    return { status: "error", message: strings["newsletter.subscribeError"] };
  }

  try {
    await sendWelcomeEmail(subscriber.email, subscriber.unsubscribeToken, strings);
  } catch (error) {
    // The address is on the list even if the welcome mail bounced; telling the
    // reader the signup failed would be wrong. The delivery log is the SMTP log.
    console.error("newsletter: welcome email gagal", error);
  }

  return { status: "success", message: strings["newsletter.subscribeSuccess"] };
}
