import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readCss = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./${name}`, import.meta.url)), "utf8");

const tokensCss = readCss("styles.css");
const componentsCss = readCss("components.css");

function blockFor(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`Missing selector block: ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`Unclosed block: ${selector}`);
}

function declarations(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) map.set(name, value.trim());
  }
  return map;
}

const rootTokens = declarations(blockFor(tokensCss, ":root"));
const darkOverrides = declarations(blockFor(tokensCss, '[data-theme="dark"]'));

function resolveToken(name: string, theme: "light" | "dark", depth = 0): string {
  if (depth > 12) throw new Error(`Token cycle at ${name}`);
  const raw =
    theme === "dark"
      ? (darkOverrides.get(name) ?? rootTokens.get(name))
      : rootTokens.get(name);
  if (!raw) throw new Error(`Undefined token: ${name}`);
  const ref = raw.match(/^var\((--[a-z0-9-]+)\)$/);
  if (ref?.[1]) return resolveToken(ref[1], theme, depth + 1);
  return raw;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  return [
    Number.parseInt(full.slice(0, 2), 16) / 255,
    Number.parseInt(full.slice(2, 4), 16) / 255,
    Number.parseInt(full.slice(4, 6), 16) / 255,
  ];
}

function luminance(hex: string): number {
  const channels = hexToRgb(hex).map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  );
  const [r = 0, g = 0, b = 0] = channels;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function expectContrast(
  theme: "light" | "dark",
  fg: string,
  bg: string,
  minimum: number,
) {
  const fgValue = resolveToken(fg, theme);
  const bgValue = resolveToken(bg, theme);
  expect(fgValue, `${fg} should resolve to hex`).toMatch(/^#[0-9a-f]{6}$/i);
  expect(bgValue, `${bg} should resolve to hex`).toMatch(/^#[0-9a-f]{6}$/i);
  const ratio = contrast(fgValue, bgValue);
  expect(ratio, `${theme}: ${fg} on ${bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(minimum);
}

describe("Polaris design token contract", () => {
  it("contains no legacy Carbon tokens, colors or font names", () => {
    const combined = `${tokensCss}\n${componentsCss}`;
    expect(combined).not.toMatch(/--cds-/);
    expect(combined).not.toMatch(/ibm\s*plex/i);
    for (const legacy of [
      "#0f62fe",
      "#161616",
      "#f4f4f4",
      "#262626",
      "#393939",
      "#525252",
      "#78a9ff",
      "#da1e28",
      "#0043ce",
      "#a8a8a8",
      "#42be65",
      // 旧版深松绿 + 矿物蓝 + 杏色配色，已由「梅」系统替换
      "#22342f",
      "#1a2823",
      "#121d19",
      "#1c2d28",
      "#005bd3",
      "#004bb5",
      "#e59a52",
      "#f2f1ec",
      "#fcfcfa",
      "#e8eee9",
    ]) {
      expect(combined.toLowerCase()).not.toContain(legacy);
    }
  });

  it("defines the foundation scales (space, radius, fixed rem type, weights, shadows)", () => {
    for (const token of [
      "--p-space-025",
      "--p-space-050",
      "--p-space-100",
      "--p-space-200",
      "--p-space-300",
      "--p-space-400",
      "--p-space-600",
      "--p-space-800",
      "--p-space-1200",
      "--p-space-1600",
      "--p-space-2400",
      "--p-space-2800",
      "--p-space-3200",
      "--p-border-radius-0",
      "--p-border-radius-050",
      "--p-border-radius-100",
      "--p-border-radius-150",
      "--p-border-radius-200",
      "--p-border-radius-300",
      "--p-border-radius-400",
      "--p-border-radius-500",
      "--p-border-radius-750",
      "--p-border-radius-full",
      "--p-border-width-0",
      "--p-border-width-0165",
      "--p-border-width-025",
      "--p-border-width-050",
      "--p-border-width-100",
      "--p-breakpoints-xs",
      "--p-breakpoints-sm",
      "--p-breakpoints-md",
      "--p-breakpoints-lg",
      "--p-breakpoints-xl",
      "--p-height-0",
      "--p-height-800",
      "--p-height-1600",
      "--p-width-0",
      "--p-width-800",
      "--p-width-1600",
      "--p-font-size-300",
      "--p-font-size-325",
      "--p-font-size-350",
      "--p-font-size-400",
      "--p-font-size-500",
      "--p-font-size-600",
      "--p-font-size-900",
      "--p-font-weight-regular",
      "--p-font-weight-medium",
      "--p-font-weight-semibold",
      "--p-font-weight-bold",
      "--p-shadow-100",
      "--p-shadow-200",
      "--p-shadow-500",
      "--p-shadow-600",
      "--p-shadow-bevel-100",
      "--p-shadow-inset-100",
      "--p-shadow-inset-200",
      "--p-motion-duration-50",
      "--p-motion-duration-500",
      "--p-motion-ease-in",
      "--p-motion-linear",
      "--p-height-top-bar",
    ]) {
      expect(rootTokens.has(token), `missing ${token}`).toBe(true);
    }
    expect(resolveToken("--p-font-weight-regular", "light")).toBe("450");
    expect(resolveToken("--p-font-weight-medium", "light")).toBe("550");
    expect(resolveToken("--p-font-weight-semibold", "light")).toBe("650");
    expect(resolveToken("--p-font-weight-bold", "light")).toBe("700");
    expect(resolveToken("--p-border-radius-200", "light")).toBe("0.5rem");
    expect(resolveToken("--p-border-radius-400", "light")).toBe("1rem");
    expect(resolveToken("--p-font-family-sans", "light")).toContain("Inter Variable");
    expect(resolveToken("--p-height-top-bar", "light")).toBe("3.5rem");
    expect(resolveToken("--p-breakpoints-sm", "light")).toBe("30.625rem");
    expect(resolveToken("--p-breakpoints-md", "light")).toBe("48rem");
    expect(resolveToken("--p-breakpoints-lg", "light")).toBe("65rem");
    expect(resolveToken("--p-breakpoints-xl", "light")).toBe("90rem");
    expect(resolveToken("--p-space-2400", "light")).toBe("6rem");
    expect(resolveToken("--p-space-3200", "light")).toBe("8rem");
    expect(resolveToken("--p-z-index-0", "light")).toBe("auto");
    expect(resolveToken("--p-z-index-1", "light")).toBe("100");
    expect(resolveToken("--p-z-index-2", "light")).toBe("400");
    expect(resolveToken("--p-z-index-12", "light")).toBe("520");
    expect(tokensCss).not.toMatch(/clamp\(/);
    expect(componentsCss).not.toMatch(/clamp\(/);
  });

  it("defines complete Polaris text presets for body and heading roles", () => {
    for (const role of ["body-xs", "body-sm", "body-md", "body-lg"]) {
      for (const prop of [
        "font-family",
        "font-size",
        "font-weight",
        "font-letter-spacing",
        "font-line-height",
      ]) {
        expect(rootTokens.has(`--p-text-${role}-${prop}`), `missing --p-text-${role}-${prop}`).toBe(true);
      }
    }
    for (const role of ["xs", "sm", "md", "lg", "xl", "2xl", "3xl"]) {
      for (const prop of [
        "font-family",
        "font-size",
        "font-weight",
        "font-letter-spacing",
        "font-line-height",
      ]) {
        expect(rootTokens.has(`--p-text-heading-${role}-${prop}`), `missing --p-text-heading-${role}-${prop}`).toBe(true);
      }
    }
    expect(resolveToken("--p-text-body-sm-font-size", "light")).toBe("0.75rem");
    expect(resolveToken("--p-text-body-lg-font-weight", "light")).toBe("450");
    expect(resolveToken("--p-text-heading-xl-font-weight", "light")).toBe("700");
    expect(resolveToken("--p-text-heading-3xl-font-size", "light")).toBe("2.25rem");
  });

  it("locks the ink-on-paper palette with 梅 accents", () => {
    // 主按钮：墨色填充 + 白字；深色主题反转为浅纸按钮 + 墨字
    expect(resolveToken("--p-color-bg-fill-brand", "light")).toBe("#181816");
    expect(resolveToken("--p-color-bg-fill-brand", "dark")).toBe("#f2f2f0");
    expect(resolveToken("--p-color-text-brand-on-bg-fill", "light")).toBe("#ffffff");
    expect(resolveToken("--p-color-text-brand-on-bg-fill", "dark")).toBe("#111110");
    // 梅 ume #C56473 保留为强调、焦点与数据色阶的点缀
    expect(resolveToken("--p-color-bg-fill-emphasis", "light")).toBe("#c56473");
    expect(resolveToken("--p-color-border-focus", "light")).toBe("#c56473");
    // 白纸卡面 + 暖灰画布 + 细边框
    expect(resolveToken("--p-color-bg", "light")).toBe("#f7f7f6");
    expect(resolveToken("--p-color-bg-surface", "light")).toBe("#ffffff");
    expect(resolveToken("--p-color-border", "light")).toBe("#dededb");
    expect(resolveToken("--p-color-text", "light")).toBe("#1c1b19");
    expect(resolveToken("--p-color-text-heading", "light")).toBe("#111110");
    // 语义色：縹 hanada / 若竹 wakatake / 朽葉 kuchiba / 蘇芳 suoh
    expect(resolveToken("--p-color-bg-fill-info", "light")).toBe("#3d6896");
    expect(resolveToken("--p-color-bg-fill-success", "light")).toBe("#5e9f7e");
    expect(resolveToken("--p-color-bg-fill-warning", "light")).toBe("#a87a3d");
    expect(resolveToken("--p-color-bg-fill-critical", "light")).toBe("#a64953");
    expect(resolveToken("--p-color-bg-surface", "dark")).not.toBe("#000000");
  });

  it("defines every semantic role in both light and dark themes", () => {
    const roles = [
      "--p-color-bg",
      "--p-color-bg-surface",
      "--p-color-bg-surface-secondary",
      "--p-color-bg-surface-hover",
      "--p-color-bg-surface-selected",
      "--p-color-bg-fill",
      "--p-color-bg-fill-brand",
      "--p-color-bg-fill-brand-hover",
      "--p-color-bg-fill-brand-active",
      "--p-color-bg-fill-emphasis",
      "--p-color-bg-fill-critical",
      "--p-color-bg-fill-info",
      "--p-color-bg-fill-success",
      "--p-color-bg-fill-warning",
      "--p-color-input-bg-surface",
      "--p-color-text",
      "--p-color-text-secondary",
      "--p-color-text-tertiary",
      "--p-color-text-link",
      "--p-color-text-emphasis",
      "--p-color-text-brand-on-bg-fill",
      "--p-color-border",
      "--p-color-border-secondary",
      "--p-color-border-input",
      "--p-color-border-focus",
      "--p-color-bg-surface-info",
      "--p-color-bg-surface-success",
      "--p-color-bg-surface-caution",
      "--p-color-bg-surface-warning",
      "--p-color-bg-surface-critical",
      "--p-color-bg-surface-emphasis",
      "--p-color-text-info",
      "--p-color-text-success",
      "--p-color-text-caution",
      "--p-color-text-warning",
      "--p-color-text-critical",
      "--p-color-text-emphasis-on-soft",
    ];
    for (const role of roles) {
      expect(rootTokens.has(role), `light missing ${role}`).toBe(true);
      expect(darkOverrides.has(role), `dark missing ${role}`).toBe(true);
    }
    // Toast uses an inverse ink surface in both themes, so it is defined once on :root.
    for (const toastRole of [
      "--p-color-bg-toast",
      "--p-color-bg-toast-hover",
      "--p-color-text-toast",
      "--p-color-text-toast-muted",
      "--p-color-icon-toast-success",
    ]) {
      expect(rootTokens.has(toastRole), `missing ${toastRole}`).toBe(true);
      expect(darkOverrides.has(toastRole), `dark should not override ${toastRole}`).toBe(false);
    }
    // Top bar chrome adapts to theme: light paper in light, deep ink in dark.
    for (const shellRole of [
      "--p-color-shell-bg",
      "--p-color-shell-elevated",
      "--p-color-shell-hover",
      "--p-color-shell-line",
      "--p-color-shell-border",
      "--p-color-shell-ink",
      "--p-color-shell-secondary",
      "--p-color-shell-muted",
      "--p-color-shell-focus",
      "--p-color-shell-paper-pill",
      "--p-color-shell-paper-ink",
    ]) {
      expect(rootTokens.has(shellRole), `missing ${shellRole}`).toBe(true);
      expect(darkOverrides.has(shellRole), `dark missing ${shellRole}`).toBe(true);
    }
  });

  it("meets WCAG AA contrast for text, controls and semantic tones in both themes", () => {
    for (const theme of ["light", "dark"] as const) {
      const surfaces = [
        "--p-color-bg",
        "--p-color-bg-surface",
        "--p-color-bg-surface-secondary",
        "--p-color-bg-surface-tertiary",
        "--p-color-bg-surface-hover",
        "--p-color-bg-surface-selected",
      ];
      for (const surface of surfaces) {
        expectContrast(theme, "--p-color-text", surface, 4.5);
        expectContrast(theme, "--p-color-text-secondary", surface, 4.5);
      }
      expectContrast(theme, "--p-color-text-tertiary", "--p-color-bg-surface", 4.5);
      expectContrast(theme, "--p-color-text-link", "--p-color-bg-surface", 4.5);
      expectContrast(theme, "--p-color-text-emphasis", "--p-color-bg-surface", 4.5);

      for (const fill of [
        "--p-color-bg-fill-brand",
        "--p-color-bg-fill-brand-hover",
        "--p-color-bg-fill-brand-active",
      ]) {
        expectContrast(theme, "--p-color-text-brand-on-bg-fill", fill, 4.5);
      }
      expectContrast(theme, "--p-color-text-on-emphasis", "--p-color-bg-fill-emphasis", 4.5);
      expectContrast(theme, "--p-color-text-critical-on-fill", "--p-color-bg-fill-critical", 4.5);
      expectContrast(
        theme,
        "--p-color-text-critical-on-fill",
        "--p-color-bg-fill-critical-hover",
        4.5,
      );

      expectContrast(theme, "--p-color-border-input", "--p-color-bg-surface", 3);
      expectContrast(theme, "--p-color-border-input", "--p-color-input-bg-surface", 3);
      expectContrast(theme, "--p-color-border-focus", "--p-color-bg-surface", 3);
      expectContrast(theme, "--p-color-border-focus", "--p-color-bg", 3);

      const tones = ["info", "success", "caution", "warning", "critical"] as const;
      for (const tone of tones) {
        expectContrast(
          theme,
          `--p-color-text-${tone}`,
          `--p-color-bg-surface-${tone}`,
          4.5,
        );
        expectContrast(
          theme,
          `--p-color-icon-${tone}`,
          `--p-color-bg-surface-${tone}`,
          3,
        );
      }
      expectContrast(
        theme,
        "--p-color-text-emphasis-on-soft",
        "--p-color-bg-surface-emphasis",
        4.5,
      );

      expectContrast(theme, "--p-color-text-toast", "--p-color-bg-toast", 4.5);
      expectContrast(theme, "--p-color-text-toast-muted", "--p-color-bg-toast", 4.5);
      expectContrast(theme, "--p-color-icon-toast-success", "--p-color-bg-toast", 3);

      for (const shellBg of [
        "--p-color-shell-bg",
        "--p-color-shell-elevated",
        "--p-color-shell-hover",
      ]) {
        expectContrast(theme, "--p-color-shell-ink", shellBg, 4.5);
        expectContrast(theme, "--p-color-shell-secondary", shellBg, 4.5);
      }
      expectContrast(theme, "--p-color-shell-muted", "--p-color-shell-bg", 4.5);
      expectContrast(theme, "--p-color-shell-paper-ink", "--p-color-shell-paper-pill", 4.5);
    }
  });

  it("keeps the component layer aligned with the Polaris contract", () => {
    expect(componentsCss).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(componentsCss).not.toMatch(/--cds-/);
    expect(componentsCss).toMatch(/\.btn-primary\s*\{[^}]*background:\s*var\(--p-color-bg-fill-brand\)/);
    expect(componentsCss).toMatch(/\.btn-primary:active[^{]*\{[^}]*box-shadow:\s*var\(--p-shadow-button-primary-inset\)/);
    expect(componentsCss).toMatch(/\.btn-secondary[\s\S]*?background:\s*var\(--p-color-bg-fill\)/);
    expect(componentsCss).toMatch(/\.btn-success\s*\{[^}]*background:\s*var\(--p-color-bg-fill-success\)/);
    expect(componentsCss).toMatch(/\.btn-group\s*\{[^}]*gap:\s*var\(--p-space-button-group-gap\)/);
    expect(componentsCss).toMatch(/\.input\s*\{[^}]*border:\s*var\(--p-border-width-025\) solid var\(--p-color-border-input\)/);
    expect(componentsCss).toMatch(/\.input\s*\{[^}]*border-radius:\s*var\(--p-border-radius-200\)/);
    expect(componentsCss).toMatch(/\.input:focus\s*\{[^}]*outline:\s*var\(--p-border-width-050\) solid var\(--p-color-border-focus\)/);
    expect(componentsCss).toMatch(/\.tag,[\s\S]*?border-radius:\s*var\(--p-border-radius-200\)/);
    expect(componentsCss).toMatch(/\.badge\s*\{|\.tag,[\s\S]*?\.badge\s*\{/);
    expect(componentsCss).toMatch(/\.radio\s*\{[^}]*border-radius:\s*var\(--p-border-radius-full\)/);
    expect(componentsCss).toMatch(/\.checkbox:indeterminate\s*\{/);
    expect(componentsCss).toMatch(/\.divider\s*\{[^}]*border-top:\s*var\(--p-border-width-025\)/);
    expect(componentsCss).toMatch(/\.link\s*\{[^}]*color:\s*var\(--p-color-text-link\)/);
    expect(componentsCss).toMatch(/\.spinner\s*\{[^}]*animation:\s*spinner-rotate/);
    expect(componentsCss).toMatch(/\.tooltip\s*\{[^}]*background:\s*var\(--p-color-bg-inverse\)/);
    expect(componentsCss).toMatch(/\.popover\s*\{[^}]*box-shadow:\s*var\(--p-shadow-400\)/);
    expect(componentsCss).toMatch(/\.avatar\s*\{[^}]*border-radius:\s*var\(--p-border-radius-full\)/);
    expect(componentsCss).toMatch(/\.modal-header\s*\{/);
    expect(componentsCss).toMatch(/\.modal-title\s*\{[^}]*color:\s*var\(--p-color-text-heading\)/);
    expect(componentsCss).toMatch(/\.modal-panel\s*\{[^}]*border-radius:\s*var\(--p-border-radius-400\)/);
    expect(componentsCss).toMatch(/\.modal-footer\s*\{[^}]*justify-content:\s*flex-end/);
    expect(componentsCss).toMatch(/\.banner,\s*\.inline-note\s*\{/);
    expect(componentsCss).toMatch(/\.tab-link\[data-active="true"\][\s\S]*?background:\s*var\(--p-color-bg-fill-transparent-selected\)/);
    expect(componentsCss).toMatch(/\.switcher-btn\[data-active="true"\][\s\S]*?background:\s*var\(--p-color-bg-fill-brand\)/);
    expect(componentsCss).toMatch(/\.nav-item\[data-active="true"\]\s*\{[^}]*background:\s*var\(--p-color-bg-surface\)/);
    expect(componentsCss).toMatch(/\.progress-track\s*\{[^}]*height:\s*var\(--p-space-100\)/);
    expect(componentsCss).toContain("prefers-reduced-motion");
    expect(componentsCss).toMatch(/min-height:\s*2\.75rem/);
  });

  it("bridges legacy aliases only through var(--p-*) references", () => {
    const aliases = [
      "--bg",
      "--surface",
      "--surface-elevated",
      "--surface-hover",
      "--surface-selected",
      "--ink",
      "--ink-secondary",
      "--ink-muted",
      "--brand",
      "--brand-text",
      "--brand-soft",
      "--on-brand",
      "--accent",
      "--line",
      "--line-strong",
      "--field-bg",
      "--focus-ring",
      "--success",
      "--warning",
      "--danger",
      "--danger-solid-bg",
      "--font-body",
      "--radius-md",
      "--ease-productive",
      "--duration-fast",
    ];
    for (const alias of aliases) {
      const value = rootTokens.get(alias);
      expect(value, `missing bridge alias ${alias}`).toBeDefined();
      expect(value ?? "", `${alias} must reference var(--p-*)`).toMatch(/^var\(--p-[a-z0-9-]+\)$/);
    }
  });
});
