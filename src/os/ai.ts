import type { AISettings, ChatMessage } from "./types";

// Automatic mode is local. Optional cloud accounts can incur charges.

export interface ChatResult {
  text: string;
  provider: string;
  model: string;
  ms: number;
}

export interface PuterLike {
  ai?: {
    chat?: (...a: unknown[]) => unknown;
    txt2img?: (...a: unknown[]) => unknown;
    listModels?: () => unknown;
  };
  auth?: { isSignedIn?: () => boolean; signIn?: () => unknown; getUser?: () => unknown };
}

export function getPuter(): PuterLike | null {
  const w = window as unknown as { puter?: PuterLike };
  return w.puter ?? null;
}

// Keep the desktop and its renderer independent of third-party scripts.
let pendingPuter: Promise<PuterLike | null> | undefined;
async function loadPuter() {
  if (getPuter()?.ai) return getPuter();
  if (!pendingPuter) {
    pendingPuter = new Promise<PuterLike | null>(resolve => {
      const script = document.createElement("script");
      const finish = () => {
        window.clearTimeout(timer);
        script.remove();
        resolve(getPuter());
      };
      const timer = window.setTimeout(finish, 8000);
      script.src = "https://js.puter.com/v2/";
      script.onload = script.onerror = finish;
      document.head.append(script);
    }).finally(() => { pendingPuter = undefined; });
  }
  return pendingPuter;
}

export function providerLabel(id: string): string {
  switch (id) {
    case "puter": return "Puter Cloud (anahtarsız)";
    case "ollama": return "Ollama · yerel";
    case "openai": return "Uyumlu uç nokta";
    case "local": return "Nucleus · çevrimdışı";
    default: return "Otomatik";
  }
}

/* ----------------------------- Nucleus ----------------------------- */

function safeMath(expr: string): number | null {
  const cleaned = expr
    .replace(/[x×]/gi, "*")
    .replace(/[÷:]/g, "/")
    .replace(/\^/g, "**")
    .replace(/,/g, ".")
    .replace(/[^0-9+\-*/().%\s*]/g, "");
  if (!/[0-9]/.test(cleaned) || !/[+\-*/%]/.test(cleaned)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const v = Function(`"use strict";return (${cleaned})`)();
    return typeof v === "number" && isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

const CODE_HINTS = ["kod", "code", "fonksiyon", "function", "javascript", "python", "script", "yaz bir", "program"];
const OS_HINTS = ["babel", "işletim sistemi", "iso", "kurulum", "derle", "çekirdek", "kernel"];
const LIST_HINTS = ["liste", "fikir", "plan", "adım", "nasıl", "öner"];

function nucleusAnswer(messages: ChatMessage[]): string {
  const last = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const q = last.toLowerCase().trim();

  const math = safeMath(last);
  if (math !== null) {
    return `**Nucleus (çevrimdışı) · hesap**

\`${last.trim()}\` = **${math}**

Bulut modeli bağlı olduğunda adım adım çözümleme de eklenir.
Sağlayıcıyı **Ayarlar → Yapay Zeka** bölümünden değiştirebilirsin.`;
  }

  if (/^(selam|merhaba|hey|hi|hello|günaydın|naber)/.test(q)) {
    return `Merhaba 👋 Ben **Nucleus** — BabelOS'un tarayıcı içinde çalışan yerel zekası.

Şu anda bulut modeline bağlanamadığım için deterministik motoru kullanıyorum. Yine de şunları gerçekten yapabilirim:

- \`ls\`, \`cat\`, \`mkdir\` gibi gerçek dosya sistemi komutları
- \`run merhaba.js\` ile kodu sandbox'ta çalıştırmak
- \`forge "yapılacaklar uygulaması"\` ile uygulama üretip kurmak
- Hesaplama, plan çıkarma, doküman yazma

Üretken bir modeli yerel olarak kullanmak için **Ayarlar → Yapay Zeka → Ollama** seçeneğini kullanabilirsin.`;
  }

  if (OS_HINTS.some((h) => q.includes(h))) {
    return `### BabelOS mimarisi

| Katman | Görev |
| --- | --- |
| \`babel-kernel\` | Zamanlayıcı, süreç tablosu, izolasyon |
| \`babeld\` | Yapay zeka daemon: socket + HTTP API, sağlayıcı yönlendirme |
| \`babel-shell\` | Wayland kabuk, pencere yöneticisi, dock |
| \`nucleus\` | Çevrimdışı yerel zeka (ağ yoksa devreye girer) |

**ISO derleme:** \`make iso\` → archiso profili ile \`.iso\` üretilir.
**Kurulum:** ISO'yu yaz → \`babel-install\` → tek komutla tüm disk.
GitHub Actions ile ISO'yu bedava derleyebilirsin (halka açık depolarda dakikalar ücretsizdir).

Bu bölümün tam metni **El Kitabı** ve **ISO Stüdyosu** uygulamalarında var.`;
  }

  if (CODE_HINTS.some((h) => q.includes(h))) {
    return `İşte çalışır bir örnek (Kod Stüdyosu'na kopyalayıp **Çalıştır**'a basabilirsin):

\`\`\`js
// BabelOS · Nucleus kod üretimi
function grupla(liste, anahtar) {
  return liste.reduce((acc, oge) => {
    const k = typeof anahtar === "function" ? anahtar(oge) : oge[anahtar];
    (acc[k] ||= []).push(oge);
    return acc;
  }, {});
}

const kayitlar = [
  { ad: "Ali", sehir: "İzmir" },
  { ad: "Ayşe", sehir: "Ankara" },
  { ad: "Mert", sehir: "İzmir" },
];
console.log(grupla(kayitlar, "sehir"));
\`\`\`

Bulut modeli bağlıyken istediğin dile ve çerçeveye göre üretim yapılır.`;
  }

  if (LIST_HINTS.some((h) => q.includes(h))) {
    return `**Plan taslağı (Nucleus):**

1. **Hedefi netleştir** — istenen çıktıyı tek cümlede tanımla.
2. **Girdileri topla** — dosya, veri ya da bağlamı sisteme ver (\`cat\`, sürükle-bırak).
3. **Üret** — zekadan taslak isteyerek başla, mükemmeli sonraya bırak.
4. **Doğrula** — Kod Stüdyosu'nda çalıştır, Test Merkezi ile denetle.
5. **Paketle** — sonucu \`/apps\` altına yaz, dock'a sabitle.

Bulut modeli bağlıyken bu adımlar senin bağlamına göre kişiselleşir.`;
  }

  if (/özet|summary/.test(q)) {
    return `**Özet (Nucleus):** Aşağıdaki metni bulut modeli olmadan kısaltamam; ancak metin uzunluğu **${last.length}** karakter ve yaklaşık **${last.split(/\s+/).length}** kelime.

Bulut modelini bağlarsan gerçek anlam özetini buraya yazacaktır.`;
  }

  return `**Nucleus · yerel yanıt**

İsteğin: _"${last.trim().slice(0, 220)}_

Ağ bağlantısı ya da ücretsiz bulut sağlayıcısı kapalıyken sınırlıyım. Şunları dene:

- \`help\` — kabuk komutlarının tam listesi
- \`ai <soru>\` — zekaya sor (bağlıysa bulut, değilse yerel)
- \`forge "not uygulaması"\` — anında uygulama üret ve kur
- \`verify\` — sistemin gerçekten çalıştığını test et

**Ayarlar → Yapay Zeka** ekranından ücretsiz bir sağlayıcı bağlarsan tüm uygulamalar tam kapasiteye çıkar.`;
}

async function* nucleusStream(messages: ChatMessage[]) {
  const text = nucleusAnswer(messages);
  const chunks = text.match(/[\s\S]{1,24}/g) ?? [];
  for (const c of chunks) {
    await new Promise((r) => setTimeout(r, 14));
    yield c;
  }
}

/* --------------------------- Sağlayıcılar --------------------------- */

/** Akış dışı yanıtlar için metin çıkarıcı. */
export function extractText(resp: unknown): string {
  if (resp == null) return "";
  if (typeof resp === "string") return resp;
  const r = resp as Record<string, any>;
  const c = r.message?.content ?? r.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p: any) => p?.text ?? "").join("");
  if (typeof r.text === "string") return r.text;
  return "";
}

async function* puterStream(cfg: AISettings, messages: ChatMessage[]) {
  const p = await loadPuter();
  if (!p?.ai?.chat) throw new Error("puter.js yüklenmedi (CDN engellenmiş olabilir)");
  const model = cfg.puterModel || undefined;
  const resp = (await p.ai.chat(messages, { model, stream: true, temperature: cfg.temperature })) as AsyncIterable<any>;
  let any = false;
  for await (const part of resp) {
    const chunk = part?.text ?? part?.message?.content ?? "";
    if (chunk) {
      any = true;
      yield String(chunk);
    }
  }
  if (!any) throw new Error("boş yanıt döndü");
}

async function* ollamaStream(cfg: AISettings, messages: ChatMessage[]) {
  const url = (cfg.ollamaUrl || "http://localhost:11434").replace(/\/$/, "") + "/api/chat";
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: cfg.ollamaModel || "llama3.2", messages, stream: true, options: { temperature: cfg.temperature } }),
  });
  if (!res.ok || !res.body) throw new Error(`Ollama HTTP ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const j = JSON.parse(line);
        if (j.message?.content) yield j.message.content as string;
        if (j.error) throw new Error(j.error);
      } catch {
        /* parça satır, atla */
      }
    }
  }
}

async function* openaiStream(cfg: AISettings, messages: ChatMessage[]) {
  const base = (cfg.baseUrl || "").replace(/\/$/, "");
  if (!base) throw new Error("uç nokta adresi boş");
  const res = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: JSON.stringify({ model: cfg.ollamaModel || "gpt-4o-mini", messages, stream: true, temperature: cfg.temperature }),
  });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} — ${await res.text().catch(() => "")}`.slice(0, 160));
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        const j = JSON.parse(payload);
        const d = j.choices?.[0]?.delta?.content;
        if (d) yield d as string;
      } catch {
        /* atla */
      }
    }
  }
}

export type ProviderId2 = "puter" | "ollama" | "openai" | "local";

export async function pickProvider(cfg: AISettings): Promise<ProviderId2> {
  if (cfg.provider !== "auto") return cfg.provider;
  if (cfg.ollamaUrl && await ollamaAlive(cfg)) return "ollama";
  return "local";
}

export async function ollamaAlive(cfg: AISettings): Promise<boolean> {
  try {
    const r = await fetch((cfg.ollamaUrl || "http://localhost:11434").replace(/\/$/, "") + "/api/tags", { signal: AbortSignal.timeout(2500) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function* streamChat(
  cfg: AISettings,
  messages: ChatMessage[],
  forced?: ProviderId2,
): AsyncGenerator<{ delta?: string; provider?: ProviderId2; error?: string }> {
  const id = forced ?? (await pickProvider(cfg));
  yield { provider: id };
  try {
    const src =
      id === "puter" ? puterStream(cfg, messages)
      : id === "ollama" ? ollamaStream(cfg, messages)
      : id === "openai" ? openaiStream(cfg, messages)
      : nucleusStream(messages);
    for await (const d of src) yield { delta: d, provider: id };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Ağ hatalarında kullanıcıyı boş bırakmadan yerel motora düş
    if (id !== "local") {
      yield { error: `${providerLabel(id)} başarısız: ${msg} → Nucleus'a düşülüyor` };
      for await (const d of nucleusStream(messages)) yield { delta: d, provider: "local" };
    } else {
      yield { error: msg };
    }
  }
}

export async function chatOnce(cfg: AISettings, messages: ChatMessage[], forced?: ProviderId2): Promise<ChatResult> {
  const t0 = performance.now();
  let text = "";
  let provider: ProviderId2 = forced ?? (await pickProvider(cfg));
  for await (const part of streamChat(cfg, messages, provider)) {
    if (part.provider) provider = part.provider;
    if (part.delta) text += part.delta;
    if (part.error) text = text || `⚠️ ${part.error}`;
  }
  const model =
    provider === "puter" ? cfg.puterModel || "varsayılan"
    : provider === "ollama" ? cfg.ollamaModel || "llama3.2"
    : provider === "openai" ? cfg.ollamaModel || "model"
    : "nucleus-local";
  return { text, provider, model, ms: Math.round(performance.now() - t0) };
}

/** JSON modu: sistemden geçerli JSON üretmesini ister, ilk bloğu ayrıştırır. */
export async function askJSON<T>(cfg: AISettings, system: string, user: string): Promise<T | null> {
  const res = await chatOnce(cfg, [
    { role: "system", content: system + "\nSADECE geçerli JSON döndür. Açıklama, markdown veya kod bloğu yazma." },
    { role: "user", content: user },
  ]);
  const m = res.text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}

/* --------------------------- Görüntü üretimi --------------------------- */

export async function generateImage(cfg: AISettings, prompt: string): Promise<{ url: string; provider: string }> {
  const p = cfg.provider === "puter" ? await loadPuter() : null;
  if (p?.ai?.txt2img) {
    try {
      const out = await p.ai.txt2img(prompt);
      const url = typeof out === "string" ? out : ((out as any)?.src ?? (out as any)?.url);
      if (url) return { url: String(url), provider: "puter.ai.txt2img" };
    } catch {
      /* yerel üretime düş */
    }
  }
  return { url: localArt(prompt), provider: "nucleus-art (yerel, deterministik)" };
}

/** Ağ yoksa: prompt'tan türetilen deterministik SVG veri URI'si üretir. */
export function localArt(prompt: string): string {
  let h = 0;
  for (let i = 0; i < prompt.length; i++) h = (h * 31 + prompt.charCodeAt(i)) >>> 0;
  const hues = [h % 360, (h / 7) % 360, (h / 13) % 360];
  const rings = Array.from({ length: 7 }, (_, i) => {
    const r = 30 + i * 26 + ((h >> i) % 22);
    const o = 0.16 + ((h >> (i * 3)) % 40) / 100;
    return `<circle cx="320" cy="320" r="${r}" fill="none" stroke="hsl(${hues[i % 3]},90%,62%)" stroke-opacity="${o}" stroke-width="${2 + (i % 4)}"/>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><defs><radialGradient id="g" cx="50%" cy="40%"><stop offset="0" stop-color="hsl(${hues[0]},80%,18%)"/><stop offset="1" stop-color="#05060a"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="18"/></filter></defs><rect width="640" height="640" fill="url(#g)"/><g filter="url(#b)">${rings}</g><g opacity="0.5">${rings}</g><text x="320" y="620" font-family="monospace" font-size="15" fill="rgba(255,255,255,.5)" text-anchor="middle">${prompt.slice(0, 46).replace(/[<>&]/g, "")}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/* --------------------------- Ses --------------------------- */

export function speak(text: string, lang = "tr-TR") {
  if (!("speechSynthesis" in window)) return false;
  const clean = text.replace(/[*_`#>|]/g, "").slice(0, 600);
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = lang;
  u.rate = 1.03;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

/** Tarayıcıya gömülü ücretsiz tanıma (Web Speech API). */
export function listen(onText: (t: string) => void, onEnd?: () => void): () => void {
  const SR = (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;
  if (!SR) {
    onEnd?.();
    return () => {};
  }
  const rec = new SR();
  rec.lang = "tr-TR";
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e: any) => {
    let t = "";
    for (let i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript;
    onText(t);
  };
  rec.onend = () => onEnd?.();
  rec.onerror = () => onEnd?.();
  rec.start();
  return () => {
    try { rec.stop(); } catch { /* yoksay */ }
  };
}
