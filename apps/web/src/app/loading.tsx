export default function Loading() {
  return (
    <main className="min-h-[100dvh] bg-bg px-4 py-8 sm:px-8 lg:pl-[280px]" aria-busy="true" aria-label="正在加载学习工作台">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="h-7 w-40 animate-pulse rounded-xl bg-surface-muted" />
          <div className="h-9 w-28 animate-pulse rounded-xl bg-surface-muted" />
        </div>
        <div className="mt-6 h-64 animate-pulse rounded-[24px] bg-brand-soft" />
        <div className="mt-6 grid grid-cols-2 gap-6 rounded-[20px] border border-line bg-surface p-6 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-3">
              <div className="h-3 w-16 animate-pulse rounded-full bg-surface-muted" />
              <div className="h-10 w-24 animate-pulse rounded-xl bg-surface-muted" />
            </div>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-[20px] border border-line bg-surface lg:col-span-7" />
          <div className="h-72 animate-pulse rounded-[20px] border border-line bg-surface lg:col-span-5" />
        </div>
      </div>
    </main>
  );
}
