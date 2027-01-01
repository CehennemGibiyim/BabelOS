import { useEffect, useMemo, useRef, useState } from "react";
import { chatOnce } from "../os/ai";
import { getNode } from "../os/fs";
import { CODE_SAMPLE_PATH } from "../os/jumpLists";
import { pushRecentFile } from "../os/recentFiles";
import { useT } from "../os/i18n";
import { languageOf, previewHTML, runJS, type RunOutput } from "../os/sandbox";
import { useCustom } from "../os/custom";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn, Segmented } from "../ui/kit";

export function CodeStudio({ win }: { win: WindowState }) {
  const { fs, writePath, settings, notify, openApp } = useOS();
  const t = useT();
  const editor = useRef<HTMLTextAreaElement>(null);
  const initialPath = (win.props?.path as string) ?? CODE_SAMPLE_PATH;
  const node = getNode(fs, initialPath);
  const [code, setCode] = useState(node?.type === "file" ? node.content ?? "" : "// yeni dosya\nconsole.log('BabelOS sandbox hazır');\n");
  const [path, setPath] = useState(initialPath);
  const [out, setOut] = useState<RunOutput[]>([]);
  const [running, setRunning] = useState(false);
  const [ms, setMs] = useState(0);
  const [tab, setTab] = useState<string>(win.props?.mode === "preview" ? "önizleme" : "kod"); // sekmeler yerel adla anahtarlanır
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const lang = useMemo(() => languageOf(path), [path]);
  const isHTML = lang === "html";

  useEffect(() => {
    const n = getNode(useOS.getState().fs, path);
    if (n?.type === "file") {
      setCode(n.content ?? "");
      /* Son kullanılan dosyalar (dock atlama listesi). */
      const s = useOS.getState();
      const next = pushRecentFile(s.settings.recentFiles, "code", path);
      if (next !== s.settings.recentFiles) s.patchSettings({ recentFiles: next });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  /** Kod Stüdyosu'ndaki HTML'i kalıcı bir kullanıcı uygulamasına dönüştürür (kodlanabilirlik). */
  const installAsApp = () => {
    const fileName = path.split("/").pop() ?? "uygulama.html";
    const base = fileName.replace(/\.html?$/i, "") || "uygulama";
    const slug = base.toLocaleLowerCase("tr").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "uygulama";
    const id = `my-${slug}`;
    const existing = useCustom.getState().apps.find((a) => a.id === id);
    useCustom.getState().install({
      id,
      name: base,
      icon: existing?.icon ?? "🧩",
      html: code,
      desc: existing?.desc ?? t("code.asApp.desc"),
      createdAt: existing?.createdAt ?? Date.now(),
      provider: "kod-studyosu",
      shortcut: true,
    });
    notify(t("code.asApp.ok", { name: base }), id, "🚀", "ok");
  };

  const run = async () => {
    setRunning(true);
    setOut([]);
    setTab(isHTML ? "önizleme" : "çıktı");
    if (!isHTML) {
      const res = await runJS(code);
      setOut(res.output);
      setMs(res.ms);
      if (!res.ok) notify(t("code.runFail.t"), res.error ?? t("code.runFail.b"), "⚠", "err");
    } else {
      setMs(0);
    }
    setRunning(false);
  };

  const askAI = async (mode: "explain" | "fix" | "gen") => {
    setAiBusy(true);
    setAiMsg("");
    try {
      const sys = {
        explain: "Kodu Türkçe olarak kısa ve net açıkla: ne yapar, önemli satırlar, olası hatalar.",
        fix: "Kodda hata/eksik bul ve DÜZELTİLMİŞ TAM kodu tek bir ```js bloğunda ver. Öncesinde tek cümlelik açıklama yaz.",
        gen: "Kullanıcının isteğine göre çalışan JavaScript kodu üret. Sadece bir ```js kod bloğu ver.",
      }[mode];
      const q =
        mode === "gen"
          ? code || "rastgele sayı üreten ve toplayan bir fonksiyon"
          : `Dosya: ${path}\n\n${code}`;
      const res = await chatOnce(settings.ai, [{ role: "system", content: sys }, { role: "user", content: q }]);
      const text = res.text.replace(/```[a-z]*\n/g, "").replace(/```/g, "");
      if (mode === "fix") {
        const fence = res.text.match(/```(?:js|javascript)?\n([\s\S]*?)```/);
        if (fence && writePath(path, fence[1].trim())) {
          setCode(fence[1].trim());
          notify(t("code.aiFixed"), path, "⌨", "ok");
        }
      }
      setAiMsg(`${res.provider} · ${res.ms} ms\n\n${text}`);
      setTab("kod");
    } finally {
      setAiBusy(false);
    }
  };

  const indent = () => {
    const el = editor.current;
    if (!el) return;
    const start = el.selectionStart;
    setCode(code.slice(0, start) + "  " + code.slice(el.selectionEnd));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + 2, start + 2); });
  };
  // Kod, dosya adıyla (yolun son parçası) tarayıcı indirmesi olarak aktarılır.
  const downloadCode = () => {
    const name = path.split("/").pop() || "kod.js";
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };
  const lines = code.split("\n").length;

  return (
    <div className="flex h-full flex-col">
      <div className="code-toolbar flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        <input
          aria-label={t("code.path")}
          value={path}
          onChange={(e) => setPath(e.target.value)}
          className="w-56 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[11.5px] text-white/75"
        />
        <span className="rounded-md bg-white/[0.07] px-2 py-1 text-[10.5px] uppercase text-white/45">{lang}</span>
        <Segmented
          value={tab}
          onChange={setTab}
          options={(isHTML ? [{ value: "kod", label: t("code.tab.code") }, { value: "önizleme", label: t("code.tab.preview") }] : [{ value: "kod", label: t("code.tab.code") }, { value: "çıktı", label: t("code.tab.output") }]) as { value: string; label: string }[]}
        />
        <div className="code-actions ml-auto flex items-center gap-1.5">
          {tab === "kod" && <Btn size="sm" onClick={indent}>{t("code.indent")}</Btn>}
          <Btn size="sm" onClick={() => askAI("gen")} disabled={aiBusy}>
            {t("code.aiGen")}
          </Btn>
          <Btn size="sm" onClick={() => askAI("fix")} disabled={aiBusy}>
            {t("code.aiFix")}
          </Btn>
          <Btn size="sm" onClick={() => askAI("explain")} disabled={aiBusy}>
            {t("code.aiExplain")}
          </Btn>
          <Btn size="sm" onClick={downloadCode} data-testid="code-download" title={t("ui.download")}>
            {t("ui.download")}
          </Btn>
          <Btn size="sm" variant="ghost" onClick={() => { if (writePath(path, code)) notify(t("code.saved"), path, "💾", "ok"); }}>
            {t("code.save")}
          </Btn>
          {isHTML && (
            <Btn size="sm" onClick={installAsApp} data-testid="code-as-app">
              {t("code.asApp")}
            </Btn>
          )}
          <Btn size="sm" variant="primary" onClick={() => void run()} disabled={running}>
            {running ? t("code.running") : t("code.run")}
          </Btn>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {tab === "kod" && (
          <div className="flex h-full">
            <div className="w-11 shrink-0 select-none border-r border-white/[0.07] bg-black/30 py-2.5 text-right font-mono text-[11.5px] leading-[1.6] text-white/20">
              {Array.from({ length: Math.max(lines, 1) }, (_, i) => (
                <div key={i} className="pr-2">
                  {i + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={editor}
              aria-label={t("code.editor")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "s") {
                  e.preventDefault();
                  if (writePath(path, code)) notify(t("code.saved"), path, "💾", "ok");
                }
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void run();
              }}
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2.5 font-mono text-[12.5px] leading-[1.6] text-emerald-100/90 caret-violet-400 outline-none"
            />
          </div>
        )}

        {tab === "önizleme" && (
          <div className="flex h-full flex-col">
          <p className="shrink-0 border-b border-white/10 px-3 py-1 text-xs text-white/60">{t("code.previewNote")}</p>
          <iframe
            key={code}
            title={t("code.previewTitle")}
            sandbox="allow-scripts allow-modals"
            className="min-h-0 w-full flex-1 bg-white/[0.02]"
            srcDoc={isHTML ? previewHTML(code) : undefined}
            ref={(el) => {
              if (!isHTML && el) el.srcdoc = previewHTML(`<pre id="x">${code}</pre>`);
            }}
          />
          </div>
        )}

        {tab === "çıktı" && (
          <div className="h-full overflow-y-auto bg-black/45 p-3 font-mono text-[12px]">
            <div className="mb-2 flex items-center gap-3 text-[10.5px] text-white/35">
              <span>sandbox · allow-scripts</span>
              <span>· {ms} ms</span>
              <span>{t("code.lines", { count: out.length })}</span>
            </div>
            {!out.length && <div className="text-white/30">{t("code.noOutput")}</div>}
            {out.map((o, i) => (
              <pre key={i} className={`whitespace-pre-wrap leading-relaxed ${o.level === "error" ? "text-red-300" : o.level === "warn" ? "text-amber-300" : "text-slate-300"}`}>
                {o.level === "error" ? "✖ " : o.level === "warn" ? "! " : "› "}
                {o.text}
              </pre>
            ))}
          </div>
        )}
      </div>

      {aiMsg && (
        <div className="max-h-44 shrink-0 overflow-y-auto border-t border-violet-400/20 bg-violet-500/[0.06] px-3 py-2 font-mono text-[11.5px] whitespace-pre-wrap text-teal-100/85">
          {aiMsg}
          <div className="mt-2 flex gap-2">
            <Btn size="sm" onClick={() => openApp("assistant", { seed: aiMsg })}>
              {t("code.continue")}
            </Btn>
            <Btn size="sm" onClick={() => setAiMsg("")}>
              {t("code.close")}
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}
