import type { UserRole } from "@/generated/prisma/enums";

// Who may use the editorial panel. CUSTOMER is a reader account and is kept out
// of every /admin screen, including the layout.
export const STAFF_ROLES = ["ADMIN", "WRITER", "REVIEWER"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export function isStaffRole(role: UserRole): role is StaffRole {
  return (STAFF_ROLES as readonly UserRole[]).includes(role);
}

export function isCustomerRole(role: UserRole) {
  return role === "CUSTOMER";
}

// Where a signed-in account belongs after login.
export function homePathFor(role: UserRole) {
  return isStaffRole(role) ? "/admin" : "/users";
}

export function signInPathFor(audience: "admin" | "users") {
  return audience === "admin" ? "/admin/login" : "/users/signin";
}
