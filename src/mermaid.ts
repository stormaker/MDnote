import mermaid from "mermaid";

let initializedTheme: string | null = null;
let renderCounter = 0;
const svgCache = new Map<string, string>();

function ensureInit(isDark: boolean): void {
  const target = isDark ? "dark" : "default";
  if (initializedTheme === target) return;
  initializedTheme = target;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: target,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif',
  });
}

export async function renderMermaidSvg(
  code: string,
  isDark = false
): Promise<{ ok: true; svg: string } | { ok: false; error: string }> {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false, error: "Empty diagram" };

  const cacheKey = `${isDark ? "d" : "l"}:${trimmed}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return { ok: true, svg: cached };

  ensureInit(isDark);
  const id = `mdnote-mermaid-${++renderCounter}`;
  try {
    const { svg } = await mermaid.render(id, trimmed);
    svgCache.set(cacheKey, svg);
    return { ok: true, svg };
  } catch (err) {
    // Mermaid leaves temporary error element in DOM on failure — clean it up
    document.getElementById(`d${id}`)?.remove();
    document.getElementById(id)?.remove();
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function clearMermaidCache(): void {
  svgCache.clear();
  initializedTheme = null;
}
