import { randomBytes } from "node:crypto";

export function createNotifyToken(): string {
  return randomBytes(32).toString("hex");
}
