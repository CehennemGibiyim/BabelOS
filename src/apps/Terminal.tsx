import { useEffect, useRef, useState } from "react";
import { useT } from "../os/i18n";
import { exec, type LineKind } from "../os/shell";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";

interface Line {
  text: string;
  kind: LineKind;
}

const COLORS: Record<LineKind, string> = {
  in: "text-violet-300",
  out: "text-slate-300",
  err: "text-red-300",
  ok: "text-emerald-300",
  ai: "text-teal-200",
  dim: "text-white/40",
};

// Explicit shell commands: help text contains multiple commands per line and is not a parser.
const COMMANDS = ["help", "clear", "pwd", "ls", "cd", "cat", "echo", "write", "touch", "mkdir", "rm", "mv", "edit", "run", "node", "js", "ai", "ask", "forge", "img", "pkg", "installed", "open", "apps", "ps", "kill", "top", "df", "free", "uptime", "uname", "whoami", "date", "theme", "notify", "curl", "history", "neofetch", "sudo", "reboot", "verify", "iso", "docs"];

const SUGGEST = ["help", "neofetch", "ls", "run /home/babel/Projeler/merhaba.js", 'forge "yapılacaklar uygulaması"', "ai BabelOS nedir", "ps", "df", "pkg install hava durumu", "verify"];

export function Terminal({ win }: { win: WindowState }) {
  const { notify } = useOS();
  const t = useT();
  const [cwd, setCwd] = useState("/home/babel");
  const [lines, setLines] = useState<Line[]>([
    { text: "BabelOS 0.9.2 (Nebula) · babel-shell", kind: "ok" },
    { text: "Gerçek sanal dosya sistemi + sandbox yürütücü aktif. 'help' ile başla.", kind: "dim" },
    { text: "", kind: "out" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const hist = useRef<string[]>([]);
  const hIdx = useRef(-1);
  const box = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);

  const print = (text: string, kind: LineKind = "out") => setLines((p) => [...p, { text, kind }]);
  const ctx = { cwd, setCwd, print, clear: () => setLines([]), setBusy };

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [lines]);

  useEffect(() => {
    if (win.props?.focus) inp.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    const cmd = input.trim();
    setInput("");
    if (!cmd) return;
    hist.current.push(cmd);
    hIdx.current = -1;
    await exec(cmd, ctx);
  };

  const complete = () => {
    const prefix = input.trim();
    const match = prefix && !/\s/.test(prefix) ? COMMANDS.find((command) => command.startsWith(prefix)) : undefined;
    if (match) setInput(match);
    inp.current?.focus();
  };

  return (
    <div className="flex h-full flex-col bg-black/70 font-mono text-[12.5px]">
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
        {lines.map((l, i) => (
          <pre key={i} className={`whitespace-pre-wrap break-words leading-[1.55] ${COLORS[l.kind]}`}>
            {l.text || " "}
          </pre>
        ))}
        {busy && (
          <div className="mt-1 flex items-center gap-2 text-teal-300/70">
            <span className="spin-slow">◌</span> yürütülüyor...
          </div>
        )}
        <div className="mt-2 flex items-center gap-2">
          <span className="shrink-0 text-emerald-300">babel</span>
          <span className="shrink-0 text-sky-300">{cwd}</span>
          <span className="shrink-0 text-violet-300">❯</span>
          <input
            ref={inp}
            aria-label={t("term.input")}
            autoFocus
            value={input}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void run();
              if (e.key === "ArrowUp") {
                e.preventDefault();
                const h = hist.current;
                if (h.length) {
                  hIdx.current = hIdx.current < 0 ? h.length - 1 : Math.max(0, hIdx.current - 1);
                  setInput(h[hIdx.current]);
                }
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                const h = hist.current;
                if (hIdx.current >= 0 && hIdx.current < h.length - 1) setInput(h[++hIdx.current]);
                else {
                  hIdx.current = -1;
                  setInput("");
                }
              }
              if (e.ctrlKey && e.key.toLowerCase() === "c") {
                setLines((p) => [...p, { text: "^C", kind: "dim" }]);
                setInput("");
              }
            }}
            className="flex-1 bg-transparent text-slate-100 caret-emerald-400 outline-none"
            spellCheck={false}
          />
        </div>
      </div>

      <div className="shrink-0 border-t border-white/[0.07] bg-black/40 px-2 py-2">
        <div className="flex flex-wrap gap-1.5">
          <button onClick={complete} disabled={busy} className="rounded-md border border-white/15 px-2 py-1 text-[10.5px] text-white/80">{t("term.complete")}</button>
          {SUGGEST.map((s) => (
            <button
              key={s}
              onClick={() => {
                setInput(s);
                inp.current?.focus();
              }}
              className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-[10.5px] text-white/50 hover:border-violet-400/40 hover:text-white/85"
            >
              {s.length > 30 ? s.slice(0, 30) + "…" : s}
            </button>
          ))}
          <button onClick={() => notify("Terminal", "Komutu tamamla düğmesini kullan, ↑ geçmişi gezdir", "❯_", "info")} className="rounded-md px-2 py-1 text-[10.5px] text-white/30 hover:text-white/60">
            ipucu
          </button>
        </div>
      </div>
    </div>
  );
}
