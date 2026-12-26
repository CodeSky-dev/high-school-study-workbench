import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { ArrowLeft } from "@carbon/icons-react";
import { BrandMark } from "@/components/ui";

export const metadata = { title: "登录" };

export default function SignInPage() {
  const enabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
  return (
    <main className="flex min-h-[100dvh] flex-col bg-bg text-ink">
      <header className="shell-header flex h-12 shrink-0 items-center px-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="返回笃学首页">
          <BrandMark size={24} />
          <span className="text-base font-semibold text-[var(--shell-ink)]">笃学</span>
          <span className="mx-1 hidden h-4 w-px bg-[var(--shell-line)] sm:block" aria-hidden="true" />
          <span className="hidden text-xs text-[var(--shell-muted)] sm:block">学习工作台</span>
        </Link>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-md border border-line border-t-4 border-t-[var(--brand)] bg-surface p-6 sm:p-8">
          <h1 className="text-2xl font-semibold leading-tight text-ink">登录笃学</h1>
          <p className="mt-2 text-sm leading-6 text-ink-2">登录后可跨设备同步任务、专注记录与错题复习进度。</p>
          {enabled ? (
            <div className="mt-6 flex justify-center">
              <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" forceRedirectUrl="/" />
            </div>
          ) : (
            <div className="mt-6">
              <div className="inline-note">
                <p className="text-sm leading-6 text-ink">
                  账号登录暂未开放，你可以先在本机使用全部学习功能。所有数据会自动保存在当前浏览器中。
                </p>
              </div>
              <Link href="/" className="btn btn-primary mt-6 w-full">
                <ArrowLeft size={16} aria-hidden="true" />
                返回工作台
              </Link>
            </div>
          )}
        </div>
        {enabled ? (
          <Link href="/" className="btn btn-ghost mt-4 text-sm">
            暂不登录，直接使用本机模式
          </Link>
        ) : null}
      </div>
    </main>
  );
}
