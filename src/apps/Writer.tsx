import { useState } from "react";
import { chatOnce } from "../os/ai";
import { getNode } from "../os/fs";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn } from "../ui/kit";

const ACTIONS = [
  { label: "Özetle", sys: "Metni 3 madde halinde Türkçe özetle." },
  { label: "Genişlet", sys: "Metni aynı tonda, daha ayrıntılı ve akıcı hale getir. Türkçe yaz." },
  { label: "Başlık öner", sys: "Metne uygun 5 kısa ve vurucu Türkçe başlık öner. Sadece listeyi ver." },
  { label: "Düzelt", sys: "Metni Türkçe yazım ve akıcılık açısından düzelt. Sadece düzeltilmiş metni ver." },
  { label: "Şekle dök", sys: "Metni markdown yapıya dönüştür: başlık, madde listeleri, kalın vurgular." },
  { label: "Çevir → EN", sys: "Metni doğal İngilizceye çevir. Sadece çeviriyi ver." },
];

export function Writer({ win }: { win: WindowState }) {
  const { settings, writePath, notify } = useOS();
  const path = (win.props?.path as string) ?? "/home/babel/Belgeler/yeni-dokuman.md";
  const node = getNode(useOS.getState().fs, path);
  const [text, setText] = useState(node?.type === "file" ? node.content ?? "" : "# Yeni doküman\n\nBuraya yazmaya başla. Sağdaki zeka eylemlerini kullanabilirsin.\n");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState("");
  const words = text.trim().split(/\s+/).filter(Boolean).length;

  const act = async (a: (typeof ACTIONS)[number]) => {
    setBusy(a.label);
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

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[1.5fr_1fr]">
      <div className="flex min-w-0 flex-col border-r border-white/[0.07]">
        <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.07] px-3 py-2">
          <input value={path} onChange={() => {}} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[11.5px] text-white/70" />
          <Btn
            size="sm"
            variant="primary"
            onClick={() => {
              if (writePath(path, text)) notify("Kaydedildi", path, "✎", "ok");
              else notify("Kaydedilemedi", "Metin açık kalacak; başka yere kopyalayın ve yolu veya depolamayı kontrol edin.", "⚠", "err");
            }}
          >
            Kaydet
          </Btn>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          className="min-h-0 flex-1 resize-none bg-transparent px-5 py-4 font-mono text-[13px] leading-relaxed text-slate-200 outline-none"
        />
        <div className="shrink-0 border-t border-white/[0.07] px-3 py-1.5 text-[10.5px] text-white/35">
          {words} kelime · {text.length} karakter · {path.split(".").pop()}
        </div>
      </div>

      <div className="flex min-w-0 flex-col">
        <div className="flex flex-wrap gap-1.5 border-b border-white/[0.07] p-2.5">
          {ACTIONS.map((a) => (
            <Btn key={a.label} size="sm" onClick={() => void act(a)} disabled={!!busy}>
              {busy === a.label ? "◌" : a.label}
            </Btn>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {out ? (
            <>
              <div className="mb-2 flex gap-2">
                <Btn size="sm" onClick={() => setText(`${text}\n\n---\n\n${out}`)}>
                  → dokümana ekle
                </Btn>
                <Btn size="sm" onClick={() => setText(out)}>
                  → dokümanı değiştir
                </Btn>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-slate-300">{out}</pre>
            </>
          ) : (
            <div className="text-[12.5px] leading-relaxed text-white/35">
              Zeka eylemleri seçili doküman üzerinde çalışır. Sağlayıcı bağlı değilse Nucleus yerel motoru devreye girer; sonuç her koşulda üretilir.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
