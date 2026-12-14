/* ------------------------------------------------------------------ *
 *  BabelOS · Kurulu eklenti politikası (saf, DOM'suz)
 *  İki soruyu yanıtlar:
 *  1. İmzalı bir eklentinin yayıncı anahtarı sonradan iptal edildiyse
 *     eklenti artık çalışmamalıdır (yalnızca yeni kurulum değil).
 *  2. Mağazadan gelen betik eklentisi de elle seçilen dosyayla aynı
 *     izin metnini göstermek zorundadır.
 *  Bu modül durum tutmaz; çağıran güven deposunu ve manifesti verir.
 * ------------------------------------------------------------------ */

/** Kurulu eklentiden politika için gereken alanlar (InstalledExtension'ın alt kümesi). */
export interface PolicyExtension {
  kind: "rules" | "script";
  /** Kurulumdaki imza durumu. Yalnızca imzalı kurulumlarda anahtar kimliği vardır. */
  signatureState?: "unsigned" | "valid" | "trusted";
  /** İmzalayan anahtarın parmak izi (varsa). */
  signerKeyId?: string;
}

export type ExtensionPolicyReason = "key-revoked" | "signature-missing";

/**
 * Eklentiyi çalıştırmayı engelleyen nedeni döner; çalışabilirse null.
 * - İmzalı kurulum yapılmış ama anahtar kimliği yoksa: politika uygulanamaz,
 *   bu yüzden eklenti çalıştırılmaz (güvenli taraf).
 * - Anahtar iptal edilmişse: eklenti çalışmaz, yeniden kurulum da reddedilir.
 */
export function extensionPolicyReason(extension: PolicyExtension, revokedKeyIds: ReadonlySet<string>): ExtensionPolicyReason | null {
  const signed = extension.signatureState === "valid" || extension.signatureState === "trusted";
  if (!signed) return null;
  if (typeof extension.signerKeyId !== "string" || !/^[0-9a-f]{32}$/.test(extension.signerKeyId)) return "signature-missing";
  return revokedKeyIds.has(extension.signerKeyId) ? "key-revoked" : null;
}

/**
 * Adres için uygulanacak kural listesini filtreler: devre dışı ya da
 * politikaya takılan eklentilerin kuralları uygulanmaz.
 */
export function activeRuleExtensions<T extends PolicyExtension & { enabled?: boolean }>(
  extensions: readonly T[],
  revokedKeyIds: ReadonlySet<string>,
): T[] {
  return extensions.filter((extension) => extension.enabled !== false && extensionPolicyReason(extension, revokedKeyIds) === null);
}

/** İmzalı bir doğrulamadan kurulumda saklanacak anahtar parmak izini çıkarır. */
export function signerKeyIdFrom(verification: { status: string; keyId?: string }): string | undefined {
  if (verification.status !== "valid" && verification.status !== "trusted") return undefined;
  return typeof verification.keyId === "string" && /^[0-9a-f]{32}$/.test(verification.keyId) ? verification.keyId : undefined;
}

/** Betik eklentisi kurulacaksa gösterilecek izin metni (mağaza ve dosya seçici aynı metni kullanır). */
export function scriptConsentText(name: string, permissionNote?: string): string {
  const note = permissionNote?.trim() || "Bu eklenti sayfalara kod enjekte eder.";
  return `${name}\n\n${note}\n\nBu eklentiyi kurmak istiyor musun?`;
}

/**
 * İmzalı bir uygulama (.bapp) için aynı kural: anahtar sonradan iptal
 * edildiyse uygulama açılmaz. İmzasız uygulamalar etkilenmez.
 */
export interface PolicyApp {
  signature?: "unsigned" | "valid" | "trusted";
  signerKeyId?: string;
}

export function appPolicyReason(app: PolicyApp, revokedKeyIds: ReadonlySet<string>): ExtensionPolicyReason | null {
  const signed = app.signature === "valid" || app.signature === "trusted";
  if (!signed) return null;
  if (typeof app.signerKeyId !== "string" || !/^[0-9a-f]{32}$/.test(app.signerKeyId)) return "signature-missing";
  return revokedKeyIds.has(app.signerKeyId) ? "key-revoked" : null;
}

export function policyStatusLabel(reason: ExtensionPolicyReason): string {
  return reason === "key-revoked"
    ? "yayıncı anahtarı iptal edildi"
    : "imzalı kurulum doğrulanamıyor";
}

/**
 * Yerel masaüstü köprüsüne gönderilecek senkronizasyon planı (saf):
 * - `revokedKeyIds`: ana süreç kalıcı olarak yasaklar; yeniden başlatmada
 *   da iptal edilmiş betik eklentileri yüklenmez (açılış yarışı kapatılır).
 * - `scriptEnabled`: betik eklentilerinin köprüdeki nihai etkinlik durumu;
 *   kullanıcıların kapattığı eklentiler yeniden başlatmada da kapalı kalır.
 * Kural eklentileri köprüye gitmez (CSS'i kabuk tarafında uygulanır).
 */
export function desktopSyncPlan<T extends PolicyExtension & { id: string; enabled?: boolean }>(
  extensions: readonly T[],
  revokedKeyIds: ReadonlySet<string>,
): { revokedKeyIds: string[]; scriptEnabled: { id: string; enabled: boolean }[] } {
  return {
    revokedKeyIds: [...revokedKeyIds],
    scriptEnabled: extensions
      .filter((extension) => extension.kind === "script")
      .map((extension) => ({
        id: extension.id,
        enabled: extension.enabled !== false && extensionPolicyReason(extension, revokedKeyIds) === null,
      })),
  };
}
