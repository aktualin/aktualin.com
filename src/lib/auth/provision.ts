import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/generated/prisma/enums";
import type { VercelProfile } from "./vercel";

// Invite-only account linking.
//
// The newsroom controls who exists: an admin creates a row with the person's
// email and role. The first Sign in with Vercel whose email matches that row
// binds the Vercel `sub` to it. Unknown emails are rejected; an email already
// bound to a different Vercel identity is rejected too, so a recycled email can
// never take over an account.

export type ProvisionedUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  sessionVersion: number;
  isActive: boolean;
};

export type ProvisionResult =
  | { ok: true; user: ProvisionedUser }
  | { ok: false; reason: "not_invited" | "identity_mismatch" | "inactive" };

export async function provisionVercelUser(profile: VercelProfile): Promise<ProvisionResult> {
  const select = {
    id: true,
    email: true,
    name: true,
    role: true,
    sessionVersion: true,
    isActive: true,
  } as const;

  let user = await prisma.user.findUnique({
    where: { vercelUserId: profile.sub },
    select: { ...select, vercelUserId: true },
  });

  if (!user) {
    const byEmail = await prisma.user.findUnique({
      where: { email: profile.email },
      select: { ...select, vercelUserId: true },
    });

    if (!byEmail) return { ok: false, reason: "not_invited" };
    if (byEmail.vercelUserId && byEmail.vercelUserId !== profile.sub) {
      return { ok: false, reason: "identity_mismatch" };
    }
    if (!byEmail.isActive) return { ok: false, reason: "inactive" };

    user = await prisma.user.update({
      where: { id: byEmail.id },
      data: { vercelUserId: profile.sub, lastLoginAt: new Date() },
      select: { ...select, vercelUserId: true },
    });
  } else {
    if (!user.isActive) return { ok: false, reason: "inactive" };
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      sessionVersion: user.sessionVersion,
      isActive: user.isActive,
    },
  };
}
