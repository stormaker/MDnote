// Offline BPMN 2.0 XML renderer using bpmn-js
import BpmnViewer from "bpmn-js/lib/Viewer";

const svgCache = new Map<string, string>();

export async function renderBpmnSvg(
  xml: string
): Promise<{ ok: true; svg: string } | { ok: false; error: string }> {
  const trimmed = xml.trim();
  if (!trimmed) return { ok: false, error: "Empty BPMN 2.0 XML" };

  const cached = svgCache.get(trimmed);
  if (cached) return { ok: true, svg: cached };

  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-9999px;top:-9999px;width:1200px;height:800px;visibility:hidden;pointer-events:none;";
  document.body.appendChild(host);

  const viewer = new BpmnViewer({ container: host });
  try {
    await viewer.importXML(trimmed);
    const { svg } = await viewer.saveSVG();
    svgCache.set(trimmed, svg);
    return { ok: true, svg };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    try {
      viewer.destroy();
    } catch {
      // ignore cleanup error
    }
    host.remove();
  }
}
