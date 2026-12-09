import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth/dal";
import { isStaffRole } from "@/lib/auth/roles";

// The public-site header is part of the cached shell, so it must not read
// cookies during render. The account menu fetches this endpoint from the
// browser instead, which keeps public pages cacheable and still shows the
// signed-in reader (or editor) in the navbar.

export async function GET() {
  const user = await getApiUser();

  return NextResponse.json(
    {
      account: user
        ? {
            name: user.name,
            email: user.email,
            isStaff: isStaffRole(user.role),
          }
        : null,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
