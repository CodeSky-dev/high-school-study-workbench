export default function Loading() {
  return (
    <main className="mx-auto min-h-[100dvh] max-w-6xl px-4 py-10" aria-busy="true" aria-label="正在加载学习工作台">
      <div className="h-6 w-40 animate-pulse rounded-lg bg-surface-muted" />
      <div className="mt-6 h-56 animate-pulse rounded-[24px] bg-surface-muted" />
      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-surface-muted" />)}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-80 animate-pulse rounded-[24px] bg-surface-muted lg:col-span-7" />
        <div className="h-80 animate-pulse rounded-[24px] bg-surface-muted lg:col-span-5" />
      </div>
    </main>
  );
}
