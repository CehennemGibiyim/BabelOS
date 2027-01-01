import { useEffect, useState } from "react";
import { chatOnce } from "../os/ai";
import { useT } from "../os/i18n";
import { getNode } from "../os/fs";
import { WRITER_NEW_DOC_PATH } from "../os/jumpLists";
import { pushRecentFile } from "../os/recentFiles";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn } from "../ui/kit";

const ACTIONS: { labelKey: string; sys: string }[] = [
  { labelKey: "wr.act.sum", sys: "Metni 3 madde halinde Türkçe özetle." },
  { labelKey: "wr.act.expand", sys: "Metni aynı tonda, daha ayrıntılı ve akıcı hale getir. Türkçe yaz." },
  { labelKey: "wr.act.title", sys: "Metne uygun 5 kısa ve vurucu Türkçe başlık öner. Sadece listeyi ver." },
  { labelKey: "wr.act.fix", sys: "Metni Türkçe yazım ve akıcılık açısından düzelt. Sadece düzeltilmiş metni ver." },
  { labelKey: "wr.act.md", sys: "Metni markdown yapıya dönüştür: başlık, madde listeleri, kalın vurgular." },
  { labelKey: "wr.act.en", sys: "Metni doğal İngilizceye çevir. Sadece çeviriyi ver." },
];

export function Writer({ win }: { win: WindowState }) {
  const t = useT();
  const { settings, writePath, notify } = useOS();
  const path = (win.props?.path as string) ?? WRITER_NEW_DOC_PATH;
  const node = getNode(useOS.getState().fs, path);

  /* Son kullanılan belgeler (dock atlama listesi): açılan dosyayı kaydet. */
  const openedPath = path;
  const openedIsFile = node?.type === "file";
  useEffect(() => {
    if (!openedIsFile) return;
    const s = useOS.getState();
    const next = pushRecentFile(s.settings.recentFiles, "writer", openedPath);
    if (next !== s.settings.recentFiles) s.patchSettings({ recentFiles: next });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [text, setText] = useState(node?.type === "file" ? node.content ?? "" : "# Yeni doküman\n\nBuraya yazmaya başla. Sağdaki zeka eylemlerini kullanabilirsin.\n");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState("");
  const words = text.trim().split(/\s+/).filter(Boolean).length;

  const act = async (a: (typeof ACTIONS)[number]) => {
    setBusy(a.labelKey);
    setOut("");
    try {
      const res = await chatOnce(settings.ai, [
        { role: "system", content: a.sys + " Yanıtı markdown olarak ver." },
        { role: "user", content: text.slice(0, 6000) || "(boş doküman)" },
      ]);
      setOut(res.text);
    } finally {
      setBusy("");
    }
  };

  // Belgeyi tarayıcı indirilenlerine aktarır (dosya adı yolun son parçası).
  const downloadText = () => {
    const name = path.split("/").pop() || "belge.md";
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[1.5fr_1fr]">
      <div className="flex min-w-0 flex-col border-r border-white/[0.07]">
        <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-3 py-2">
          <input value={path} onChange={() => {}} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[11.5px] text-white/70" />
          <Btn size="sm" onClick={downloadText} data-testid="writer-download" title={t("ui.download")}>
            {t("ui.download")}
          </Btn>
          <Btn
            size="sm"
            variant="primary"
            onClick={() => {
              if (writePath(path, text)) notify(t("code.saved"), path, "✎", "ok");
              else notify(t("wr.saveFail.t"), t("wr.saveFail.b"), "⚠", "err");
            }}
          >
            {t("wr.save")}
          </Btn>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          className="min-h-0 flex-1 resize-none bg-transparent px-5 py-4 font-mono text-[13px] leading-relaxed text-slate-200 outline-none"
        />
        <div className="shrink-0 border-t border-white/[0.07] px-3 py-1.5 text-[10.5px] text-white/35">
          {t("wr.stats", { words, chars: text.length, ext: path.split(".").pop() ?? "" })}
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] p-2.5">
          {ACTIONS.map((a) => (
            <Btn key={a.labelKey} size="sm" onClick={() => void act(a)} disabled={!!busy}>
              {busy === a.labelKey ? "◌" : t(a.labelKey)}
            </Btn>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {out ? (
            <>
              <div className="mb-2 flex gap-2">
                <Btn size="sm" onClick={() => setText(`${text}\n\n---\n\n${out}`)}>
                  {t("wr.add")}
                </Btn>
                <Btn size="sm" onClick={() => setText(out)}>
                  {t("wr.replace")}
                </Btn>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-slate-300">{out}</pre>
            </>
          ) : (
            <div className="text-[12.5px] leading-relaxed text-white/35">
              {t("wr.hint")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
