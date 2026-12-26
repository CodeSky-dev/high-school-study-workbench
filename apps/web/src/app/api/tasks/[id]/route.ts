import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { nowIso, updateTaskSchema } from "@study/core";
import { getDb } from "@/db/client";
import { tasksTable } from "@/db/schema";
import { getRequestIdentity } from "@/lib/auth-context";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function guard() {
  const identity = await getRequestIdentity();
  if (!identity.userId || !identity.cloudEnabled) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "请登录并配置数据库后操作云端任务" },
      { status: 401 },
    );
  }
  return null;
}

export async function PATCH(request: Request, context: RouteContext) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await context.params;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ code: "INVALID_JSON", message: "请求体不是有效 JSON" }, { status: 400 });
  }
  const parsed = updateTaskSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", issues: z.treeifyError(parsed.error) }, { status: 422 });
  }

  const patch: Record<string, unknown> = { updatedAt: new Date(nowIso()) };
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value !== undefined) patch[key] = value;
  }

  const [updated] = await getDb()
    .update(tasksTable)
    .set(patch)
    .where(and(eq(tasksTable.userId, (await getRequestIdentity()).userId ?? ""), eq(tasksTable.id, id)))
    .returning();

  if (!updated) return NextResponse.json({ code: "NOT_FOUND", message: "未找到该任务" }, { status: 404 });
  return NextResponse.json({ data: updated });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await context.params;
  const identity = await getRequestIdentity();
  await getDb()
    .delete(tasksTable)
    .where(and(eq(tasksTable.userId, identity.userId ?? ""), eq(tasksTable.id, id)));
  return NextResponse.json({ ok: true });
}
