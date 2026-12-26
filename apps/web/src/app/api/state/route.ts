import { NextResponse } from "next/server";
import { z } from "zod";
import { appStateSchema } from "@study/core";
import { getRequestIdentity } from "@/lib/auth-context";
import { describeDbError, loadUserState, saveUserState } from "@/lib/state-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getRequestIdentity();
  if (!identity.userId) {
    return NextResponse.json(
      {
        mode: identity.clerkEnabled ? "unauthenticated" : "local",
        cloudEnabled: false,
        state: null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!identity.cloudEnabled) {
    return NextResponse.json(
      { mode: "local", cloudEnabled: false, state: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const state = await loadUserState(identity.userId);
    return NextResponse.json(
      { mode: "cloud", cloudEnabled: true, state },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/state failed", error);
    return NextResponse.json(
      { code: "DATABASE_ERROR", message: "云端数据读取失败", detail: describeDbError(error) },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function PUT(request: Request) {
  const identity = await getRequestIdentity();
  if (!identity.userId || !identity.cloudEnabled) {
    return NextResponse.json(
      { code: "CLOUD_UNAVAILABLE", message: "请登录并配置 Neon 数据库后再同步" },
      { status: identity.userId ? 503 : 401 },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 2_000_000) {
    return NextResponse.json({ code: "PAYLOAD_TOO_LARGE", message: "数据体积超过 2MB 限制" }, { status: 413 });
  }

  // Read the raw payload first so oversized chunked requests are rejected before
  // allocating a parsed object graph.
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return NextResponse.json({ code: "INVALID_BODY", message: "请求体读取失败" }, { status: 400 });
  }
  if (new TextEncoder().encode(raw).length > 2_000_000) {
    return NextResponse.json({ code: "PAYLOAD_TOO_LARGE", message: "数据体积超过 2MB 限制" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ code: "INVALID_JSON", message: "请求体不是有效 JSON" }, { status: 400 });
  }

  const parsed = appStateSchema.safeParse(body);
  if (!parsed.success) {
    const issues = z.treeifyError(parsed.error);
    return NextResponse.json(
      { code: "VALIDATION_ERROR", issues },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const saved = await saveUserState(identity.userId, parsed.data);
    if (Date.parse(saved.updatedAt) !== Date.parse(parsed.data.updatedAt)) {
      return NextResponse.json(
        { code: "CONFLICT", message: "云端已有更新的数据，已返回最新版本", state: saved },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { ok: true, updatedAt: saved.updatedAt },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("PUT /api/state failed", error);
    return NextResponse.json(
      { code: "DATABASE_ERROR", message: "云端保存失败，已保留本地数据", detail: describeDbError(error) },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
