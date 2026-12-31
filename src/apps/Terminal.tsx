import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { useT } from "../os/i18n";
import { exec, type LineKind } from "../os/shell";
import { useOS } from "../os/store";
import { completePath } from "../os/pathComplete";
import { historyDown, historyUp, initialHistNav, type HistNav } from "../os/termHistory";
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
const COMMANDS = ["help", "clear", "pwd", "ls", "cd", "cat", "echo", "write", "touch", "mkdir", "rm", "mv", "edit", "run", "node", "js", "ai", "ask", "diagnose", "forge", "img", "pkg", "installed", "open", "apps", "ps", "kill", "top", "df", "free", "uptime", "uname", "whoami", "date", "theme", "notify", "curl", "history", "neofetch", "sudo", "reboot", "verify", "iso", "docs"];

const SUGGEST = ["help", "neofetch", "ls", "run /home/babel/Projeler/merhaba.js", 'forge "yapılacaklar uygulaması"', "ai BabelOS nedir", "ps", "df", "pkg install hava durumu", "verify", "diagnose"];

export function Terminal({ win }: { win: WindowState }) {
  const { notify, setSysClipboard, sysClipboard, fs } = useOS();
  const t = useT();
  const [cwd, setCwd] = useState("/home/babel");
  const [lines, setLines] = useState<Line[]>([
    { text: "BabelOS 0.12.2 (Nebula) · babel-shell", kind: "ok" },
    { text: t("term.welcome"), kind: "dim" },
    { text: "", kind: "out" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const hist = useRef<string[]>([]);
  const hNav = useRef<HistNav>({ ...initialHistNav });
  const [menu, setMenu] = useState<null | { x: number; y: number; copyText: string }>(null);
  const menuRef = useRef<HTMLDivElement>(null);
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
    hNav.current = { ...initialHistNav };
    await exec(cmd, ctx);
  };

  /* Sağ tık bağlam menüsü: seçim kopyalama OS panosuna da yazılır,
     yapıştırma tarayıcı panosu yoksa OS panosundan düşer. */
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menu]);

  const openMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    setMenu({
      x: Math.min(Math.max(0, e.clientX - rect.left), Math.max(0, rect.width - 180)),
      y: Math.min(Math.max(0, e.clientY - rect.top), Math.max(0, rect.height - 150)),
      copyText: window.getSelection()?.toString() ?? "",
    });
  };

  const copySelection = () => {
    const text = menu?.copyText ?? "";
    if (text) {
      setSysClipboard(text);
      void navigator.clipboard?.writeText(text).catch(() => { /* OS panosu yeterli */ });
    }
    setMenu(null);
  };

  const selectAll = () => {
    const el = box.current;
    if (el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    setMenu(null);
  };

  const pasteFromClipboard = async () => {
    setMenu(null);
    let text = "";
    try { text = await navigator.clipboard.readText(); } catch { /* OS panosuna düş */ }
    if (!text) text = sysClipboard;
    if (!text) return;
    const el = inp.current;
    const start = el?.selectionStart ?? input.length;
    const end = el?.selectionEnd ?? input.length;
    setInput(input.slice(0, start) + text + input.slice(end));
    window.requestAnimationFrame(() => {
      inp.current?.focus();
      const pos = start + text.length;
      inp.current?.setSelectionRange(pos, pos);
    });
  };

  const PATH_COMMANDS = ["cd", "cat", "edit", "run", "open", "rm", "mv", "cp", "node", "js"];
  const complete = () => {
    // Yol bekleyen komutlarda dosya yolu tamamla; yoksa komut adına düş.
    const lastSpace = input.lastIndexOf(" ");
    if (lastSpace > 0) {
      const cmd = input.slice(0, lastSpace).trim().split(/\s+/)[0];
      if (PATH_COMMANDS.includes(cmd)) {
        const done = completePath(fs, cwd, input.slice(lastSpace + 1));
        if (done !== null) {
          setInput(`${input.slice(0, lastSpace + 1)}${done}`);
          inp.current?.focus();
          return;
        }
      }
    }
    const prefix = input.trim();
    const match = prefix && !/\s/.test(prefix) ? COMMANDS.find((command) => command.startsWith(prefix)) : undefined;
    if (match) setInput(match);
    inp.current?.focus();
  };

  return (
    <div className="relative flex h-full flex-col bg-black/70 font-mono text-[12.5px]" onContextMenu={openMenu}>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
        {lines.map((l, i) => (
          <pre key={i} className={`whitespace-pre-wrap break-words leading-[1.55] ${COLORS[l.kind]}`}>
            {l.text || " "}
          </pre>
        ))}
        {busy && (
          <div className="mt-1 flex items-center gap-2 text-teal-300/70">
            <span className="spin-slow">◌</span> {t("term.running")}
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
              /* Tab odak tuzağı yapmaz: doğal davranışla sonraki öğeye
                 geçilir, tamamlama "Komutu tamamla" düğmesindedir. */
              if (e.key === "Enter") void run();
              if (e.key === "ArrowUp") {
                e.preventDefault();
                const r = historyUp(hist.current, hNav.current, input);
                hNav.current = r.nav;
                setInput(r.value);
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                const r = historyDown(hist.current, hNav.current, input);
                hNav.current = r.nav;
                setInput(r.value);
              }
              if (e.ctrlKey && e.key.toLowerCase() === "c") {
                setLines((p) => [...p, { text: "^C", kind: "dim" }]);
                setInput("");
                hNav.current = { ...initialHistNav };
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
          <button onClick={() => notify(t("term.tip.t"), t("term.tip.b"), "❯_", "info")} className="rounded-md px-2 py-1 text-[10.5px] text-white/30 hover:text-white/60">
            {t("term.tip")}
          </button>
        </div>
      </div>

      {menu && (
        <div ref={menuRef} data-term-context-menu role="menu" aria-label={t("term.ctx.title")}
          className="absolute z-50 w-44 rounded-xl border border-white/15 bg-[#141825]/95 p-1 shadow-2xl backdrop-blur-xl"
          style={{ left: menu.x, top: menu.y }}>
          <button type="button" role="menuitem" disabled={!menu.copyText} onClick={copySelection}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-white/85 hover:bg-white/10 disabled:opacity-40">{t("term.ctx.copy")}</button>
          <button type="button" role="menuitem" onClick={selectAll}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-white/85 hover:bg-white/10">{t("term.ctx.selectAll")}</button>
          <button type="button" role="menuitem" onClick={() => void pasteFromClipboard()}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-white/85 hover:bg-white/10">{t("term.ctx.paste")}</button>
          <button type="button" role="menuitem" onClick={() => { setLines([]); setMenu(null); }}
            className="w-full rounded-lg px-2.5 py-1.5 text-left text-[12px] text-white/85 hover:bg-white/10">{t("term.ctx.clear")}</button>
        </div>
      )}
    </div>
  );
}
