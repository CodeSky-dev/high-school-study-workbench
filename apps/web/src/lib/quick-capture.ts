import type { Subject } from "@study/core";

/** Longer, more specific keywords carry proportionally higher weight. */
const SUBJECT_KEYWORDS: Record<Subject, readonly string[]> = {
  数学: ["数学", "导数", "函数", "几何", "三角", "数列", "向量", "圆锥", "立体几何", "概率", "集合", "不等式", "解析几何", "排列组合"],
  语文: ["语文", "文言文", "文言", "古诗", "诗歌", "作文", "古诗文", "成语", "现代文", "语文作文", "实词", "虚词"],
  英语: ["英语", "单词", "词汇", "听力", "语法", "完形", "英语阅读", "阅读理解", "英语作文", "完形填空", "七选五", "续写"],
  物理: ["物理", "力学", "电磁", "牛顿", "运动学", "电场", "磁场", "电路", "动能", "受力", "动量", "万有引力"],
  化学: ["化学", "化学方程式", "方程式", "有机", "无机", "氧化还原", "氧化", "还原", "溶液", "摩尔", "化学平衡"],
  生物: ["生物", "细胞", "遗传", "基因", "光合", "呼吸作用", "生态", "神经", "激素", "免疫"],
  政治: ["政治", "哲学", "经济生活", "政治生活", "文化生活", "唯物", "辩证法", "价值观"],
  历史: ["历史", "朝代", "秦汉", "唐宋", "明清", "近代史", "世界史", "古代史", "工业革命"],
  地理: ["地理", "气候", "地形", "洋流", "板块", "经纬", "地貌", "人口", "城市化", "大气环流"],
};

/** Infer a likely subject from natural task text without any network or AI call. */
export function inferSubjectFromText(text: string): Subject | null {
  const normalized = text.toLowerCase();
  let best: Subject | null = null;
  let bestScore = 0;
  for (const [subject, keywords] of Object.entries(SUBJECT_KEYWORDS) as [Subject, readonly string[]][]) {
    let score = 0;
    for (const keyword of keywords) {
      if (normalized.includes(keyword)) score += keyword.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = subject;
    }
  }
  return best;
}
