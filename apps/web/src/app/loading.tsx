export default function Loading() {
  return (
    <main className="min-h-[100dvh] bg-bg px-4 py-8 sm:px-8 lg:pl-[280px]" aria-busy="true" aria-label="正在加载学习工作台">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between border-b-2 border-ink pb-4">
          <div className="h-7 w-40 animate-pulse bg-surface-muted" />
          <div className="h-9 w-28 animate-pulse bg-surface-muted" />
        </div>
        <div className="mt-6 h-64 animate-pulse rounded-[3px] bg-brand-soft" />
        <div className="mt-8 grid grid-cols-2 gap-6 border-y border-line-strong py-6 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-3">
              <div className="h-3 w-16 animate-pulse bg-surface-muted" />
              <div className="h-10 w-24 animate-pulse bg-surface-muted" />
            </div>
          ))}
        </div>
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="h-72 border-t-2 border-ink bg-surface lg:col-span-7" />
          <div className="h-72 border-t-2 border-ink bg-surface lg:col-span-5" />
        </div>
      </div>
    </main>
  );
}
