import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* Mağaza katalog proxy'si — OS-COMPARISON'ın son açık maddesi.
   Statik hosting (GitHub Pages) sunucu barındıramaz; bu middleware dev ve
   preview sunucusunda (lokal + ISO web demosu) aynı `/babelapi/store-proxy`
   semantiğini sunar. Whitelist dışına, http'ye ve erişilemeyen hedeflere
   karşı dürüst `{ok:false}` JSON'u döner — ayna modu her zaman yedektir. */
const PROXY_HOSTS = new Set([
  "apps.microsoft.com",
  "play.google.com",
  "chromewebstore.google.com",
  "github.com",
  "www.microsoft.com",
]);

type StoreProxyResult = { ok: boolean; status?: number; title?: string; url?: string; error?: string };

/** https + whitelist değilse hata metni döndürür (babeld ile aynı kural). */
function proxyBlock(target: URL): string | null {
  if (target.protocol !== "https:") return "yalnızca https";
  const host = target.hostname.toLowerCase();
  return [...PROXY_HOSTS].some((h) => host === h || host.endsWith(`.${h}`)) ? null : `whitelist dışı host: ${host}`;
}

export async function storeProxyFetch(raw: string | null, fetchImpl: typeof fetch = fetch): Promise<StoreProxyResult> {
  if (!raw) return { ok: false, error: "url yok" };
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return { ok: false, error: "geçersiz url" };
  }
  const signal = AbortSignal.timeout(8000);
  try {
    // Yönlendirmeler elle izlenir: whitelist'teki bir host dışarıya yönlendiremez.
    for (let hop = 0; hop <= 5; hop++) {
      const blocked = proxyBlock(target);
      if (blocked) return { ok: false, error: blocked };
      const r = await fetchImpl(target, {
        headers: { "user-agent": "BabelOS-Store-Proxy/1.0 (+https://github.com/CehennemGibiyim/BabelOS)" },
        signal,
        redirect: "manual",
      });
      const location = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (location) {
        void r.body?.cancel();
        target = new URL(location, target);
        continue;
      }
      const text = (await r.text()).slice(0, 200_000);
      const title = text.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() ?? "";
      return { ok: r.ok, status: r.status, title, url: target.href };
    }
    return { ok: false, error: "çok fazla yönlendirme" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "erişim hatası" };
  }
}

/* CRX indirme zinciri (Chrome Web Store → .bext): sunucu tarafında indirir,
   böylece tarayıcı CORS'u engellemez. URL istemciden değil sabit Google
   şablonundan kurulur (SSRF yok); kimlik [a-p]{32} ile sınırlı, boyut 16 MB
   ile sınırlı. GitHub Pages statik → uç nokta yok (istemci dürüst hata alır). */
const CRX_ID_RE = /^[a-p]{32}$/;
const CRX_MAX_BYTES = 16 * 1024 * 1024;
const CRX_UA = "BabelOS-Store-Proxy/1.0 (+https://github.com/CehennemGibiyim/BabelOS)";

function crxFetchTarget(id: string): string {
  return `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=120.0.0.0&acceptformat=crx2,crx3&x=id%3D${id}%26uc`;
}

type ConnectLike = (
  req: { url?: string },
  res: {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body: string | Uint8Array): void;
  },
  next: () => void,
) => void;

function storeProxyPlugin() {
  const sendJson = (res: Parameters<ConnectLike>[1], code: number, body: unknown) => {
    res.statusCode = code;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify(body));
  };

  const middleware: ConnectLike = (req, res, next) => {
    if (!req.url) return next();

    if (req.url.startsWith("/babelapi/crx-fetch")) {
      const u = new URL(req.url, "http://localhost");
      const id = u.searchParams.get("id") ?? "";
      if (!CRX_ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: "geçersiz uzantı kimliği" });
      void (async () => {
        try {
          const upstream = await fetch(crxFetchTarget(id), {
            headers: { "user-agent": CRX_UA },
            redirect: "follow",
            signal: AbortSignal.timeout(20_000),
          });
          if (!upstream.ok || !upstream.body) return sendJson(res, 502, { ok: false, error: `upstream HTTP ${upstream.status}` });
          const reader = upstream.body.getReader();
          const chunks: Uint8Array[] = [];
          let total = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value.byteLength;
            if (total > CRX_MAX_BYTES) {
              await reader.cancel();
              return sendJson(res, 413, { ok: false, error: "CRX boyut sınırı" });
            }
            chunks.push(value);
          }
          const body = Buffer.concat(chunks.map((c) => Buffer.from(c)));
          res.statusCode = 200;
          res.setHeader("content-type", "application/octet-stream");
          res.setHeader("content-length", String(total));
          res.setHeader("cache-control", "no-store");
          res.end(body);
        } catch (e) {
          sendJson(res, 502, { ok: false, error: e instanceof Error ? e.message : "indirme hatası" });
        }
      })();
      return;
    }

    if (!req.url.startsWith("/babelapi/store-proxy")) return next();
    const u = new URL(req.url, "http://localhost");
    void storeProxyFetch(u.searchParams.get("url")).then((result) => sendJson(res, 200, result));
  };
  return {
    name: "babelos-store-proxy",
    configureServer(server: { middlewares: { use(fn: ConnectLike): void } }) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server: { middlewares: { use(fn: ConnectLike): void } }) {
      server.middlewares.use(middleware);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  server: { allowedHosts: [".e2b.app"] },
  plugins: [react(), tailwindcss(), viteSingleFile(), storeProxyPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
