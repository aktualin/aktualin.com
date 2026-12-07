"use server";

import { redirect } from "next/navigation";
import { destroySession } from "@/lib/auth/session";

export async function userLogoutAction() {
  await destroySession();
  redirect("/users/signin");
}
