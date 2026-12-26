"use client";

import { BrandMark } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="meridian-grid flex min-h-[100dvh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-[28px] border border-line bg-paper p-8 shadow-[0_24px_60px_-28px_rgba(16,26,51,0.25)]">
        <div className="flex items-center justify-between">
          <BrandMark size={42} />
          <span className="stamp">ERRATUM SLIP</span>
        </div>
        <p className="kicker mt-6">TEMPORARY INTERRUPTION · 临时插页</p>
        <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink">工作台遇到一点小问题</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">你的本地数据仍然保存在浏览器中，刷新或点击重试通常即可恢复。</p>
        <button type="button" className="btn btn-primary mt-6 w-full" onClick={reset}>重新加载当前页</button>
      </div>
    </main>
  );
}
