"use client";

import { BrandMark } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="meridian-grid flex min-h-[100dvh] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md border-2 border-ink bg-paper p-8 shadow-[8px_8px_0_var(--brand-soft)]">
        <div className="flex items-center justify-between">
          <BrandMark size={40} />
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
