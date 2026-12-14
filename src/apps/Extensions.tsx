import { useMemo, useState } from "react";
import { useOS } from "../os/store";
import { useTrust } from "../os/trust";
import {
  canLoadScriptExtensions,
  downloadExtension,
  installExtension,
  signAndDownloadExtension,
  pickExtensionFile,
  removeExtension,
  setExtensionEnabled,
  useExtensions,
  type InstalledExtension,
} from "../os/extensions";
import {
  createExtensionsDemo,
  createSampleExtension,
  EXAMPLE_RULES,
  type ExtensionManifest,
} from "../os/extensionSamples";
import { activeRules, rulesForAddress } from "../os/extensionPackage";
import { extensionPolicyReason, policyStatusLabel, scriptConsentText } from "../os/extensionPolicy";
import { Btn, Panel } from "../ui/kit";
import type { WindowState } from "../os/types";

const TEST_ADDRESS = "https://example.com/haberler";

export function Extensions({ win }: { win: WindowState }) {
  const installed = useExtensions((s) => s.extensions);
  const setRuleEnabled = useExtensions((s) => s.setRuleEnabled);
  const notify = useOS((s) => s.notify);
  const addLog = useOS((s) => s.addLog);
  const openApp = useOS((s) => s.openApp);
  const [busy, setBusy] = useState(false);
  const [testAddress, setTestAddress] = useState(TEST_ADDRESS);
  const native = canLoadScriptExtensions();
  const identity = useTrust((s) => s.identity);
  const revokedKeys = useTrust((s) => s.revoked);
  const revokedKeyIds = useMemo(() => new Set(revokedKeys.map((entry) => entry.keyId)), [revokedKeys]);

  /**
   * Disabled extensions must not inflate the active rule count, and neither must
   * extensions whose publisher key was revoked after installation: they stay
   * listed (so the user can see why) but they no longer run.
   */
  const [matched, blocked] = useMemo(() => {
    const runs: typeof installed = [];
    const stopped: { extension: (typeof installed)[number]; reason: NonNullable<ReturnType<typeof extensionPolicyReason>> }[] = [];
    for (const extension of installed) {
      const reason = extensionPolicyReason(extension, revokedKeyIds);
      if (reason) stopped.push({ extension, reason });
      else runs.push(extension);
    }
    return [rulesForAddress(runs.filter((e) => e.enabled), testAddress), stopped] as const;
  }, [installed, testAddress, revokedKeyIds]);
  const totalRules = installed.reduce((sum, e) => sum + (e.enabled && !extensionPolicyReason(e, revokedKeyIds) ? activeRules(e).length : 0), 0);
  const scriptCount = installed.filter((e) => e.kind === "script").length;

  const importFile = () => {
    setBusy(true);
    pickExtensionFile(() => setBusy(false));
  };

  const installSample = async (sample: ExtensionManifest) => {
    const result = await installExtension(sample, sample.kind === "script" ? window.confirm(scriptConsentText(sample.name, sample.permissionNote)) : false);
    if (!result.ok) notify("Eklenti kurulamadı", result.message, "🧩", "err");
    else addLog("ok", `örnek eklenti kuruldu: ${sample.name}`);
  };

  const remove = async (extension: InstalledExtension) => {
    if (!window.confirm(`${extension.name} kaldırılsın mı?`)) return;
    await removeExtension(extension.id);
    notify(`${extension.name} kaldırıldı`, "Eklenti ve kuralları devre dışı bırakıldı.", "🧩", "warn");
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <Panel title="Tarayıcı eklentileri">
          <p className="text-[12px] leading-relaxed text-white/55">
            Windows'taki eklenti mağazası gibi: bir <b className="text-white/80">.bext</b> dosyası indir, kur, aç/kapat.
            <b className="text-white/80"> Kural eklentileri</b> yalnızca CSS gizler/değiştirir, ağ erişimi yoktur ve web demosunda da çalışır.
            <b className="text-white/80"> Betik eklentileri</b> sayfaya kod enjekte ettiği için yalnızca açık izinle ve yerel masaüstü kabuğunda çalışır.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="primary" onClick={importFile} disabled={busy}>{busy ? "Seçiliyor…" : "⬇ .bext dosyası seç ve kur"}</Btn>
            <Btn onClick={() => { const sample = createSampleExtension(); downloadExtension(sample); notify("Örnek eklenti indirildi", "Ayarlar → eklentiler üzerinden kurabilirsin.", "🧩", "ok"); }}>
              🧩 Örnek kural eklentisi indir
            </Btn>
            <Btn onClick={() => { const demo = createExtensionsDemo(); demo.forEach((e) => downloadExtension(e)); notify("Üç eklenti indirildi", "Temiz Oku, Koyu Mod ve Zamanlayıcı .bext dosyaları indirildi.", "🧩", "ok"); }}>
              ⬇ Üç örnek paketi indir
            </Btn>
          </div>
          <div className={`mt-3 rounded-xl border p-2.5 text-[11.5px] ${native ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}`}>
            {native
              ? "Yerel kabuk algılandı: betik eklentileri açık izinle yüklenebilir; imza kontrolü paketlerle aynıdır."
              : "Web demosu: yalnızca kural eklentileri etkin. Betik eklentileri deneysel masaüstü kabuğunda çalışır."}
          </div>
        </Panel>

        <Panel title={`Kurulu eklentiler · ${installed.length} (${totalRules} etkin kural, ${scriptCount} betik${blocked.length ? `, ${blocked.length} durduruldu` : ""})`}>
          {!installed.length && (
            <div className="space-y-2 text-[12px] text-white/45">
              <p>Henüz eklenti yok. Yukarıdan bir <b>.bext</b> seç ya da hazır örneklerden birini kur:</p>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_RULES.slice(0, 3).map((rule, index) => (
                  <Btn key={rule.id} size="sm" onClick={() => { const sample = createSampleExtension(index); void installSample(sample); }}>{rule.label}</Btn>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-2">
            {installed.map((extension) => {
              const rules = extension.rules ?? [];
              const blockedReason = extensionPolicyReason(extension, revokedKeyIds);
              return (
                <div key={extension.id} className={`rounded-xl border p-2.5 ${blockedReason ? "border-red-400/30 bg-red-500/[0.07]" : "border-white/10 bg-white/[0.04]"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-[15px]">{extension.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold text-white/90">{extension.name}</div>
                      <div className="truncate text-[10.5px] text-white/40">
                        {extension.kind === "script" ? "betik" : "kural"} · {extension.provider ?? "bilinmiyor"} · {rules.length} kural
                        {extension.signatureState === "trusted" ? ` · 🔏 güvenilir imza (${extension.signer ?? "?"})` : extension.signatureState === "valid" ? ` · 🔏 imzalı (${extension.signer ?? "?"})` : " · imzasız"}
                        {extension.kind === "script" && !extension.desktopLoaded ? " · masaüstüne yüklenmedi" : ""}
                        {blockedReason ? ` · ⛔ ${policyStatusLabel(blockedReason)} — çalışmıyor` : ""}
                      </div>
                      {blockedReason && (
                        <div role="alert" className="mt-1 text-[10.5px] leading-snug text-red-200/80">
                          {blockedReason === "key-revoked"
                            ? "Bu eklentiyi imzalayan yayıncı anahtarı iptal edildi. Eklenti listede kalır ama kuralları uygulanmaz; yeniden kurulum da reddedilir."
                            : "İmzalı olarak kurulmuş ama anahtar parmak izi kayıtlı değil; güvenli taraf için çalıştırılmıyor. Kaldırıp yeniden kur."}
                        </div>
                      )}
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-white/60">
                      <input type="checkbox" checked={extension.enabled} onChange={(e) => setExtensionEnabled(extension.id, e.target.checked)} />
                      etkin
                    </label>
                    <Btn size="sm" variant="ghost" onClick={() => { downloadExtension(extension); notify("Eklenti indirildi", `${extension.id}.bext`, "🧩", "ok"); }}>Dışa aktar</Btn>
                    {identity && (
                      <Btn size="sm" title="Yayıncı anahtarınla imzala ve .bext indir" onClick={() => {
                        void signAndDownloadExtension(extension, identity)
                          .then(() => notify("İmzalı eklenti indirildi", `${extension.name} · ${identity.name}`, "🔏", "ok"))
                          .catch((e: unknown) => notify("İmzalanamadı", e instanceof Error ? e.message : "Bilinmeyen hata", "err"));
                      }}>🔏 İmzala</Btn>
                    )}
                    <Btn size="sm" variant="danger" onClick={() => void remove(extension)}>Kaldır</Btn>
                  </div>
                  {extension.desc && <p className="mt-1 text-[11px] text-white/45">{extension.desc}</p>}
                  {rules.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {rules.map((rule) => (
                        <li key={rule.id} className="flex items-center gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] text-white/60">
                          <input type="checkbox" aria-label={`${rule.label} kuralı`} checked={rule.enabled !== false}
                            onChange={(e) => setRuleEnabled(extension.id, rule.id, e.target.checked)} />
                          <span className="flex-1 truncate">{rule.label} <span className="text-white/30">· {rule.urls.map((f) => `${f.type}:${f.value}`).join(", ")}</span></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title="Kural testi">
          <p className="mb-2 text-[11.5px] text-white/45">Bir adres yaz; hangi kural ve gizleme seçicilerinin uygulanacağını gör. Bu adres ağa gönderilmez.</p>
          <input aria-label="Test adresi" value={testAddress} onChange={(e) => setTestAddress(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
          <div className="mt-2 space-y-1 text-[11.5px]">
            {!matched.length && <div className="text-white/35">Bu adres için etkin kural yok.</div>}
            {matched.map(({ extension, rule }) => (
              <div key={`${extension.id}:${rule.id}`} className="rounded-lg border border-cyan-300/20 bg-cyan-500/10 px-2 py-1 text-cyan-100">
                <b>{extension.name}</b> · {rule.label}
                {!!rule.hide?.length && <span className="text-cyan-200/70"> · {rule.hide.join(", ")} gizlenir</span>}
              </div>
            ))}
          </div>
          <div className="mt-3 text-[11px] text-white/35">
            Kural biçimi Chromium bildirimsel kural dilinin bir alt kümesidir: <code>urls</code> için <code>domain</code>, <code>host</code>, <code>contains</code>; ek olarak <code>hide</code> (seçici listesi) ve <code>css</code>.
          </div>
          <div className="mt-2">
            <Btn size="sm" onClick={() => openApp("browser")}>Babel Web'i aç ve dene</Btn>
          </div>
        </Panel>

        <div className="px-1 text-[10.5px] leading-relaxed text-white/30">
          Eklentiler imzasız ve mağazasız. Kural eklentileri konuk sayfaya yalnızca bir <code>&lt;style&gt;</code> ekler; betik eklentileri tam sayfa erişimi demektir, yalnızca güvendiğin eklentileri kur.
          {win.props?.seed ? ` Son eylem: ${String(win.props.seed)}` : ""}
        </div>
      </div>
    </div>
  );
}
