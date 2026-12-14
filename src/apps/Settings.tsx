import { useEffect, useRef, useState } from "react";
import { chatOnce, getPuter, listOllamaModels, ollamaAlive, providerLabel } from "../os/ai";
import { APPS } from "../os/appmeta";
import { Appearance } from "../ui/Appearance";
import { CURATED, isLearned, LOCALES } from "../os/i18n";
import { diskUsage, formatBytes, MAX_DISK_BACKUP_BYTES, parseDiskBackup } from "../os/fs";
import { useOS } from "../os/store";
import { persistenceStatus, requestPersistence, storageEstimate, type PersistenceStatus } from "../os/storageInfo";
import type { WindowState } from "../os/types";
import { Btn, Field, Panel, Segmented } from "../ui/kit";
import { useCustom } from "../os/custom";
import { pickPackageFile, uninstallPackage, downloadPackage, signAndDownload } from "../os/packages";
import { createPackage } from "../os/appPackage";
import {
  createRevocationFile,
  downloadPublisherKey,
  downloadRevocationFile,
  importRevocationFile,
  importTrustedKey,
  signRevocationFile,
  useTrust,
} from "../os/trust";

type Tab = "gorunum" | "ai" | "uygulamalar" | "kullanici" | "depo" | "hakkinda";

export function Settings({ win }: { win: WindowState }) {
  const { settings, patchAI, patchSettings, hardReset, notify, setFs } = useOS();
  const [tab, setTab] = useState<Tab>((win.props?.tab as Tab) ?? "ai");
  const [test, setTest] = useState<string>("");
  const [testing, setTesting] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [modelsStatus, setModelsStatus] = useState("");
  const [modelsBusy, setModelsBusy] = useState(false);
  const modelRequest = useRef(0);
  const [ollamaOk, setOllamaOk] = useState<boolean | null>(null);
  const [persistence, setPersistence] = useState<PersistenceStatus | "loading">("loading");
  const [requestingStorage, setRequestingStorage] = useState(false);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const fs = useOS((s) => s.fs);
  const customApps = useCustom((s) => s.apps);
  const setShortcut = useCustom((s) => s.setShortcut);
  const identity = useTrust((s) => s.identity);
  const trusted = useTrust((s) => s.trusted);
  const revoked = useTrust((s) => s.revoked);
  const [publisherName, setPublisherName] = useState("");
  const [signingBusy, setSigningBusy] = useState(false);
  const importKey = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".bkey,application/json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then(async (text) => {
        const result = await importTrustedKey(text);
        notify(result.ok ? "Yayıncı eklendi" : "Anahtar eklenemedi", result.message, result.ok ? "ok" : "err");
      });
    });
    input.click();
  };
  const diskStatus = useOS((s) => s.diskStatus);
  const usage = diskUsage(fs);
  let storedSize = 0;
  try { storedSize = (localStorage.getItem("babelos.fs.v1") ?? "").length; } catch { /* depolama erişimi engellenmiş */ }

  useEffect(() => {
    if (tab === "ai") void ollamaAlive(settings.ai).then(setOllamaOk);
  }, [settings.ai, tab]);

  useEffect(() => {
    if (tab !== "depo") return;
    let cancelled = false;
    setPersistence("loading");
    void persistenceStatus(navigator.storage).then(value => { if (!cancelled) setPersistence(value); });
    void storageEstimate(navigator.storage).then(value => { if (!cancelled) setEstimate(value); });
    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    modelRequest.current++;
    setModels([]);
    setModelsStatus("");
    setModelsBusy(false);
  }, [settings.ai.ollamaUrl]);

  const discoverModels = async () => {
    const id = ++modelRequest.current;
    setModelsBusy(true);
    setModelsStatus("");
    try {
      const result = await listOllamaModels(settings.ai);
      if (id !== modelRequest.current) return;
      setModels(result);
      setModelsStatus(result.length ? `${result.length} model listelendi.` : "Sunucuda listelenen model yok.");
    } catch {
      if (id !== modelRequest.current) return;
      setModels([]);
      setModelsStatus("Model listesi alınamadı. Adresi, sunucuyu ve tarayıcı bağlantı izinlerini kontrol edin.");
    } finally {
      if (id === modelRequest.current) setModelsBusy(false);
    }
  };

  const requestStorage = async () => {
    setRequestingStorage(true);
    setPersistence(await requestPersistence(navigator.storage));
    setRequestingStorage(false);
  };

  const runTest = async () => {
    setTesting(true);
    setTest("");
    const res = await chatOnce(settings.ai, [{ role: "user", content: "Tek cümle: BabelOS çalışıyor mu? Türkçe yanıtla." }]);
    setTest(`${res.error ? "⚠ " + res.error + "\n" : "✓ "}${providerLabel(res.provider)} · ${res.model} · ${res.ms} ms\n\n${res.text}`);
    notify("Zeka bağlantısı", res.error || `${providerLabel(res.provider)} yanıt verdi`, "🜁", res.error ? "warn" : "ok");
    setTesting(false);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 overflow-x-auto whitespace-nowrap border-b border-white/[0.07] px-4 py-2.5">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "ai", label: "yapay zeka" },
            { value: "uygulamalar", label: "uygulamalar" },
            { value: "gorunum", label: "görünüm" },
            { value: "kullanici", label: "kullanıcı" },
            { value: "depo", label: "depolama" },
            { value: "hakkinda", label: "hakkında" },
          ] as { value: Tab; label: string }[]}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {tab === "ai" && (
          <>
            <Panel title="Sağlayıcı seçimi">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  { id: "auto", title: "Otomatik (yerel)", desc: "Önce Ollama denenir. Bağlantı yoksa tarayıcıdaki Nucleus kullanılır." },
                  { id: "ollama", title: "Ollama (sunucu)", desc: "Yerel sunucu ve uygun yerel modelle çevrimdışı çalışabilir; uzak sunucu veya bulut modeli de seçilebilir." },
                  { id: "local", title: "Nucleus (çevrimdışı)", desc: "Gömülü deterministik motor. Ağ hiç yoksa bile sistem çalışmaya devam eder." },
                  { id: "puter", title: "Puter Cloud", desc: "İsteğe bağlı. Kullanım Puter hesabına ücret olarak yansıyabilir." },
                  { id: "openai", title: "Uyumlu uç nokta", desc: "İsteğe bağlı. Kota ve ücretler seçilen sağlayıcıya göre değişir." },
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => patchAI({ provider: p.id as typeof settings.ai.provider })}
                    className={`rounded-xl border p-3 text-left transition ${settings.ai.provider === p.id ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"}`}
                  >
                    <div className="text-[13px] font-semibold text-white/90">{p.title}</div>
                    <div className="mt-1 text-[11.5px] leading-snug text-white/45">{p.desc}</div>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Btn variant="primary" onClick={() => void runTest()} disabled={testing}>
                  {testing ? "◌ test ediliyor" : "⚡ Bağlantıyı test et"}
                </Btn>
                <span className={`rounded-full px-2.5 py-1 text-[11px] ${ollamaOk ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.06] text-white/40"}`}>
                  Ollama: {ollamaOk ? "erişilebilir" : "kapalı"}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] ${getPuter()?.ai ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
                  Puter.js: {getPuter()?.ai ? "yüklü" : "isteğe bağlı"}
                </span>
              </div>
              {test && <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-emerald-400/20 bg-emerald-500/[0.06] p-3 font-mono text-[11.5px] text-emerald-100/80">{test}</pre>}
            </Panel>

            <Panel title="Model ve uç noktalar">
              <div className="grid gap-3 sm:grid-cols-2">
                {settings.ai.provider === "puter" && <Field label="Puter model kimliği" value={settings.ai.puterModel} onChange={(v) => patchAI({ puterModel: v })} mono />}
                {settings.ai.provider === "ollama" && (
                  <>
                    <Field label="Ollama adresi" value={settings.ai.ollamaUrl} onChange={(v) => patchAI({ ollamaUrl: v })} mono />
                    <Field label="Ollama model" value={settings.ai.ollamaModel} onChange={(v) => patchAI({ ollamaModel: v })} mono />
                    <div className="sm:col-span-2 space-y-2">
                      <Btn size="sm" onClick={() => void discoverModels()} disabled={modelsBusy}>{modelsBusy ? "Liste alınıyor…" : "Sunucudaki modelleri listele"}</Btn>
                      <div role="status" className="text-xs text-white/60">{modelsStatus}</div>
                      {models.length > 0 && <label className="block text-xs text-white/70">Listeden model seç
                        <select aria-label="Listeden model seç" value={models.includes(settings.ai.ollamaModel) ? settings.ai.ollamaModel : ""} onChange={e => { if (e.target.value) patchAI({ ollamaModel: e.target.value }); }} className="mt-1 block w-full rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-white">
                          <option value="">Model seçin</option>
                          {models.map(model => <option key={model} value={model}>{model}</option>)}
                        </select>
                      </label>}
                      <p className="text-xs text-white/50">Listeleme yalnızca seçili sunucuya sorar; model indirmez veya çalıştırılacağını doğrulamaz. Sunucu uzakta olabilir ve listedeki bazı modeller bulut kullanabilir; model ve sunucuyu kontrol edin.</p>
                    </div>
                  </>
                )}
                {settings.ai.provider === "openai" && (
                  <>
                    <Field label="Uç nokta (/chat/completions)" value={settings.ai.baseUrl} onChange={(v) => patchAI({ baseUrl: v })} mono placeholder="https://api.groq.com/openai/v1" />
                    <Field label="Model" value={settings.ai.openaiModel} onChange={(v) => patchAI({ openaiModel: v })} mono placeholder="model-kimliği" />
                    <Field label="Anahtar (isteğe bağlı)" value={settings.ai.apiKey} onChange={(v) => patchAI({ apiKey: v })} type="password" mono />
                  </>
                )}
                <Field label="Sıcaklık" value={String(settings.ai.temperature)} onChange={(v) => patchAI({ temperature: Number(v) || 0.7 })} />
                <label className="flex items-center gap-2 self-end rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[12.5px] text-white/70">
                  <input type="checkbox" checked={settings.ai.tts} onChange={(e) => patchAI({ tts: e.target.checked })} />
                  Yanıtları seslendir (tarayıcı TTS · ücretsiz)
                </label>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-white/35">
                Yerel seçenekler bulut hesabı gerektirmez. Bulut istekleri seçilen sağlayıcıya gönderilir; kota, ücret ve CORS kuralları değişebilir. API anahtarı yalnızca bu sekmenin belleğinde tutulur ve yenilemede silinir.
              </p>
            </Panel>
          </>
        )}

        {tab === "gorunum" && (
          <div className="grid items-start gap-7 p-1 md:grid-cols-[1.3fr_1fr]">
            <Appearance />
            <label className="block">
              <span className="mb-3 block text-[15px] font-semibold">Arayüz dili</span>
              <select
                value={settings.locale}
                onChange={(e) => patchSettings({ locale: e.target.value })}
                className="w-full max-w-sm rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-sm text-slate-100"
              >
                {LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.code}) {CURATED.includes(l.code) ? "· yerleşik" : isLearned(l.code) ? "· AI ile öğrenildi" : ""}
                  </option>
                ))}
              </select>
              <span className="mt-2.5 block text-xs leading-relaxed text-white/60">
                Dil paketini yapay zeka ile çevirmek için üst çubuktaki dil menüsünü kullanabilirsin.
              </span>
            </label>
          </div>
        )}

        {tab === "kullanici" && (
          <Panel title="Kullanıcı">
            <Field label="Kullanıcı adı" value={settings.user} onChange={(v) => patchSettings({ user: v })} />
            <div className="mt-3 text-[12px] text-white/45">Kabuk istemi, dosya yolları ve karşılama ekranında kullanılır.</div>
          </Panel>
        )}

        {tab === "depo" && (
          <>
            <Panel title="Sanal disk (babel-vfs)">
              <div className="space-y-1.5 text-[12.5px] text-white/60">
                {diskStatus !== "ready" && <div role="note">Gösterilen disk geçicidir ve kayıtlı verileriniz değildir. Normal yedekleme ve sıfırlama kapalıdır.</div>}
                <div>{usage.files ?? 0} dosya · {usage.dirs ?? 0} klasör · {formatBytes(usage.bytes ?? 0)}</div>
                <div>Kaydedilmiş JSON: {storedSize.toLocaleString()} karakter</div>
                <div>Yedek yalnızca sanal dosyaları içerir; ayarlar ve kurulu fabrika uygulamaları ayrı saklanır. Geri yükleme üst sınırı 32 MiB; tarayıcı kotası daha düşük olabilir.</div>
              </div>
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs leading-relaxed text-white/70">
                <div role="status">Depolama kalıcılığı: {{ loading: "kontrol ediliyor", persistent: "kalıcı depolama verildi", "best-effort": "tarayıcı depolamayı gerektiğinde silebilir", unsupported: "bu tarayıcıda desteklenmiyor", error: "durum okunamadı" }[persistence]}</div>
                <div>{estimate ? `Tarayıcı tahmini: ${formatBytes(estimate.usage)} / ${formatBytes(estimate.quota)} (bu kaynağın toplamı)` : "Tarayıcı kota tahmini kullanılamıyor."}</div>
                <p className="mt-1">Tahmin localStorage kotası değildir; tarayıcıya göre bazı verileri içermeyebilir. Kalıcı izin verilse bile kullanıcı verileri silebilir: düzenli olarak dışarıya yedekleyin.</p>
                <Btn size="sm" onClick={() => void requestStorage()} disabled={persistence === "loading" || persistence === "persistent" || requestingStorage}>
                  {requestingStorage ? "İzin isteniyor…" : "Kalıcı depolama iste"}
                </Btn>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn
                  disabled={diskStatus !== "ready"}
                  onClick={() => {
                    const dump = JSON.stringify(fs, null, 2);
                    const blob = new Blob([dump], { type: "application/json" });
                    if (blob.size > MAX_DISK_BACKUP_BYTES) notify("Yedek boyut sınırını aşıyor", "Bu dosya indirilebilir ama uygulamanın 32 MiB geri yükleme sınırını aşar. Dosyaları azaltıp yeniden yedekleyin.", "⚠", "warn");
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(blob);
                    a.download = "babel-disk.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
                  }}
                >
                  ⤓ Diski yedekle
                </Btn>
                <label className="inline-flex cursor-pointer items-center rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2 text-xs text-white/80 hover:bg-white/10">
                  ⤒ Yedeği geri yükle
                  <input type="file" accept=".json,application/json" className="sr-only" aria-label="Yedeği geri yükle" onChange={async e => {
                    const input = e.currentTarget;
                    const file = input.files?.[0];
                    input.value = "";
                    if (!file) return;
                    try {
                      if (file.size > MAX_DISK_BACKUP_BYTES) throw new Error("Yedek 32 MiB sınırını aşıyor.");
                      const root = parseDiskBackup(await file.text());
                      if (!confirm("Mevcut sanal disk yedekle değiştirilecek. Önce mevcut diski yedeklediniz mi?")) return;
                      if (setFs(root)) notify("Yedek geri yüklendi", "Sanal disk değiştirildi.", "💾", "ok");
                    } catch (error) {
                      notify("Yedek yüklenemedi", error instanceof Error ? error.message : "Geçersiz yedek", "⚠", "err");
                    }
                  }} />
                </label>
                <Btn
                  variant="danger"
                  disabled={diskStatus !== "ready"}
                  onClick={() => {
                    if (confirm("Tüm dosyalar ve ayarlar sıfırlanacak. Emin misin?")) hardReset();
                  }}
                >
                  Sistemi sıfırla
                </Btn>
              </div>
            </Panel>
          </>
        )}

        {tab === "uygulamalar" && (
          <>
            <Panel title="Uygulama kur (.bapp)">
              <p className="mb-3 text-[12px] leading-snug text-white/50">
                Windows'taki kurulum dosyası gibi: bir <b className="text-white/75">.bapp</b> paketi indir, aç ve kısayolu masaüstüne düşsün.
                Paketler yalnızca kendi HTML'ini çalıştırır; harici betik, iframe ve ağ erişimi kabul edilmez.
              </p>
              <div className="flex flex-wrap gap-2">
                <Btn variant="primary" onClick={() => pickPackageFile()}>⬇ Paket dosyası seç ve kur</Btn>
                <Btn onClick={() => pickPackageFile()}>📂 .bapp aç</Btn>
                <Btn onClick={() => {
                  const demo = createPackage({
                    id: "ornek-not-defteri",
                    name: "Örnek Not Defteri",
                    icon: "📝",
                    desc: "Kurulumu denemek için üretilmiş örnek BabelOS uygulaması.",
                    html: `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Örnek Not Defteri</title><style>body{font-family:system-ui,sans-serif;background:#0c1020;color:#e8ebf7;padding:20px}textarea{width:100%;height:60vh;background:#0008;color:inherit;border:1px solid #ffffff22;border-radius:12px;padding:12px;font:inherit}</style></head><body><h1>📝 Not Defteri</h1><p>Yazdıkların bu uygulamanın kendi alanında saklanır.</p><textarea id="n" placeholder="Bir şeyler yaz..."></textarea><script>const n=document.getElementById("n");n.value=localStorage.getItem("demo.note")||"";n.oninput=()=>localStorage.setItem("demo.note",n.value);</script></body></html>`,
                    shortcut: true,
                    provider: "BabelOS örnek paketi",
                  });
                  if (demo.ok && demo.app) downloadPackage(demo.app);
                  else notify("Örnek paket üretilemedi", demo.error?.message ?? "", "err");
                }}>🧪 Örnek paket indir</Btn>
              </div>
            </Panel>

            <Panel title="Yayıncı imzası ve güven">
              <p className="mb-3 text-[12px] leading-snug text-white/50">
                Paketleri kendi anahtarınla imzala; başka bir cihazda imza otomatik doğrulanır ve içerik değiştirilmişse kurulum reddedilir.
                Anahtarın yalnızca bu tarayıcıda tutulur; dışa aktarılan <b className="text-white/75">.bkey</b> dosyası sadece açık anahtardır.
              </p>
              {!identity ? (
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-[11px] text-white/55">Yayıncı adı
                    <input aria-label="Yayıncı adı" value={publisherName} onChange={(e) => setPublisherName(e.target.value)} placeholder="ör. Babel Studios"
                      className="mt-1 block w-48 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-[12px] text-white/80" />
                  </label>
                  <Btn variant="primary" disabled={signingBusy || !publisherName.trim()} onClick={() => {
                    setSigningBusy(true);
                    void useTrust.getState().createIdentity(publisherName).then((id) => {
                      notify("Yayıncı kimliği oluşturuldu", `${id.name} · ${id.keyId.slice(0, 16)}…`, "🔏", "ok");
                      setPublisherName("");
                    }).catch((e: unknown) => notify("Anahtar oluşturulamadı", e instanceof Error ? e.message : "WebCrypto hatası", "err"))
                      .finally(() => setSigningBusy(false));
                  }}>{signingBusy ? "Oluşturuluyor…" : "🔏 Anahtar oluştur"}</Btn>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-2.5">
                  <span aria-hidden="true">🔏</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-emerald-100">{identity.name}</div>
                    <div className="truncate font-mono text-[10.5px] text-emerald-200/60">{identity.keyId}</div>
                  </div>
                  <Btn size="sm" onClick={() => { downloadPublisherKey(identity); notify("Yayıncı anahtarı indirildi", "Bu .bkey dosyasını güvendiğin cihazlara aktar.", "🔏", "ok"); }}>Açık anahtarı indir (.bkey)</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().forgetIdentity()}>Unut</Btn>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Btn size="sm" onClick={importKey}>➕ Güvenilen yayıncı ekle (.bkey)</Btn>
                <span className="text-[11px] text-white/35">{trusted.length} güvenilen anahtar</span>
              </div>
              {trusted.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {trusted.map((key) => (
                    <li key={key.keyId} className="flex items-center gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] text-white/60">
                      <span className="flex-1 truncate">{key.name} <span className="font-mono text-white/30">{key.keyId.slice(0, 16)}…</span></span>
                      <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().revoke(key.keyId)}>Güveni kaldır</Btn>
                      <Btn size="sm" variant="danger" onClick={() => {
                        if (!confirm(`${key.name} anahtarı İPTAL edilsin mi?\n\nBu anahtarın imzaladığı tüm paketler artık kurulamaz.`)) return;
                        const result = useTrust.getState().revokeKey(key);
                        notify(result.ok ? "Anahtar iptal edildi" : "İptal edilemedi", result.message, result.ok ? "warn" : "err");
                      }}>İptal et</Btn>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title={`İptal edilen anahtarlar · ${revoked.length}`}>
              <p className="mb-2 text-[12px] leading-snug text-white/50">
                İptal edilen bir anahtarın imzası teknik olarak geçerli olsa bile <b className="text-white/75">kurulum reddedilir</b>.
                O anahtarla imzalanmış <b className="text-white/75">kurulu eklentiler çalışmayı durdurur</b>, kurulu uygulamalar açılmaz.
                Kendi anahtarını iptal edip imzalı bir <b className="text-white/75">.brev</b> listesi indirebilir, başka cihazlara aktarabilirsin.
              </p>
              {!revoked.length && <div className="text-[11.5px] text-white/35">İptal edilmiş anahtar yok.</div>}
              <ul className="space-y-1">
                {revoked.map((entry) => (
                  <li key={entry.keyId} className="flex flex-wrap items-center gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-2 py-1 text-[11px] text-red-100">
                    <span className="flex-1 truncate">{entry.name} <span className="font-mono text-red-200/50">{entry.keyId.slice(0, 16)}…</span></span>
                    <span className="text-red-200/50">{entry.source === "imported" ? "içe aktarıldı" : "yerel"}</span>
                    <Btn size="sm" variant="ghost" onClick={() => useTrust.getState().unrevoke(entry.keyId)}>İptali geri al</Btn>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                {identity && revoked.length > 0 && (
                  <Btn size="sm" onClick={() => {
                    const keys = revoked.map((entry) => ({ keyId: entry.keyId, name: entry.name }));
                    void signRevocationFile(createRevocationFile(identity, keys), identity)
                      .then((file) => { downloadRevocationFile(file); notify("İptal listesi indirildi", `${file.keys.length} anahtar · imzalı .brev`, "🚫", "ok"); })
                      .catch(() => notify("İptal listesi oluşturulamadı", "Anahtar imzalanamadı.", "err"));
                  }}>🚫 İmzalı iptal listesi indir (.brev)</Btn>
                )}
                <Btn size="sm" onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".brev,application/json";
                  input.addEventListener("change", () => {
                    const file = input.files?.[0];
                    if (!file) return;
                    void file.text().then(async (text) => {
                      if (!confirm("İçe aktarılan iptal listesi bu cihazda anahtarları iptal edecek. Devam edilsin mi?")) return;
                      const result = await importRevocationFile(text);
                      notify(result.ok ? "İptal listesi işlendi" : "İptal listesi reddedildi", result.message, result.ok ? (result.added ? "warn" : "ok") : "err");
                    });
                  });
                  input.click();
                }}>➕ İptal listesi içe aktar (.brev)</Btn>
                {identity && !revoked.some((entry) => entry.keyId === identity.keyId) && (
                  <Btn size="sm" variant="danger" onClick={() => {
                    if (!confirm(`${identity.name} anahtarını iptal edilsin mi?\n\nBu anahtarla imzalanmış paketler artık kurulamaz.`)) return;
                    const result = useTrust.getState().revokeKey({ keyId: identity.keyId, name: identity.name });
                    if (result.ok) useTrust.getState().forgetIdentity();
                    notify(result.ok ? "Kendi anahtarın iptal edildi" : "İptal edilemedi", result.message, result.ok ? "warn" : "err");
                  }}>🔐 Kendi anahtarımı iptal et</Btn>
                )}
              </div>
            </Panel>

            <Panel title={`Kurulu uygulamalar · ${customApps.length}`}>
              {!customApps.length && <div className="text-[12px] text-white/40">Henüz kurulu uygulama yok. Fabrika'dan üret ya da bir .bapp paketi kur.</div>}
              <div className="space-y-2">
                {customApps.map((app) => (
                  <div key={app.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-[15px]">{app.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-semibold text-white/90">{app.name}</div>
                      <div className="truncate text-[10.5px] text-white/40">
                        {app.source === "package" ? "paket" : "fabrika"} · {app.provider} · /apps/{app.id}.html
                        {app.signature === "trusted" ? ` · 🔏 güvenilir imza (${app.signer ?? "?"})` : app.signature === "valid" ? ` · 🔏 imzalı (${app.signer ?? "?"})` : ""}
                      </div>
                    </div>
                    <label className="flex items-center gap-1.5 text-[11px] text-white/55">
                      <input type="checkbox" checked={app.shortcut !== false} onChange={(e) => setShortcut(app.id, e.target.checked)} />
                      masaüstü kısayolu
                    </label>
                    <Btn size="sm" variant="ghost" onClick={() => useOS.getState().openApp(`custom:${app.id}`)}>Aç</Btn>
                    {identity && (
                      <Btn size="sm" title="Bu uygulamayı yayıncı anahtarınla imzalayıp .bapp indir" onClick={() => {
                        const pkg = createPackage({ id: app.id, name: app.name, icon: app.icon, html: app.html, desc: app.desc, provider: app.provider });
                        if (!pkg.ok || !pkg.app) { notify("Paketlenemedi", pkg.error?.message ?? "", "err"); return; }
                        void signAndDownload(pkg.app, identity).then((signed) => {
                          notify(signed.ok ? "İmzalı paket indirildi" : "İmzalanamadı", signed.ok ? `${app.name} · ${identity.name}` : signed.error?.message ?? "", "🔏", signed.ok ? "ok" : "err");
                        });
                      }}>🔏 .bapp imzala</Btn>
                    )}
                    <Btn size="sm" variant="danger" onClick={() => { if (confirm(`${app.name} kaldırılsın mı?`)) uninstallPackage(app.id); }}>Kaldır</Btn>
                  </div>
                ))}
              </div>
            </Panel>
          </>
        )}

        {tab === "hakkinda" && (
          <Panel title="BabelOS 0.9.2 — Nebula">
            <div className="space-y-2 text-[12.5px] text-white/55">
              <div>Tamamen tarayıcıda çalışan, yapay zeka çekirdekli işletim sistemi deneyimi.</div>
              <div>{APPS.length} sistem uygulaması · sandbox yürütücü · kalıcı sanal disk · çok sağlayıcılı zeka katmanı.</div>
              <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 font-mono text-[11.5px] text-white/50">
                babel-kernel 0.9.2-lts
                <br />
                babeld 0.9.2 (ollama · puter · openai · nucleus)
                <br />
                babel-shell 0.9.2 (wayland uyumlu profil)
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
