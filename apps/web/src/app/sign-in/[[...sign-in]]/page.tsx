import Link from "next/link";
import { SignIn } from "@clerk/nextjs";
import { BrandMark } from "@/components/ui";

export const metadata = { title: "登录" };

export default function SignInPage() {
  const enabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
  return (
    <main className="meridian-grid flex min-h-[100dvh] flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-[28px] border border-line bg-paper p-7 shadow-[0_24px_60px_-28px_rgba(16,26,51,0.24)] sm:p-9">
        <div className="flex items-center gap-3.5 border-b border-line pb-5">
          <BrandMark size={46} />
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-brand">DAXUE MERIDIAN ALMANAC</p>
            <h1 className="mt-1 font-display text-3xl font-semibold leading-tight tracking-tight text-ink">登录后同步你的学习进度</h1>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-ink-2">本地数据随时可用，云端同步在多设备间保持一致。</p>
        {enabled ? (
          <div className="mt-6 flex justify-center">
            <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" forceRedirectUrl="/" />
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-accent/20 bg-accent-soft/70 p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">LOCAL MODE · 本地优先</p>
            <p className="mt-2 text-sm leading-relaxed text-ink">
              当前运行在本地演示模式，尚未配置 Clerk 密钥。填入 <code className="bg-surface px-1 font-mono text-xs">.env.local</code> 后即可开启账号登录与云端同步。
            </p>
            <Link href="/" className="btn btn-primary mt-5">返回本地工作台</Link>
          </div>
        )}
      </div>
    </main>
  );
}
