"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center px-4">
      <div className="panel max-w-md p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">TEMPORARY ERROR</p>
        <h1 className="mt-3 text-xl font-bold">工作台遇到一点小问题</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">你的本地数据仍然保存在浏览器中，刷新或点击重试通常即可恢复。</p>
        <button type="button" className="btn btn-primary mt-6" onClick={reset}>重新加载当前页</button>
      </div>
    </main>
  );
}
