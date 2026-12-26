import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource/ibm-plex-sans/latin-300.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import type { ReactNode } from "react";
import { StudyProvider } from "@/components/study-provider";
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
    { media: "(prefers-color-scheme: light)", color: "#161616" },
    { media: "(prefers-color-scheme: dark)", color: "#161616" },
  ],
  width: "device-width",
  initialScale: 1,
};

const clerkAppearance = {
  variables: {
    colorPrimary: "#0f62fe",
    colorText: "#161616",
    colorTextSecondary: "#525252",
    colorBackground: "#fcfcfd",
    borderRadius: "0px",
    fontFamily: '"IBM Plex Sans", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const clerkEnabled = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
  );
  const cloudEnabled = clerkEnabled && Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);

  const content = (
    <StudyProvider clerkEnabled={clerkEnabled} cloudEnabled={cloudEnabled}>
      {children}
    </StudyProvider>
  );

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
          <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" appearance={clerkAppearance}>
            {content}
          </ClerkProvider>
        ) : (
          content
        )}
      </body>
    </html>
  );
}
