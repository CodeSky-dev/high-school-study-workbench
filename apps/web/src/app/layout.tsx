import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import type { ReactNode } from "react";
import { StudyProvider } from "@/components/study-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "笃学 Desk · 高中生学习工作台",
    template: "%s · 笃学 Desk",
  },
  description: "为高中生打造的专注计时、任务管理、错题间隔复习、课程表与学情复盘工作台。本地先用，登录后云端同步。",
  applicationName: "笃学 Desk",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef1f6" },
    { media: "(prefers-color-scheme: dark)", color: "#091121" },
  ],
  width: "device-width",
  initialScale: 1,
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
    <html lang="zh-CN" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('daxue.desk.theme');if(t==='dark'){document.documentElement.dataset.theme='dark';}else if(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.dataset.theme='dark';}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {clerkEnabled ? (
          <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up">
            {content}
          </ClerkProvider>
        ) : (
          content
        )}
      </body>
    </html>
  );
}
