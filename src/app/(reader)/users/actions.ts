"use server";

import { redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { destroySession } from "@/lib/auth/session";
import { createNotifyToken } from "@/lib/reader-notifications/token";

export async function userLogoutAction() {
  await destroySession();
  redirect("/users/signin");
}

export async function setArticleNotificationAction(formData: FormData) {
  const user = await getOptionalUser();
  if (!user) redirect("/users/signin?next=/users");

  const enabled = formData.get("notify") === "1";
  const current = await prisma.user.findUnique({
    where: { id: user.id },
    select: { notifyToken: true, role: true },
  });
  if (!current) redirect("/users/signin?next=/users");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      notifyNewArticles: enabled,
      notifyToken: current.notifyToken ?? createNotifyToken(),
    },
  });

  redirect(`/users?notif=${enabled ? "on" : "off"}`);
}
