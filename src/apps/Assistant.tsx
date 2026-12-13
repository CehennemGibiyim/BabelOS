import { useEffect, useRef, useState } from "react";
import { listen, providerLabel, speak, stopSpeaking, streamChat } from "../os/ai";
import { useOS } from "../os/store";
import type { ChatMessage, WindowState } from "../os/types";
import { Btn, Markdown, Panel } from "../ui/kit";

const PERSONAS = {
  genel: "Sen BabelOS'un yerleşik zekasısın. Türkçe, net ve uygulanabilir yanıtlar ver. Gerektiğinde kod bloğu ekle.",
  kodlayıcı: "Sen BabelOS'un kod motorusun. Çalışan, tek dosyalık ve açıklamalı kod üret. Kullanıcıya önce kısa plan sonra kod ver.",
  sistem: "Sen BabelOS sistem yöneticisisin. Kabuk komutları, ISO derleme, disk kurulumu ve sağlayıcı ayarları konusunda rehberlik et. Komutları kod bloğu içinde ver.",
  yazar: "Sen BabelOS'un yazar asistanısın. Türkçe yazım kurallarına dikkat et, açık ve akıcı metin üret, gereksiz klişelerden kaçın.",
} as const;

type Persona = keyof typeof PERSONAS;

const QUICK = [
  "BabelOS'u Windows'tan ayıran şey nedir? Maddeler halinde açıkla.",
  "Bana çalışan bir JavaScript fonksiyonu yaz: dizi gruplama.",
  "ISO nasıl derlenir? Adım adım komutları ver.",
  "Bu sistemi GitHub Pages'e nasıl yayınlarım?",
  "Ollama'yı yerel makinede kurup bu OS'a bağlamanın yolu nedir?",
];

export function Assistant({ win }: { win: WindowState }) {
  const { settings, patchAI, openApp, notify, writePath, setFs } = useOS();
  const ai = settings.ai;
  const [msgs, setMsgs] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "🜁 **Babel Zeka** çevrimiçi.\n\nBen bu işletim sisteminin çekirdek bileşeniyim: dosya işlemleri, kod üretimi, uygulama fabrikası ve sistem ayarları benim üzerinden yürür.\n\nAşağıdaki hızlı isteklerden birini seç ya da kendi sorunuzu yaz. Ağ yoksa bile **Nucleus** yerel motoruyla yanıt veririm.",
      at: Date.now(),
      provider: "babeld",
    },
  ]);
  const [input, setInput] = useState("");
  const [partial, setPartial] = useState("");
  const [busy, setBusy] = useState(false);
  const [persona, setPersona] = useState<Persona>("genel");
  const [meta, setMeta] = useState<{ provider: string; model: string } | null>(null);
  const [listening, setListening] = useState(false);
  const stop = useRef<() => void>(() => {});
  const scroll = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);

  useEffect(() => {
    const seed = (win.props?.seed as string) || "";
    if (seed && !seeded.current) {
      seeded.current = true;
      void send(seed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: "smooth" });
  }, [msgs, partial]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    setPartial("");
    const user: ChatMessage = { role: "user", content: q, at: Date.now() };
    setMsgs((m) => [...m, user]);
    try {
      const history = [...msgs, user].map((m) => ({ role: m.role, content: m.content }));
      const full: ChatMessage[] = [{ role: "system", content: PERSONAS[persona] }, ...history.slice(-12)];
      let acc = "";
      let providerName = "";
      let failure = "";
      for await (const part of streamChat(ai, full)) {
        if (part.provider) providerName = part.provider;
        if (part.error) failure = part.error;
        if (part.delta) {
          acc += part.delta;
          setPartial(acc);
        }
      }
      setMsgs((m) => [...m, { role: "assistant", content: acc, at: Date.now(), provider: providerName, model: providerName === "puter" ? ai.puterModel : "" }]);
      setPartial("");
      setMeta(failure ? { provider: failure, model: "hata" } : { provider: providerName, model: providerName === "puter" ? ai.puterModel : "" });
      if (ai.tts && acc) speak(acc);
    } finally {
      setBusy(false);
    }
  }

  const voiceToggle = () => {
    if (listening) {
      stop.current();
      setListening(false);
      return;
    }
    stop.current = listen(
      (t) => setInput(t),
      () => setListening(false),
    );
    setListening(true);
  };

  return (
    <div className="flex h-full flex-col">
      {/* üst çubuk */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/[0.07] px-3 py-2">
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value as Persona)}
          className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[11.5px] text-white/80"
        >
          {(Object.keys(PERSONAS) as Persona[]).map((p) => (
            <option key={p} value={p}>
              {p === "genel" ? "genel asistan" : p === "kodlayıcı" ? "kodlayıcı" : p === "sistem" ? "sistem yöneticisi" : "yazar"}
            </option>
          ))}
        </select>
        <select
          value={ai.provider}
          onChange={(e) => patchAI({ provider: e.target.value as typeof ai.provider })}
          className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-[11.5px] text-white/80"
        >
          <option value="auto">Otomatik (yerel)</option>
          <option value="puter">Puter Cloud (ücretli olabilir)</option>
          <option value="ollama">Ollama (yerel)</option>
          <option value="openai">Uyumlu uç nokta (ücretli olabilir)</option>
          <option value="local">Nucleus (çevrimdışı)</option>
        </select>
        {ai.provider === "puter" && (
          <input
            value={ai.puterModel}
            onChange={(e) => patchAI({ puterModel: e.target.value })}
            className="w-40 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 font-mono text-[11px] text-white/70"
          />
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <Btn size="sm" onClick={voiceToggle} title="Tarayıcı tanıma (ücretsiz)">
            {listening ? "● dinliyor" : "🎙 ses"}
          </Btn>
          <Btn size="sm" onClick={() => patchAI({ tts: !ai.tts })} title="Yanıtları seslendir">
            {ai.tts ? "🔊" : "🔈"}
          </Btn>
          {ai.tts && (
            <Btn
              size="sm"
              onClick={stopSpeaking}
            >
              ⏹
            </Btn>
          )}
        </div>
      </div>

      {/* mesajlar */}
      <div ref={scroll} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div className={`max-w-[86%] rounded-2xl px-4 py-3 ${m.role === "user" ? "bg-gradient-to-br from-violet-500/85 to-indigo-600/85 text-white" : "border border-white/[0.08] bg-white/[0.045]"}`}>
              {m.role === "user" ? <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{m.content}</p> : <Markdown text={m.content} />}
              {m.provider && (
                <div className="mt-2 text-[10px] text-white/30">
                  {m.provider === "babeld" ? "babeld" : `${providerLabel(m.provider)}${m.model ? " · " + m.model : ""}`}
                </div>
              )}
            </div>
          </div>
        ))}
        {partial && (
          <div className="flex justify-start">
            <div className="max-w-[86%] rounded-2xl border border-violet-400/25 bg-violet-500/[0.08] px-4 py-3">
              <Markdown text={partial} />
            </div>
          </div>
        )}
        {busy && !partial && (
          <div className="flex items-center gap-2 text-[12px] text-white/45">
            <span className="spin-slow">◌</span> babeld yanıt üretiyor...
          </div>
        )}
        {meta?.model === "hata" && <Panel className="border-amber-400/25 text-[12px] text-amber-200">{meta.provider}</Panel>}
      </div>

      {/* hızlı istekler */}
      {msgs.length < 3 && (
        <div className="flex max-h-24 shrink-0 flex-wrap gap-2 overflow-y-auto px-4 pb-2">
          {QUICK.map((q) => (
            <button key={q} onClick={() => void send(q)} className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] text-white/60 hover:border-violet-400/40 hover:text-white/90">
              {q.length > 46 ? q.slice(0, 46) + "…" : q}
            </button>
          ))}
        </div>
      )}

      {/* girdi */}
      <div className="shrink-0 border-t border-white/[0.07] p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            placeholder="İsteğini yaz... (Enter gönder, Shift+Enter alt satır)"
            className="max-h-32 min-h-[46px] flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13.5px] text-white placeholder-white/25 focus:border-violet-400/60"
          />
          <Btn variant="primary" onClick={() => void send(input)} disabled={busy || !input.trim()}>
            {busy ? "◌" : "Gönder"}
          </Btn>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-white/30">
          <button onClick={() => openApp("forge", { seed: input })} className="hover:text-violet-300">
            ⚗ bunu uygulamaya çevir
          </button>
          <button
            onClick={() => {
              const md = msgs.map((m) => `## ${m.role === "user" ? "Soru" : "Babel"}\n\n${m.content}`).join("\n\n");
              setFs(useOS.getState().fs);
              const p = `/home/babel/Belgeler/sohbet-${Date.now().toString().slice(-6)}.md`;
              writePath(p, md);
              notify("Sohbet kaydedildi", p, "💾", "ok");
            }}
            className="hover:text-violet-300"
          >
            💾 sohbeti diske kaydet
          </button>
          <span>·</span>
          <span>çevrimdışı mod otomatik devreye girer</span>
        </div>
      </div>
    </div>
  );
}
