import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { zhCN } from "@clerk/localizations/zh-CN";
import "@fontsource-variable/inter";
import type { ReactNode } from "react";
import { StudyCloudGate, StudyProvider } from "@/components/study-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "笃学 · 学习工作台",
    template: "%s · 笃学",
  },
  description: "面向高中生的任务、专注计时、错题复习、课程表与周计划工作台。数据保存在本机，登录后可同步。",
  applicationName: "笃学",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f6" },
    { media: "(prefers-color-scheme: dark)", color: "#141312" },
  ],
  width: "device-width",
  initialScale: 1,
};

const clerkAppearance = {
  variables: {
    colorPrimary: "#c56473",
    colorText: "#24231f",
    colorTextSecondary: "#403f3a",
    colorBackground: "#f0efeb",
    borderRadius: "8px",
    fontFamily: '"Inter Variable", Inter, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const clerkEnabled = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
  );
  const cloudEnabled = clerkEnabled && Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('daxue.desk.theme');if(t==='dark'){document.documentElement.dataset.theme='dark';}else if(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {clerkEnabled ? (
          <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" appearance={clerkAppearance} localization={zhCN}>
            <StudyCloudGate serverCloudEnabled={cloudEnabled}>{children}</StudyCloudGate>
          </ClerkProvider>
        ) : (
          <StudyProvider clerkEnabled={false} cloudEnabled={false}>{children}</StudyProvider>
        )}
      </body>
    </html>
  );
}
