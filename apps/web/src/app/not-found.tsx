import Link from "next/link";
import { BrandMark } from "@/components/ui";

export const metadata = { title: "页面未编入年鉴 · 笃学 Desk" };

export default function NotFound() {
  return (
    <main className="meridian-grid flex min-h-[100dvh] items-center justify-center px-4 py-12">
      <div className="relative w-full max-w-lg rounded-[28px] border border-line bg-paper p-8 shadow-[0_24px_60px_-28px_rgba(16,26,51,0.24)] sm:p-10">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <BrandMark size={40} />
            <div>
              <p className="font-display text-2xl font-semibold leading-none text-ink">笃学</p>
              <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-3">Meridian Almanac</p>
            </div>
          </div>
          <span className="stamp">404 · 未收录</span>
        </div>
        <p className="kicker mt-7">OUT OF CATALOGUE · 页码缺失</p>
        <p className="serif-num mt-3 text-8xl leading-none text-brand">404</p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">这一页，尚未编入年鉴。</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">你访问的坐标不在当前目录中。回到工作台，继续今天的主线。</p>
        <Link href="/" className="btn btn-primary mt-7">返回笃学工作台</Link>
      </div>
    </main>
  );
}
