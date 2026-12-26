import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { nowIso, updateTaskSchema } from "@study/core";
import { getReadyDb } from "@/db/client";
import { tasksTable } from "@/db/schema";
import { getRequestIdentity } from "@/lib/auth-context";
import { touchUserProfileUpdatedAt } from "@/lib/state-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

async function guard() {
  const identity = await getRequestIdentity();
  if (!identity.userId) {
    return { response: NextResponse.json({ code: "UNAUTHORIZED", message: "请先登录" }, { status: 401 }) };
  }
  if (!identity.cloudEnabled) {
    return { response: NextResponse.json({ code: "DATABASE_UNAVAILABLE", message: "数据库未配置" }, { status: 503 }) };
  }
  return { userId: identity.userId };
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await guard();
  if ("response" in auth) return auth.response;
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

  const timestamp = nowIso();
  const patch: Record<string, unknown> = { updatedAt: new Date(timestamp) };
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value !== undefined) patch[key] = value;
  }

  try {
    const [updated] = await (await getReadyDb())
      .update(tasksTable)
      .set(patch)
      .where(and(eq(tasksTable.userId, auth.userId), eq(tasksTable.id, id)))
      .returning();

    if (!updated) return NextResponse.json({ code: "NOT_FOUND", message: "未找到该任务" }, { status: 404 });
    await touchUserProfileUpdatedAt(auth.userId, timestamp);
    return NextResponse.json({ data: updated });
  } catch (error) {
    console.error("PATCH /api/tasks/[id] failed", error);
    return NextResponse.json({ code: "DATABASE_ERROR", message: "云端任务更新失败" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await guard();
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  try {
    await (await getReadyDb())
      .delete(tasksTable)
      .where(and(eq(tasksTable.userId, auth.userId), eq(tasksTable.id, id)));
    await touchUserProfileUpdatedAt(auth.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/tasks/[id] failed", error);
    return NextResponse.json({ code: "DATABASE_ERROR", message: "云端任务删除失败" }, { status: 500 });
  }
}
