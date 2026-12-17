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

async function storeProxyFetch(raw: string | null): Promise<StoreProxyResult> {
  if (!raw) return { ok: false, error: "url yok" };
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return { ok: false, error: "geçersiz url" };
  }
  if (target.protocol !== "https:") return { ok: false, error: "yalnızca https" };
  const host = target.hostname.toLowerCase();
  const allowed = [...PROXY_HOSTS].some((h) => host === h || host.endsWith(`.${h}`));
  if (!allowed) return { ok: false, error: `whitelist dışı host: ${host}` };
  try {
    const r = await fetch(target, {
      headers: { "user-agent": "BabelOS-Store-Proxy/1.0 (+https://github.com/CehennemGibiyim/BabelOS)" },
      signal: AbortSignal.timeout(8000),
      redirect: "follow",
    });
    const text = (await r.text()).slice(0, 200_000);
    const title = text.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1]?.trim() ?? "";
    return { ok: r.ok, status: r.status, title, url: target.href };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "erişim hatası" };
  }
}

type ConnectLike = (
  req: { url?: string },
  res: {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body: string): void;
  },
  next: () => void,
) => void;

function storeProxyPlugin() {
  const middleware: ConnectLike = (req, res, next) => {
    if (!req.url || !req.url.startsWith("/babelapi/store-proxy")) return next();
    const u = new URL(req.url, "http://localhost");
    void storeProxyFetch(u.searchParams.get("url")).then((result) => {
      res.statusCode = 200;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(JSON.stringify(result));
    });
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
