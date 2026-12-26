import { BrandMark } from "@/components/ui";

export default function Loading() {
  return (
    <div className="min-h-[100dvh] bg-bg" aria-busy="true" aria-label="正在加载学习工作台">
      <header className="shell-header flex h-12 items-center px-4">
        <div className="flex items-center gap-2.5">
          <BrandMark size={24} />
          <span className="text-base font-semibold text-[var(--shell-ink)]">笃学</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
        <div className="flex items-center justify-between gap-4 pb-6">
          <div className="space-y-3">
            <div className="skeleton h-7 w-40" />
            <div className="skeleton h-4 w-64 max-w-full" />
          </div>
          <div className="skeleton h-11 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="panel space-y-4 p-6">
            <div className="skeleton h-5 w-28" />
            <div className="skeleton h-8 w-3/4" />
            <div className="skeleton h-11 w-full" />
          </div>
          <div className="panel space-y-4 p-6">
            <div className="skeleton h-5 w-32" />
            <div className="skeleton h-10 w-40" />
            <div className="skeleton h-2 w-full" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="panel h-72 p-6 lg:col-span-7">
            <div className="skeleton h-5 w-24" />
            <div className="mt-5 space-y-3">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="skeleton h-12 w-full" />
              ))}
            </div>
          </div>
          <div className="panel h-72 p-6 lg:col-span-5">
            <div className="skeleton h-5 w-24" />
            <div className="mt-5 space-y-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="skeleton h-14 w-full" />
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
