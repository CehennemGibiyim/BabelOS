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
