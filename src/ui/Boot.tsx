import { useEffect, useState } from "react";
import emblem from "../assets/apps/babel.webp";
import { CURATED, isLearned, isRtl, learnLocale, LOCALES, needsTopUp, useT } from "../os/i18n";
import { cleanSetupUserName } from "../os/onboarding";
import type { ProviderId } from "../os/types";
import { useOS } from "../os/store";
import { Spinner } from "./kit";
import { Wallpaper } from "./Wallpaper";

const BIOS_LINES: string[] = [
  "BabelBIOS v2.4.1 — Phoenix Virtual Firmware",
  "CPU: Babel Virtual Core (8C/16T) @ 3.40 GHz",
  "Memory Test: 16384 MB OK",
  "Detecting storage devices...",
  "  ├─ vfs0: babel-vfs (persistent, localStorage)",
  "  └─ usb0: BabelOS Live ISO 0.12.0",
  "Detecting network... OK  (192.168.1.42)",
  "nftables: INPUT deny — allow 22/tcp sshd, 445/tcp smbd",
  "babeld: store-proxy + AI gateway listening",
  "Secure Boot: Babel Kernel Signature — Verified ✓",
  "babel-core: language engine online — 70+ locales",
  "Booting: /boot/vmlinuz-babel root=vfs:/ quiet splash",
];

/** Faz 1 — firmware ekranı. */
export function BIOS() {
  const setPhase = useOS((s) => s.setPhase);
  const t = useT();
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => v + 1), 170);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    // Satırlar her 170 ms'de bir gelir; son satırdan sonra tam ekran
    // ~1 sn duraklar (okunabilirlik + e2e penceresi) — sonra dil seçimine geç.
    if (n > BIOS_LINES.length + 6) setPhase("lang");
  }, [n, setPhase]);
  return (
    <div className="h-full w-full cursor-pointer bg-black p-6 font-mono text-[12.5px] leading-relaxed text-slate-300" onClick={() => setPhase("lang")}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center gap-3">
          <img src={emblem} alt="BabelOS" className="h-10 w-10 rounded-lg object-cover" />
          <span className="text-white/80">BABEL FIRMWARE</span>
        </div>
        {BIOS_LINES.slice(0, n).map((l, i) => (
          <div key={i} className="anim-in">
            {l}
          </div>
        ))}
        <span className="caret inline-block h-3.5 w-2 bg-teal-400 align-middle" />
        <div className="mt-10 text-[11px] text-white/25">{t("bios.hint")}</div>
      </div>
    </div>
  );
}

/** Faz 2 — dil seçimi. Yerleşik paket yoksa çekirdek dili AI ile öğrenir. */
export function LanguageSelect() {
  const { setPhase, patchSettings, settings, notify } = useOS();
  const t = useT();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const list = LOCALES.filter((l) => (l.name + l.code).toLowerCase().includes(q.toLowerCase()));

  const choose = async (code: string, name: string) => {
    if (busy) return;
    const needLearn = needsTopUp(code);
    if (needLearn) {
      setBusy(code);
      const ok = await learnLocale(code);
      setBusy(null);
      if (ok) {
        setNote(t("l.note.learned", { name }));
      } else {
        setNote(t("l.note.failed", { name }));
        notify("Babel Core", t("l.note.notify"), "🜁", "warn");
      }
    }
    patchSettings({ locale: code });
    // Taze kurulumda dil seçiminden sonra ilk açılış sihirbazı gelir.
    const nextPhase = settings.onboardingCompleted ? "boot" : "setup";
    setTimeout(() => setPhase(nextPhase), needLearn ? 900 : 260);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div className="absolute inset-0 opacity-60">
        <div className="aurora" />
      </div>
      <div className="relative z-10 mx-auto flex h-full max-w-5xl flex-col px-6 py-10">
        <div className="flex items-center gap-4">
          <img src={emblem} alt="BabelOS" className="h-14 w-14 rounded-2xl object-cover shadow-2xl shadow-teal-900/40" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white/95">
              {t("l.title")} · <span className="font-light text-white/55">Choose your language</span>
            </h1>
            <p className="mt-1 max-w-xl text-[13px] text-white/50">{t("l.sub")}</p>
          </div>
          <div className="ml-auto hidden text-right font-mono text-[10.5px] uppercase tracking-widest text-white/30 md:block">
            babel-core
            <br />
            {t("l.count", { count: LOCALES.length })}
          </div>
        </div>

        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`${t("l.search")} / search languages…`}
          className="mt-6 w-full max-w-md rounded-xl border border-white/12 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/30 backdrop-blur focus:border-teal-400/60"
        />
        {note && <div className="anim-in mt-3 rounded-xl border border-teal-400/25 bg-teal-500/10 px-3 py-2 text-[12px] text-teal-200">{note}</div>}

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((l) => {
              const curated = CURATED.includes(l.code);
              const learnedAlready = isLearned(l.code);
              const active = settings.locale === l.code;
              return (
                <button
                  key={l.code}
                  onClick={() => void choose(l.code, l.name)}
                  disabled={Boolean(busy)}
                  className={`group relative flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-teal-400/60 bg-teal-500/15"
                      : "border-white/[0.08] bg-white/[0.04] hover:-translate-y-0.5 hover:border-teal-400/40 hover:bg-white/[0.09]"
                  } disabled:opacity-50`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg font-mono text-[11px] font-bold uppercase ${curated ? "bg-teal-400/20 text-teal-200" : learnedAlready ? "bg-amber-400/20 text-amber-200" : "bg-white/[0.08] text-white/50"}`}>
                    {l.code.slice(0, 2)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium text-white/90">{l.name}</span>
                    <span className={`block text-[10px] ${curated ? "text-teal-300/80" : learnedAlready ? "text-amber-300/80" : "text-white/30"}`}>
                      {busy === l.code ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Spinner className="h-2.5 w-2.5" /> {t("l.learning")}
                        </span>
                      ) : curated ? (
                        t("l.curated.offline")
                      ) : learnedAlready ? (
                        t("l.learned")
                      ) : (
                        t("l.willlearn")
                      )}
                    </span>
                  </span>
                  {isRtl(l.code) && <span className="absolute right-2 top-2 text-[9px] text-white/30">RTL</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between pt-4 font-mono text-[10.5px] text-white/30">
          <span>{t("l.offline.hint")}</span>
          <span>babel-kernel 0.12.0 · nebula</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Faz 2.5 — ilk açılış sihirbazı (OOBE): kullanıcı adı + yapay zekâ tercihi.
 * Dil bir önceki ekranda seçildi; API anahtarı burada istenmez ve hiçbir
 * model indirme yapılmaz. Bitir/Atla, tamamlanma bayrağını kalıcı yazar.
 */
export function SetupWizard() {
  const { patchSettings, setPhase, settings, addLog } = useOS();
  const t = useT();
  const [step, setStep] = useState(0);
  const [userName, setUserName] = useState(settings.user);
  const [userTouched, setUserTouched] = useState(false);
  const [provider, setProvider] = useState<ProviderId>(settings.ai.provider);
  const [localOnly, setLocalOnly] = useState(settings.ai.localOnly ?? false);
  const [puterModel, setPuterModel] = useState(settings.ai.puterModel);
  const [ollamaModel, setOllamaModel] = useState(settings.ai.ollamaModel);
  const [openaiModel, setOpenaiModel] = useState(settings.ai.openaiModel);

  const cleanUser = cleanSetupUserName(userName);
  const cloudDisabled = (id: string) => localOnly && (id === "puter" || id === "openai");
  const providers: { id: ProviderId; title: string; desc: string }[] = [
    { id: "auto", title: t("set.prov.auto.t"), desc: t("set.prov.auto.d") },
    { id: "ollama", title: t("set.prov.ollama.t"), desc: t("set.prov.ollama.d") },
    { id: "local", title: t("set.prov.local.t"), desc: t("set.prov.local.d") },
    { id: "puter", title: t("set.prov.puter.t"), desc: t("set.prov.puter.d") },
    { id: "openai", title: t("set.prov.openai.t"), desc: t("set.prov.openai.d") },
  ];
  const languageName = LOCALES.find((l) => l.code === settings.locale)?.name ?? settings.locale;
  const modelSummary =
    provider === "ollama"
      ? ollamaModel.trim() || "llama3.2"
      : provider === "puter"
        ? puterModel.trim() || t("setup.review.defaultModel")
        : provider === "openai"
          ? openaiModel.trim() || t("setup.review.defaultModel")
          : "—";
  const dir = isRtl(settings.locale) ? "rtl" : "ltr";
  const stepLabels = [t("setup.step.user"), t("setup.step.ai"), t("setup.step.review")];

  const chooseProvider = (id: ProviderId) => {
    if (!cloudDisabled(id)) setProvider(id);
  };
  const toggleLocalOnly = (value: boolean) => {
    setLocalOnly(value);
    if (value && (provider === "puter" || provider === "openai")) setProvider("auto");
  };
  const next = () => {
    if (step === 0 && !cleanUser) {
      setUserTouched(true);
      return;
    }
    setStep((value) => Math.min(2, value + 1));
  };
  const skip = () => {
    patchSettings({ onboardingCompleted: true });
    setPhase("boot");
  };
  const finish = () => {
    if (!cleanUser) {
      setUserTouched(true);
      setStep(0);
      return;
    }
    patchSettings({
      user: cleanUser,
      onboardingCompleted: true,
      ai: {
        ...settings.ai,
        provider,
        localOnly,
        puterModel: puterModel.trim() || settings.ai.puterModel,
        ollamaModel: ollamaModel.trim() || "llama3.2",
        openaiModel: openaiModel.trim(),
      },
    });
    addLog("ok", t("setup.doneLog"));
    setPhase("boot");
  };

  const inputClass =
    "mt-2 w-full rounded-xl border border-white/12 bg-black/50 px-4 py-2.5 text-sm text-white placeholder-white/30 backdrop-blur focus:border-teal-400/60";
  const reviewRow = (label: string, value: string, mono = false) => (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-white/[0.04] px-4 py-3">
      <dt className="text-white/45">{label}</dt>
      <dd className={`min-w-0 truncate text-right text-white/90 ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
    </div>
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" dir={dir} data-setup-wizard data-setup-step={step}>
      <div className="absolute inset-0 opacity-60" aria-hidden="true">
        <div className="aurora" />
      </div>
      <div className="relative z-10 mx-auto flex h-full w-full max-w-3xl flex-col overflow-y-auto px-6 py-8">
        <header className="flex items-center gap-4">
          <img src={emblem} alt="BabelOS" className="h-14 w-14 rounded-2xl object-cover shadow-2xl shadow-teal-900/40" />
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white/95">{t("setup.title")}</h1>
            <p className="mt-1 max-w-xl text-[13px] text-white/50">{t("setup.sub")}</p>
          </div>
          <span className="ml-auto hidden shrink-0 font-mono text-[10.5px] uppercase tracking-widest text-white/30 md:block">
            {t("setup.progress", { current: step + 1, total: 3 })}
          </span>
        </header>

        <ol className="mt-6 flex flex-wrap gap-2" aria-label={t("setup.progress", { current: step + 1, total: 3 })}>
          {stepLabels.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? "step" : undefined}
              className={`rounded-full border px-3 py-1 text-[11px] font-medium ${
                i === step ? "border-teal-400/60 bg-teal-500/15 text-teal-100" : "border-white/10 bg-white/[0.04] text-white/45"
              }`}
            >
              {i + 1}. {label}
            </li>
          ))}
        </ol>

        <section className="mt-4 rounded-2xl border border-white/12 bg-black/55 p-5 backdrop-blur">
          {step === 0 && (
            <div>
              <label htmlFor="setup-user" className="text-sm font-semibold text-white/90">
                {t("setup.user.title")}
              </label>
              <input
                id="setup-user"
                autoFocus
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                onBlur={() => setUserTouched(true)}
                placeholder={t("setup.user.placeholder")}
                autoComplete="off"
                className={inputClass}
              />
              <p className="mt-2 text-[12px] leading-relaxed text-white/45">{t("setup.user.hint")}</p>
              {userTouched && !cleanUser && (
                <p role="alert" className="mt-2 text-[12px] text-amber-200">
                  {t("setup.user.invalid")}
                </p>
              )}
            </div>
          )}

          {step === 1 && (
            <div>
              <div className="text-sm font-semibold text-white/90">{t("set.ai.panel")}</div>
              <p className="mt-1 text-[12px] leading-relaxed text-white/45">{t("setup.ai.hint")}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {providers.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    disabled={cloudDisabled(p.id)}
                    aria-pressed={provider === p.id}
                    onClick={() => chooseProvider(p.id)}
                    className={`rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-35 ${
                      provider === p.id ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.08]"
                    }`}
                  >
                    <div className="text-[13px] font-semibold text-white/90">{p.title}</div>
                    <div className="mt-1 text-[11.5px] leading-snug text-white/45">{p.desc}</div>
                  </button>
                ))}
              </div>
              <label className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/[0.05] p-3 text-[11.5px] text-white/75">
                <input type="checkbox" checked={localOnly} onChange={(e) => toggleLocalOnly(e.target.checked)} />
                <span>
                  <b>{t("set.ai.localOnly")}</b>
                  <span className="mt-1 block text-white/45">{t("set.ai.localOnlyHint")}</span>
                </span>
              </label>
              {provider === "ollama" && (
                <div className="mt-4">
                  <label htmlFor="setup-model" className="text-[12px] font-medium text-white/70">
                    {t("set.f.ollamaModel")}
                  </label>
                  <input
                    id="setup-model"
                    value={ollamaModel}
                    onChange={(e) => setOllamaModel(e.target.value)}
                    list="setup-ollama-models"
                    autoComplete="off"
                    className={`${inputClass} font-mono`}
                  />
                  <datalist id="setup-ollama-models">
                    <option value="llama3.2" />
                    <option value="qwen2.5:7b" />
                    <option value="phi3" />
                  </datalist>
                </div>
              )}
              {provider === "puter" && (
                <div className="mt-4">
                  <label htmlFor="setup-model" className="text-[12px] font-medium text-white/70">
                    {t("set.f.puterModel")}
                  </label>
                  <input id="setup-model" value={puterModel} onChange={(e) => setPuterModel(e.target.value)} autoComplete="off" className={`${inputClass} font-mono`} />
                </div>
              )}
              {provider === "openai" && (
                <div className="mt-4">
                  <label htmlFor="setup-model" className="text-[12px] font-medium text-white/70">
                    {t("set.f.model")}
                  </label>
                  <input
                    id="setup-model"
                    value={openaiModel}
                    onChange={(e) => setOpenaiModel(e.target.value)}
                    placeholder={t("set.f.modelId.ph")}
                    autoComplete="off"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}
              {provider === "auto" && <p className="mt-4 text-[12px] leading-relaxed text-white/50">{t("setup.model.autoHint")}</p>}
              {provider === "local" && <p className="mt-4 text-[12px] leading-relaxed text-white/50">{t("setup.model.localHint")}</p>}
            </div>
          )}

          {step === 2 && (
            <div>
              <dl className="grid gap-2 text-sm">
                {reviewRow(t("setup.review.language"), `${languageName} [${settings.locale}]`)}
                {reviewRow(t("setup.review.user"), cleanUser ?? settings.user)}
                {reviewRow(t("setup.review.provider"), providers.find((p) => p.id === provider)?.title ?? provider)}
                {reviewRow(t("setup.review.model"), modelSummary, true)}
              </dl>
              <p className="mt-4 text-[12px] leading-relaxed text-white/45">{t("setup.review.privacy")}</p>
            </div>
          )}
        </section>

        <footer className="mt-5 flex items-center gap-3 pb-2">
          <button type="button" onClick={skip} className="text-xs text-white/50 underline decoration-dotted underline-offset-4 hover:text-white/80">
            {t("setup.skip")}
          </button>
          <span className="flex-1" />
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((value) => Math.max(0, value - 1))}
              className="rounded-xl border border-white/15 bg-white/[0.06] px-5 py-2.5 text-sm font-medium text-white/80 transition hover:border-white/35 hover:bg-white/[0.12]"
            >
              {t("setup.back")}
            </button>
          )}
          {step < 2 ? (
            <button
              type="button"
              onClick={next}
              className="rounded-xl border border-teal-400/40 bg-teal-500/20 px-5 py-2.5 text-sm font-semibold text-teal-50 transition hover:border-teal-300/70 hover:bg-teal-500/30"
            >
              {t("setup.continue")}
            </button>
          ) : (
            <button
              type="button"
              onClick={finish}
              className="rounded-xl border border-teal-400/40 bg-teal-500/20 px-5 py-2.5 text-sm font-semibold text-teal-50 transition hover:border-teal-300/70 hover:bg-teal-500/30"
            >
              {t("setup.finish")}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

/** Faz 3 — çekirdek önyükleme (seçilen dilde). */
export function Boot() {
  const { setPhase, addLog, settings } = useOS();
  const t = useT();
  const [n, setN] = useState(0);
  const KEYS = ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "b10"];

  useEffect(() => {
    const timer = setInterval(() => setN((v) => v + 1), 210);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (n > KEYS.length + 1) {
      addLog("ok", "önyükleme tamamlandı");
      setPhase("login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  const pct = Math.min(100, Math.round((n / KEYS.length) * 100));
  const dir = isRtl(settings.locale) ? "rtl" : "ltr";

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" dir={dir}>
      <div inert aria-hidden="true" className="absolute inset-0 opacity-20">
        <Wallpaper />
      </div>
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6">
        <div className="relative mb-9">
          <img src={emblem} alt="BabelOS" className="power-logo h-24 w-24 object-cover" />
          <span className="spin-slow absolute -inset-4 rounded-full border border-sky-300/20 border-t-sky-300" />
        </div>
        <div className="mb-8 text-center">
          <div className="text-[38px] font-black tracking-tight">
            <span className="bg-gradient-to-r from-sky-200 via-white to-violet-200 bg-clip-text text-transparent">BabelOS</span>
          </div>
          <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.42em] text-white/40">{t("boot.slogan")}</div>
        </div>
        <div className="w-full max-w-2xl font-mono text-[11.5px] leading-relaxed text-teal-300/85">
          {KEYS.slice(0, n).map((k, i) => (
            <div key={k} className="anim-in">
              [{((i + 1) * 0.0731).toFixed(6)}] {t(k)}
            </div>
          ))}
          <span className="caret inline-block h-3 w-1.5 bg-teal-400 align-middle" />
        </div>
        <div className="mt-9 h-1 w-full max-w-2xl overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400 transition-all duration-200" style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-3 font-mono text-[11px] text-white/35">{t("boot.status", { pct, locale: settings.locale })}</div>
      </div>
    </div>
  );
}

/** Faz 4 — oturum. */
export function Login() {
  const { setPhase, settings, openApp } = useOS();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const dir = isRtl(settings.locale) ? "rtl" : "ltr";

  const enter = (withTour: boolean) => {
    setBusy(true);
    setTimeout(() => {
      setPhase("desktop");
      if (withTour) openApp("docs", { tour: true });
    }, 700);
  };

  return (
    <div className="relative h-full w-full overflow-hidden" dir={dir}>
      <div className="absolute inset-0" aria-hidden="true" inert><Wallpaper /></div>
      <div className="absolute inset-0 bg-black/65 backdrop-blur-[6px]" />
      <div className="relative z-10 flex h-full flex-col items-center justify-center">
        <div className="relative">
          <img src={emblem} alt="BabelOS" className="h-24 w-24 object-cover drop-shadow-lg" />
          <span className="spin-slow absolute -inset-3.5 rounded-full border border-white/15 border-t-sky-300/80" />
        </div>
        <h1 className="mt-7 text-2xl font-semibold text-white/95">
          {settings.user} · BabelOS <span className="ml-1 text-sm font-normal text-white/40">[{settings.locale}]</span>
        </h1>
        <p className="mt-2 max-w-md text-center text-sm text-white/55">{t("login.sub")}</p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            onClick={() => enter(false)}
            disabled={busy}
            className="relative w-72 overflow-hidden rounded-2xl border border-white/15 bg-white/[0.08] px-5 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:border-teal-300/60 hover:bg-white/[0.14] disabled:opacity-50"
          >
            {busy ? t("login.busy") : t("login.enter")}
            {busy && <span className="shimmer absolute inset-0" />}
          </button>
          <button onClick={() => enter(true)} disabled={busy} className="text-xs text-white/50 underline decoration-dotted underline-offset-4 hover:text-white/80">
            {t("login.tour")}
          </button>
        </div>
        <div className="absolute bottom-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 font-mono text-[10.5px] uppercase tracking-widest text-white/30">
          <span>babel-kernel 0.12.0</span>
          <span>{t("login.zeka")}</span>
          <span>babel-core · {settings.locale}</span>
          <button onClick={() => setPhase("lang")} className="normal-case tracking-normal text-white/65 underline decoration-dotted hover:text-white/90">
            {t("set.lang")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Faz 5 — kapanış / yeniden başlatma stinger'ı (hareketli amblem). */
export function Off() {
  const { setPhase, powerMode } = useOS();
  const t = useT();
  const [done, setDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (powerMode === "restart") setPhase("bios");
      else setDone(true);
    }, powerMode === "restart" ? 1700 : 2400);
    return () => clearTimeout(timer);
  }, [powerMode, setPhase]);

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center bg-black">
      {!done && (
        <>
          <div className="relative">
            <img src={emblem} alt="BabelOS" className="power-logo powering-off h-24 w-24 object-cover" />
            <span className="spin-slow absolute -inset-4 rounded-full border-2 border-sky-300/20 border-t-sky-300/80" style={{ animationDirection: powerMode === "restart" ? "normal" : "reverse" }} />
            <span className="absolute -inset-8 rounded-full border border-violet-300/10 border-b-violet-300/40 spin-slow" style={{ animationDuration: "4s" }} />
          </div>
          <div className="mt-8 text-sm font-medium text-white/70">{powerMode === "restart" ? t("p.restart") + "…" : t("p.off.t") + "…"}</div>
          <div className="mt-2 font-mono text-[11px] text-white/30">{t("p.off.b")}</div>
          <div className="mt-6 h-0.5 w-48 overflow-hidden rounded-full bg-white/10">
            <div className="h-full w-full origin-left bg-gradient-to-r from-sky-400 to-violet-400" style={{ animation: "barGrow 1.6s linear" }} />
          </div>
        </>
      )}
      {done && (
        <div className="anim-in flex flex-col items-center">
          <img src={emblem} alt="BabelOS" className="h-14 w-14 rounded-2xl object-cover opacity-25 grayscale" />
          <div className="mt-5 font-mono text-[11px] uppercase tracking-[0.4em] text-white/25">{t("p.off.small")}</div>
          <button
            onClick={() => setPhase("bios")}
            className="mt-7 rounded-xl border border-white/15 bg-white/[0.06] px-6 py-2.5 text-sm font-medium text-white/80 transition hover:border-teal-300/50 hover:bg-white/[0.12]"
          >
            ⏻ {t("p.on")}
          </button>
        </div>
      )}
    </div>
  );
}
