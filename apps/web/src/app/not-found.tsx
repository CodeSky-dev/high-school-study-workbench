import Link from "next/link";
import { ArrowLeft } from "@carbon/icons-react";
import { BrandMark } from "@/components/ui";

export const metadata = { title: "页面不存在" };

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      <header className="shell-header flex h-12 shrink-0 items-center px-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="返回笃学首页">
          <BrandMark size={24} />
          <span className="text-base font-semibold text-[var(--shell-ink)]">笃学</span>
        </Link>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg border border-line border-t-4 border-t-[var(--brand)] bg-surface p-6 sm:p-8">
          <p className="font-mono text-5xl font-light leading-none text-ink">404</p>
          <h1 className="mt-5 text-2xl font-semibold text-ink">找不到这个页面</h1>
          <p className="mt-3 text-sm leading-6 text-ink-2">
            你访问的地址不存在或已被移动。可以返回工作台继续使用学习功能。
          </p>
          <Link href="/" className="btn btn-primary mt-7">
            <ArrowLeft size={16} aria-hidden="true" />
            返回工作台
          </Link>
        </div>
      </div>
    </main>
  );
}
