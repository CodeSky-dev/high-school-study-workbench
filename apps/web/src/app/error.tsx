"use client";

import Link from "next/link";
import { WarningFilled } from "@carbon/icons-react";
import { BrandMark } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      <header className="shell-header flex h-12 shrink-0 items-center px-4">
        <div className="flex items-center gap-2.5">
          <BrandMark size={24} />
          <span className="text-base font-semibold text-[var(--shell-ink)]">笃学</span>
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg border border-line border-t-4 border-t-[var(--danger-solid-bg)] bg-surface p-6 sm:p-8">
          <div className="flex items-center gap-3 text-danger">
            <WarningFilled size={24} aria-hidden="true" />
            <h1 className="text-xl font-semibold text-ink">页面暂时无法显示</h1>
          </div>
          <p className="mt-4 text-sm leading-6 text-ink-2">
            当前页面遇到了运行错误。你的学习数据仍保存在本机浏览器中，不会因此丢失。
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={reset}>
              重试当前页面
            </button>
            <Link href="/" className="btn btn-secondary">
              返回工作台
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
