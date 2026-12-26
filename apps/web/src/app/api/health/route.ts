import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db/client";
import { isClerkConfigured } from "@/lib/auth-context";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "daxue-desk",
    clerkConfigured: isClerkConfigured(),
    databaseConfigured: isDatabaseConfigured(),
  });
}
