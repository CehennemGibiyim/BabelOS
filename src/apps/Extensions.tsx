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
  createScriptSampleExtension,
  EXAMPLE_RULES,
  type ExtensionManifest,
} from "../os/extensionSamples";
import { activeRules, rulesForAddress } from "../os/extensionPackage";
import { extensionPolicyReason, scriptConsentText } from "../os/extensionPolicy";
import { useT } from "../os/i18n";
import { readyIcon } from "../os/readyIcons";
import { Btn, Glyph, Panel } from "../ui/kit";
import type { WindowState } from "../os/types";

const TEST_ADDRESS = "https://example.com/haberler";

export function Extensions({ win }: { win: WindowState }) {
  const t = useT();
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
    if (!result.ok) notify(t("store.failed.t"), result.message, "🧩", "err");
    else {
      addLog("ok", `örnek eklenti kuruldu: ${sample.name}`);
      notify(t("ext.ready.done", { name: sample.name }), "", "🧩", "ok");
    }
  };

  const remove = async (extension: InstalledExtension) => {
    if (!window.confirm(t("ext.removeConfirm", { name: extension.name }))) return;
    await removeExtension(extension.id);
    notify(t("ext.removed.t", { name: extension.name }), t("ext.removed.b"), "🧩", "warn");
  };

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto max-w-3xl space-y-3">
        <Panel title={t("ext.panel")}>
          <p className="text-[12px] leading-relaxed text-white/55">{t("ext.intro")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="primary" onClick={importFile} disabled={busy}>{busy ? t("ext.picking") : t("ext.pick")}</Btn>
            <Btn onClick={() => { const sample = createSampleExtension(); downloadExtension(sample); notify(t("ext.sampleDl.t"), t("ext.sampleDl.b"), "🧩", "ok"); }}>
              {t("ext.sampleDl")}
            </Btn>
            <Btn onClick={() => { const demo = createExtensionsDemo(); demo.forEach((e) => downloadExtension(e)); notify(t("ext.three.t"), t("ext.three.b"), "🧩", "ok"); }}>
              {t("ext.threeDl")}
            </Btn>
          </div>
          <div className={`mt-3 rounded-xl border p-2.5 text-[11.5px] ${native ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}`}>
            {native ? t("ext.native.ok") : t("ext.native.web")}
          </div>
        </Panel>

        {/* Hazır eklentiler: tek tıkla kur — AI veya dosya indirmesi gerekmez. */}
        <Panel title={t("ext.ready.panel")}>
          <p className="text-[12px] leading-relaxed text-white/55">{t("ext.ready.intro")}</p>
          <div className="mt-3 space-y-2">
            {[
              ...EXAMPLE_RULES.map((rule, index) => ({
                id: rule.id,
                name: rule.label,
                desc: rule.desc,
                icon: readyIcon(rule.id) ?? (index === 1 ? "🌙" : index === 2 ? "▶" : "📖"),
                make: () => createSampleExtension(index),
              })),
              {
                id: "zamanlayici",
                name: "Zamanlayıcı",
                desc: "Video sayfalarında saat gösterir. Yerel kabukta açık izinle çalışır.",
                icon: readyIcon("zamanlayici") ?? "⏱",
                make: () => createScriptSampleExtension(),
              },
            ].map((item) => {
              const already = installed.some((e) => e.id === item.id);
              return (
                <div key={item.id} data-ready-ext={item.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                  <Glyph icon={item.icon} className="h-8 w-8 shrink-0 rounded-lg bg-white/10 text-[15px]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12.5px] font-semibold text-white/90">{item.name}</div>
                    <div className="truncate text-[10.5px] text-white/40">{item.desc}</div>
                  </div>
                  {already ? (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200">{t("store.installed")}</span>
                  ) : (
                    <Btn size="sm" variant="primary" onClick={() => { void installSample(item.make()); }}>{t("set.ready.install")}</Btn>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel title={t("ext.title", { count: installed.length, rules: totalRules, scripts: scriptCount, blocked: blocked.length ? t("ext.blocked", { count: blocked.length }) : "" })}>
          {!installed.length && (
            <div className="space-y-2 text-[12px] text-white/45">
              <p>{t("ext.empty")}</p>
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
                        {extension.kind === "script" ? t("store.kind.script") : t("store.kind.rule")} · {extension.provider ?? t("store.unknown")} · {t("ext.rules", { count: rules.length })}
                        {extension.signatureState === "trusted" ? ` · ${t("ext.sig.trusted", { signer: extension.signer ?? "?" })}` : extension.signatureState === "valid" ? ` · ${t("ext.sig.valid", { signer: extension.signer ?? "?" })}` : ` · ${t("ext.sig.unsigned")}`}
                        {extension.kind === "script" && !extension.desktopLoaded ? ` · ${t("ext.notLoaded")}` : ""}
                        {blockedReason ? ` · ⛔ ${blockedReason === "key-revoked" ? t("ext.policy.revoked") : t("ext.policy.unverified")} — ${t("ext.notRunning")}` : ""}
                      </div>
                      {blockedReason && (
                        <div role="alert" className="mt-1 text-[10.5px] leading-snug text-red-200/80">
                          {blockedReason === "key-revoked" ? t("ext.blockedRevoked") : t("ext.blockedFingerprint")}
                        </div>
                      )}
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-white/60">
                      <input type="checkbox" checked={extension.enabled} onChange={(e) => setExtensionEnabled(extension.id, e.target.checked)} />
                      {t("ext.enabled")}
                    </label>
                    <Btn size="sm" variant="ghost" onClick={() => { downloadExtension(extension); notify(t("ext.exported.t"), `${extension.id}.bext`, "🧩", "ok"); }}>{t("ext.export")}</Btn>
                    {identity && (
                      <Btn size="sm" title={t("ext.sign.title")} onClick={() => {
                        void signAndDownloadExtension(extension, identity)
                          .then(() => notify(t("ext.signed.t"), `${extension.name} · ${identity.name}`, "🔏", "ok"))
                          .catch((e: unknown) => notify(t("ext.signFailed.t"), e instanceof Error ? e.message : t("ext.signFailed.b"), "err"));
                      }}>{t("ext.sign")}</Btn>
                    )}
                    <Btn size="sm" variant="danger" onClick={() => void remove(extension)}>{t("ext.remove")}</Btn>
                  </div>
                  {extension.desc && <p className="mt-1 text-[11px] text-white/45">{extension.desc}</p>}
                  {rules.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {rules.map((rule) => (
                        <li key={rule.id} className="flex items-center gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] text-white/60">
                          <input type="checkbox" aria-label={t("ext.ruleAria", { label: rule.label })} checked={rule.enabled !== false}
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

        <Panel title={t("ext.test.panel")}>
          <p className="mb-2 text-[11.5px] text-white/45">{t("ext.test.hint")}</p>
          <input aria-label={t("ext.test.address")} value={testAddress} onChange={(e) => setTestAddress(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-[11.5px] text-white/75" />
          <div className="mt-2 space-y-1 text-[11.5px]">
            {!matched.length && <div className="text-white/35">{t("ext.test.none")}</div>}
            {matched.map(({ extension, rule }) => (
              <div key={`${extension.id}:${rule.id}`} className="rounded-lg border border-cyan-300/20 bg-cyan-500/10 px-2 py-1 text-cyan-100">
                <b>{extension.name}</b> · {rule.label}
                {!!rule.hide?.length && <span className="text-cyan-200/70">{` · ${t("ext.test.hidden", { sels: rule.hide.join(", ") })}`}</span>}
              </div>
            ))}
          </div>
          <div className="mt-3 text-[11px] text-white/35">
            {t("ext.test.format")}
          </div>
          <div className="mt-2">
            <Btn size="sm" onClick={() => openApp("browser")}>{t("ext.test.open")}</Btn>
          </div>
        </Panel>

        <div className="px-1 text-[10.5px] leading-relaxed text-white/30">
          {t("ext.footer")}
          {win.props?.seed ? ` ${t("store.lastAction", { seed: String(win.props.seed) })}` : ""}
        </div>
      </div>
    </div>
  );
}
