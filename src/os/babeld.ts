/* ------------------------------------------------------------------ *
 *  BabelOS kabuğu → yerel babeld
 *
 *  Web demosu (http/https): aynı köken `/babelapi/…` (vite ara katmanı);
 *  belirteç kullanılmaz ve hiçbir yere gönderilmez.
 *  ISO / masaüstü (file://): babeld 127.0.0.1:1777'dedir ve her istek
 *  oturum belirteci ister. Belirteç iki yoldan gelir:
 *    - ISO: `babel-shell` başlatıcısı `#babeld-token=…` parçasıyla verir;
 *      kabuk onu yalnız bu sekmenin sessionStorage'ına alır ve adresten siler.
 *    - Electron (Linux): ana süreç belirteç dosyasını okur (preload köprüsü).
 *  Sandbox'lı uygulama iframe'leri opak kökenlidir; belirtece erişemez.
 * ------------------------------------------------------------------ */

export const BABELD_API = "http://127.0.0.1:1777/api";
const STORAGE_KEY = "babelos.babeld-token";
const TOKEN_RE = /^[0-9a-f]{64}$/;

type TokenBridge = { babeld?: { token?: () => Promise<string | null> } };

/** API üs adresi: file:// kabuğu babeld'e, web kaynağı kendi /babelapi yoluna gider. */
export function apiBase(): string {
  if (typeof location !== "undefined" && location.protocol === "file:") return BABELD_API;
  return "/babelapi";
}

/** Başlatıcının URL parçasıyla verdiği belirteci alır ve adres çubuğundan siler. */
export function captureBabeldToken(win: Window = window): void {
  if (win.location.protocol !== "file:") return;
  const match = /^#babeld-token=([^&]*)$/.exec(win.location.hash);
  if (!match) return;
  if (TOKEN_RE.test(match[1])) win.sessionStorage.setItem(STORAGE_KEY, match[1]);
  win.history.replaceState(win.history.state, "", win.location.pathname + win.location.search);
}

async function sessionToken(): Promise<string | null> {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored && TOKEN_RE.test(stored)) return stored;
  } catch {
    /* depolama kapalıysa köprüye bak */
  }
  const bridge = typeof window !== "undefined" ? (window as Window & { babelNative?: TokenBridge }).babelNative : undefined;
  const token = await bridge?.babeld?.token?.().catch(() => null);
  return token && TOKEN_RE.test(token) ? token : null;
}

/** fetch; yalnız babeld adresine giden isteklere oturum belirtecini ekler. */
export async function babeldFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!url.startsWith(`${BABELD_API}/`)) return fetch(url, init);
  const token = await sessionToken();
  if (!token) return fetch(url, init);
  const headers = new Headers(init.headers);
  headers.set("X-Babel-Token", token);
  return fetch(url, { ...init, headers });
}
