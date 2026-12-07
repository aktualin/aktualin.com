import { compare, hash } from "bcryptjs";

// bcryptjs (pure JS) over native bcrypt: six people log in a handful of times a
// day, so the speed advantage of a compiled binding is worth nothing next to
// the install and upgrade cost. Cost factor 12 is the current sane default.
//
// No "server-only" guard here on purpose: scripts/set-password.ts imports this
// module from plain Node, where that package throws on import. The only callers
// are Server Actions and that script.

const COST = 12;

export function hashPassword(password: string) {
  return hash(password, COST);
}

export function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}
