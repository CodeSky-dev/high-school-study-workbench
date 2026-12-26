import Link from "next/link";
import { SignUp } from "@clerk/nextjs";

export const metadata = { title: "注册" };

export default function SignUpPage() {
  const enabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center px-4 py-12">
      <div className="mb-8 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-brand">DAXUE DESK</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">建立你的长期学习档案</h1>
        <p className="mt-2 text-sm text-ink-2">错题间隔复习、专注记录与目标进度，跨设备持续累积。</p>
      </div>
      {enabled ? (
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/" />
      ) : (
        <div className="panel max-w-md p-6 text-center">
          <p className="text-sm leading-relaxed text-ink-2">
            当前未配置 Clerk 密钥，无法注册云端账号；你仍可直接使用本地工作台。
          </p>
          <Link href="/" className="btn btn-primary mt-5">返回本地工作台</Link>
        </div>
      )}
    </main>
  );
}
