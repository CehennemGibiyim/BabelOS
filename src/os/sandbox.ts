/** BabelOS · Sandbox yürütücü — kullanıcı kodu izole iframe içinde gerçekten koşar. */

export interface RunOutput {
  level: "log" | "warn" | "error" | "info";
  text: string;
}
export interface RunResult {
  output: RunOutput[];
  ok: boolean;
  error?: string;
  ms: number;
}

function stringify(v: unknown, depth = 0): string {
  if (v === null) return "null";
  if (v === undefined) return "undefined";
  if (typeof v === "string") return depth ? JSON.stringify(v) : v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (typeof v === "function") return `[Function: ${(v as Function).name || "anonim"}]`;
  try {
    return JSON.stringify(v, null, depth ? 0 : 2) ?? String(v);
  } catch {
    return String(v);
  }
}

export function runJS(code: string, timeoutMs = 5000): Promise<RunResult> {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const output: RunOutput[] = [];
    let done = false;
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;left:-9999px;width:0;height:0;border:0";
    frame.setAttribute("sandbox", "allow-scripts");

    const finish = (res: RunResult) => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      window.removeEventListener("message", onMsg);
      frame.remove();
      resolve(res);
    };

    const onMsg = (ev: MessageEvent) => {
      // Sandboxed frames have an opaque origin; authenticate by their WindowProxy.
      if (!frame.contentWindow || ev.source !== frame.contentWindow) return;
      const d = ev.data as { __babel?: boolean; level?: RunOutput["level"]; text?: string; type?: string; err?: string };
      if (!d || d.__babel !== true) return;
      if (d.type === "done") {
        finish({ output, ok: !output.some((o) => o.level === "error"), ms: Math.round(performance.now() - t0), error: d.err });
        return;
      }
      if (!["log", "warn", "error", "info"].includes(d.level ?? "")) return;
      if (typeof d.text !== "string") return;
      if (output.length >= 500) {
        finish({ output: [...output, { level: "warn", text: "Çıktı sınırına ulaşıldı (500 satır)." }], ok: false, ms: Math.round(performance.now() - t0), error: "output limit" });
        return;
      }
      output.push({ level: d.level!, text: d.text.slice(0, 10000) });
    };
    window.addEventListener("message", onMsg);

    // The JS runner does not need network, subframes, forms or other resource loads.
    // Inline script and eval remain necessary for this runner's current architecture.
    // This policy is defense in depth, not a complete hostile-code sandbox.
    const doc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; form-action 'none'; base-uri 'none'"></head><body><script>
const post=(m)=>parent.postMessage(Object.assign({__babel:true},m),'*');
['log','warn','error','info'].forEach(k=>{
  const orig=console[k].bind(console);
  console[k]=(...a)=>{ orig(...a); post({level:k,text:a.map(x=>(${stringify})(x)).join(' ')}); };
});
window.onerror=(m)=>{ post({level:'error',text:String(m)}); post({type:'done'}); return true; };
try{
  const R=(0,eval)(decodeURIComponent("SUM"));
  if(R!==undefined) console.log(R);
  post({type:'done'});
}catch(e){ post({level:'error',text:e && e.message ? e.name+': '+e.message : String(e)}); post({type:'done'}); }
<\/script></body></html>`;

    frame.srcdoc = doc.replace("SUM", encodeURIComponent(code));
    document.body.appendChild(frame);

    const watchdog = setTimeout(() => {
      finish({ output: [...output, { level: "warn", text: `⏱ ${timeoutMs} ms içinde bitmedi — yürütme durduruldu.` }], ok: false, ms: timeoutMs, error: "timeout" });
    }, timeoutMs);
  });
}

/**
 * Uygulama/önizleme içeriği için ortak CSP.
 * Yalnız inline <script>/<style> ve data:/blob: medya açıktır;
 * eval, harici betik ve tüm ağ istekleri kapalıdır. (Kod koşucu
 * runJS ayrı belgede 'unsafe-eval' tutar — mimarinin gereği.)
 */
const APP_CSP = `<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'\">`;

/** HTML önizlemesi: console köprüsü + örnek stil eklenmiş tam sayfa döndürür. */
export function previewHTML(html: string): string {
  const bridge = `<script>
const post=(m)=>parent.postMessage(Object.assign({__babel:true},m),'*');
['log','warn','error'].forEach(k=>{const o=console[k].bind(console);console[k]=(...a)=>{o(...a);post({level:k,text:a.map(x=>String(x)).join(' ')})}});
window.onerror=(m)=>{post({level:'error',text:String(m)});return true};
<\/script>`;
  // The policy must precede every byte of user HTML, including scripts before <head>.
  // It limits subresources, but navigation of the frame itself remains possible.
  const csp = APP_CSP;
  const style = /<head[^>]*>/i.test(html) ? "" : `<style>body{font-family:ui-sans-serif,system-ui;margin:0;padding:18px;background:#0b0d16;color:#e6e9f5}</style>`;
  // A leading doctype after our prefix would be ignored. Keep standards mode.
  const content = html.replace(/^\s*<!doctype\s+html\s*>/i, "");
  return `<!doctype html>${csp}${style}${bridge}${content}`;
}

/**
 * Lansman yolu: uygulama HTML'inin başına CSP politikasını koyar.
 * Politika kullanıcı HTML'inden ÖNCE gelir; harici betik/istek, eval ve
 * ağ bağlantısı tarayıcıca engellenir (inline <script>/<style> kalır).
 */
export function withAppCSP(html: string): string {
  return `<!doctype html>${APP_CSP}${html.replace(/^\s*<!doctype\s+html\s*>/i, "")}`;
}

/** AI çıktısından kod bloğu ayıklar. */
export function extractCode(md: string): string {
  const fence = md.match(/```(?:[a-zA-Z]*)\n([\s\S]*?)```/);
  if (fence) return fence[1].trim();
  return md.trim();
}

export function languageOf(path: string): "js" | "html" | "css" | "json" | "md" | "text" {
  const p = path.toLowerCase();
  if (p.endsWith(".js") || p.endsWith(".ts") || p.endsWith(".jsx")) return "js";
  if (p.endsWith(".html") || p.endsWith(".htm")) return "html";
  if (p.endsWith(".css")) return "css";
  if (p.endsWith(".json")) return "json";
  if (p.endsWith(".md")) return "md";
  return "text";
}
