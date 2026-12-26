import { auth } from "@clerk/nextjs/server";
import { isDatabaseConfigured } from "@/db/client";

export function isClerkConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}

export interface RequestIdentity {
  userId: string | null;
  clerkEnabled: boolean;
  cloudEnabled: boolean;
}

export async function getRequestIdentity(): Promise<RequestIdentity> {
  const clerkEnabled = isClerkConfigured();
  const databaseReady = isDatabaseConfigured();
  if (!clerkEnabled) {
    return { userId: null, clerkEnabled: false, cloudEnabled: false };
  }
  try {
    const session = await auth();
    const userId = session.userId ?? null;
    return { userId, clerkEnabled, cloudEnabled: Boolean(userId && databaseReady) };
  } catch {
    return { userId: null, clerkEnabled, cloudEnabled: false };
  }
}
