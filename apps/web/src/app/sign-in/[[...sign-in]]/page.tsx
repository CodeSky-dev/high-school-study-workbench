import Link from "next/link";
import { SignIn } from "@clerk/nextjs";

export const metadata = { title: "登录" };

export default function SignInPage() {
  const enabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-12">
      <div className="mb-8 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-brand">DAXUE DESK</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">登录后同步你的学习进度</h1>
        <p className="mt-2 text-sm text-ink-2">本地数据随时可用，云端同步在多设备间保持一致。</p>
      </div>
      {enabled ? (
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" forceRedirectUrl="/" />
      ) : (
        <div className="panel max-w-md p-6 text-center">
          <p className="text-sm leading-relaxed text-ink-2">
            当前运行在本地演示模式，尚未配置 Clerk 密钥。填入 <code className="font-mono">.env.local</code> 后即可开启账号登录与云端同步。
          </p>
          <Link href="/" className="btn btn-primary mt-5">返回本地工作台</Link>
        </div>
      )}
    </main>
  );
}
