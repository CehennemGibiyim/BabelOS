/** Parse a user-entered web address. Do not execute other URL schemes. */
export function parseWebAddress(input: string): string {
  const value = input.trim();
  if (!value || value.length > 8192 || /[\u0000-\u0020\u007f]/.test(value)) throw new Error("Geçerli bir web adresi girin.");
  if (/^(?:javascript|data|file|blob|mailto|about|ftp):/i.test(value)) throw new Error("Yalnızca HTTP ve HTTPS adresleri desteklenir.");
  let url: URL;
  try { url = new URL(value.includes("://") ? value : `https://${value}`); }
  catch { throw new Error("Geçerli bir web adresi girin."); }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Yalnızca HTTP ve HTTPS adresleri desteklenir.");
  if (!url.hostname || url.username || url.password) throw new Error("Adreste kullanıcı adı veya parola kullanmayın.");
  return url.href;
}

/** Convert only recognized single-video YouTube URLs, never arbitrary hosts. */
export function youtubeVideoEmbed(address: string): string | null {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/)?.[1] ?? null;
  else if (["youtube.com", "www.youtube.com", "m.youtube.com"].includes(host)) {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else id = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}
