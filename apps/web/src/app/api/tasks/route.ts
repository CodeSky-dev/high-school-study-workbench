import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { createTaskSchema, nowIso, type Task } from "@study/core";
import { getReadyDb } from "@/db/client";
import { tasksTable } from "@/db/schema";
import { getRequestIdentity } from "@/lib/auth-context";
import { taskFromRowForInsert, touchUserProfileUpdatedAt } from "@/lib/state-service";

export const dynamic = "force-dynamic";

async function requireDbUser() {
  const identity = await getRequestIdentity();
  if (!identity.userId) {
    return { response: NextResponse.json({ code: "UNAUTHORIZED", message: "请先登录" }, { status: 401 }) };
  }
  if (!identity.cloudEnabled) {
    return { response: NextResponse.json({ code: "DATABASE_UNAVAILABLE", message: "数据库未配置" }, { status: 503 }) };
  }
  return { userId: identity.userId };
}

export async function GET() {
  const auth = await requireDbUser();
  if ("response" in auth) return auth.response;
  try {
    const rows = await (await getReadyDb()).select().from(tasksTable).where(eq(tasksTable.userId, auth.userId));
    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error("GET /api/tasks failed", error);
    return NextResponse.json({ code: "DATABASE_ERROR", message: "云端任务读取失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireDbUser();
  if ("response" in auth) return auth.response;

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ code: "INVALID_JSON", message: "请求体不是有效 JSON" }, { status: 400 });
  }
  const parsed = createTaskSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ code: "VALIDATION_ERROR", issues: z.treeifyError(parsed.error) }, { status: 422 });
  }

  const timestamp = nowIso();
  const task: Task = {
    ...parsed.data,
    id: `task-${crypto.randomUUID().slice(0, 12)}`,
    completed: false,
    completedPomodoros: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  try {
    const [inserted] = await (await getReadyDb()).insert(tasksTable).values(taskFromRowForInsert(auth.userId, task)).returning();
    await touchUserProfileUpdatedAt(auth.userId, timestamp);
    return NextResponse.json({ data: inserted }, { status: 201 });
  } catch (error) {
    console.error("POST /api/tasks failed", error);
    return NextResponse.json({ code: "DATABASE_ERROR", message: "云端任务创建失败" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireDbUser();
  if ("response" in auth) return auth.response;
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ code: "MISSING_ID", message: "缺少任务 id" }, { status: 400 });
  if (id.length > 80) return NextResponse.json({ code: "INVALID_ID", message: "任务 id 无效" }, { status: 400 });
  try {
    await (await getReadyDb()).delete(tasksTable).where(and(eq(tasksTable.userId, auth.userId), eq(tasksTable.id, id)));
    await touchUserProfileUpdatedAt(auth.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/tasks failed", error);
    return NextResponse.json({ code: "DATABASE_ERROR", message: "云端任务删除失败" }, { status: 500 });
  }
}
