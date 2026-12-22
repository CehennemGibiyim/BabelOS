/* ------------------------------------------------------------------ *
 *  İlk açılış sihirbazı (OOBE) — saf yardımcılar.
 *
 *  `resolveOnboardingCompleted`: kayıtlı ayarlar yoksa (taze kurulum)
 *  sihirbaz bekler (false); kayıtlı ayar var ama alan yoksa eski
 *  kurulum sayılır ve yükseltmede kullanıcı zorlanmaz (true); alan
 *  açıksa değeri aynen korunur (false = sihirbaz yarım kalmış).
 * ------------------------------------------------------------------ */

export function resolveOnboardingCompleted(stored: unknown): boolean {
  if (!stored || typeof stored !== "object") return false;
  const value = (stored as { onboardingCompleted?: unknown }).onboardingCompleted;
  return typeof value === "boolean" ? value : true;
}

/**
 * Sihirbaz kullanıcı adını temizler/doğrular: boşluklar tek boşluğa iner,
 * 1-24 karakter ve yol/işaret sorunlu karakterler olmayan ad geçer.
 * Geçersizse `null` döner.
 */
export function cleanSetupUserName(value: string): string | null {
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean || clean.length > 24) return null;
  if (/[/\\:*?"<>|\u0000-\u001f\u007f]/.test(clean)) return null;
  return clean;
}
