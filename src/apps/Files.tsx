import { useMemo, useRef, useState } from "react";
import { diskUsage, formatBytes, getNode, listDir, normalize, parentOf } from "../os/fs";
import { installFromDiskPath } from "../os/packages";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Btn } from "../ui/kit";

export function Files({ win }: { win: WindowState }) {
  const { fs, writePath, makeDir, deletePath, renamePath, openApp, runFile, notify } = useOS();
  const [cwd, setCwd] = useState<string>((win.props?.path as string) ?? "/home/babel");
  const listHeading = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [creating, setCreating] = useState<null | "dir" | "file">(null);
  const [name, setName] = useState("");
  const usage = useMemo(() => diskUsage(fs), [fs]);
  const items = listDir(fs, cwd);
  const selNode = sel && parentOf(sel) === normalize(cwd) ? getNode(fs, sel) : null;
  const isSvg = selNode?.type === "file" && selNode.name.toLowerCase().endsWith(".svg");
  let svgPreview: string | null = null;
  if (isSvg && selNode?.content) {
    try {
      const encoded = encodeURIComponent(selNode.content);
      // Untrusted markup stays inside an image in a sandboxed, restrictive frame.
      svgPreview = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>html,body{margin:0;height:100%;background:#080b13}body{display:grid;place-items:center}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img alt="SVG görsel önizlemesi" src="data:image/svg+xml;charset=utf-8,${encoded}"></body></html>`;
    } catch { /* Invalid Unicode cannot be encoded as an image URI. */ }
  }

  const crumbs = normalize(cwd)
    .split("/")
    .filter(Boolean)
    .reduce<{ label: string; path: string }[]>((acc, seg) => {
      const prev = acc.length ? acc[acc.length - 1].path : "";
      acc.push({ label: seg, path: `${prev}/${seg}` });
      return acc;
    }, []);

  const icon = (n: { type: string; name: string }) => {
    if (n.type === "dir") return "▸";
    const e = n.name.split(".").pop() ?? "";
    return ["md", "txt"].includes(e) ? "📄" : e === "js" ? "🟨" : e === "html" ? "🌐" : e === "json" ? "🧾" : e === "bapp" ? "📦" : e === "svg" ? "🖼" : "·";
  };

  const openNode = (n: { name: string; type: string }, keyboard = false) => {
    const path = normalize(`${cwd}/${n.name}`);
    if (n.type === "dir") {
      setCwd(path);
      setSel(null);
      if (keyboard) requestAnimationFrame(() => listHeading.current?.focus());
      return;
    }
    const ext = path.split(".").pop()?.toLowerCase();
    if (ext === "bapp") {
      void installFromDiskPath(path).then(({ result, rejected }) => {
        if (!result.ok) notify("Paket kurulamadı", result.error?.message ?? "Geçersiz paket.", "err");
        else if (rejected) notify("Kurulum iptal edildi", rejected, "warn");
      });
      return;
    }
    if (ext === "html" || ext === "js") runFile(path);
    else openApp("code", { path });
  };

  const download = (path: string) => {
    const node = getNode(fs, path);
    if (!node || node.type !== "file") return;
    const mime = node.name.toLowerCase().endsWith(".svg") ? "image/svg+xml;charset=utf-8" : "text/plain;charset=utf-8";
    const blob = new Blob([node.content ?? ""], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = node.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };

  return (
    <div className="flex h-full">
      {/* yan panel */}
      <div className="hidden w-52 shrink-0 flex-col gap-1 border-r border-white/[0.07] bg-black/25 p-3 sm:flex">
        <div className="mb-2 text-[10px] uppercase tracking-widest text-white/30">babel-vfs</div>
        {[
          { label: "Ana dizin", path: "/home/babel" },
          { label: "Belgeler", path: "/home/babel/Belgeler" },
          { label: "Projeler", path: "/home/babel/Projeler" },
          { label: "Görseller", path: "/home/babel/Gorseller" },
          { label: "Fabrika uygulamaları", path: "/apps" },
          { label: "Sistem ayarları", path: "/etc" },
          { label: "Günlükler", path: "/var/log" },
        ].map((s) => (
          <button
            key={s.path}
            onClick={() => setCwd(s.path)}
            className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition ${cwd === s.path ? "bg-violet-500/25 text-white" : "text-white/55 hover:bg-white/[0.07]"}`}
          >
            {s.label}
          </button>
        ))}
        <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[11px] text-white/45">
          <div className="text-white/70">{usage.files} dosya</div>
          <div>{usage.dirs} klasör · {formatBytes(usage.bytes)}</div>
          <div className="mt-1 text-white/25">kalıcı · localStorage</div>
        </div>
      </div>

      {/* ana liste */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1.5 border-b border-white/[0.07] px-3 py-2">
          <button onClick={() => setCwd(parentOf(cwd))} className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15">
            ← üst
          </button>
          <button aria-label="Ana dizine git" onClick={() => setCwd("/home/babel")} className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15">
            ∿
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-[11.5px] text-white/45">
            <button onClick={() => setCwd("/")} className="hover:text-white/80">vfs://</button>
            {crumbs.map((c) => (
              <span key={c.path} className="flex items-center gap-1">
                <button onClick={() => setCwd(c.path)} className="whitespace-nowrap hover:text-white/80">
                  {c.label}
                </button>
                <span className="text-white/20">/</span>
              </span>
            ))}
          </div>
          <Btn size="sm" onClick={() => { setCreating("dir"); setName(""); }}>
            ＋ klasör
          </Btn>
          <Btn size="sm" onClick={() => { setCreating("file"); setName(""); }}>
            ＋ dosya
          </Btn>
        </div>

        {creating && (
          <div className="flex gap-2 border-b border-white/[0.07] px-3 py-2">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !name.trim()) return;
                const p = normalize(`${cwd}/${name.trim()}`);
                const ok = creating === "dir" ? makeDir(p) : writePath(p, "");
                if (ok) { setCreating(null); notify("Oluşturuldu", p, "🗂", "ok"); }
              }}
              placeholder={creating === "dir" ? "klasör adı" : "dosya adı (ör. not.md)"}
              className="flex-1 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-[12.5px]"
            />
            <Btn
              size="sm"
              variant="primary"
              onClick={() => {
                if (!name.trim()) return;
                const p = normalize(`${cwd}/${name.trim()}`);
                const ok = creating === "dir" ? makeDir(p) : writePath(p, "");
                if (ok) setCreating(null);
              }}
            >
              oluştur
            </Btn>
            <Btn size="sm" onClick={() => setCreating(null)}>
              ✕
            </Btn>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          <div ref={listHeading} tabIndex={-1} className="file-list-heading px-3 py-1 text-[11px] text-white/50" aria-label={`Klasör: ${normalize(cwd)}`}>
            Boşluk ile seç · Enter ile aç
          </div>
          {!items.length && <div className="p-6 text-center text-[12px] text-white/30">Bu klasör boş. ＋ ile oluştur ya da Terminal'den mkdir yaz.</div>}
          {items.map((n) => {
            const path = normalize(`${cwd}/${n.name}`);
            return (
              <div
                key={n.name}
                onClick={() => setSel(path)}
                onDoubleClick={() => openNode(n)}
                className={`group flex cursor-default items-center gap-3 rounded-xl px-3 py-2 text-[12.5px] transition ${sel === path ? "bg-violet-500/20" : "hover:bg-white/[0.06]"}`}
              >
                <button
                  type="button"
                  aria-label={`${n.type === "dir" ? "Klasör" : "Dosya"}: ${n.name}`}
                  aria-pressed={sel === path}
                  onClick={() => setSel(path)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") { event.preventDefault(); openNode(n, true); }
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded text-left text-white/85"
                >
                  <span aria-hidden="true" className="w-5 shrink-0 text-center">{icon(n as never)}</span>
                  <span className="min-w-0 truncate">{n.name}</span>
                </button>
                <span className="shrink-0 text-[11px] text-white/30">{n.type === "dir" ? "<dizin>" : formatBytes((n.content ?? "").length)}</span>
                <span className="hidden shrink-0 text-[10.5px] text-white/25 sm:block">{new Date(n.modified).toLocaleDateString("tr-TR")}</span>
                <div className="file-actions flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                  <button onClick={(e) => { e.stopPropagation(); openNode(n as never); }} title="Aç" aria-label={`Aç: ${n.name}`} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-violet-500/40">
                    ⤢
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const nn = prompt("Yeni ad", n.name);
                      if (nn && renamePath(path, nn)) setSel(normalize(`${cwd}/${nn}`));
                    }}
                    title="Yeniden adlandır" aria-label={`Yeniden adlandır: ${n.name}`}
                    className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-amber-500/40"
                  >
                    ✎
                  </button>
                  {n.type === "file" && (
                    <button onClick={(e) => { e.stopPropagation(); download(path); }} title="İndir" aria-label={`İndir: ${n.name}`} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-sky-500/40">
                      ⤓
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); deletePath(path); setSel(null); }} title="Sil" aria-label={`Sil: ${n.name}`} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-red-500/50">
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {selNode && selNode.type === "file" && (
          <div className="shrink-0 border-t border-white/[0.07] bg-black/30 p-3">
            <div className="mb-2 flex items-center gap-2 text-[11px] text-white/45">
              <span className="text-white/70">{selNode.name}</span>
              <span>· {formatBytes((selNode.content ?? "").length)}</span>
              <span>· {new Date(selNode.modified).toLocaleString("tr-TR")}</span>
              <div className="ml-auto flex gap-1.5">
                <Btn size="sm" onClick={() => openApp("code", { path: sel, mode: "run" })}>
                  Kod Stüdyosu'nda aç
                </Btn>
                <Btn size="sm" onClick={() => openApp("writer", { path: sel })}>
                  Yazar'da aç
                </Btn>
              </div>
            </div>
            {isSvg && svgPreview ? (
              <div>
                <iframe title={`${selNode.name} SVG önizlemesi`} sandbox="" srcDoc={svgPreview} className="h-32 w-full rounded-lg border border-white/10 bg-black/50" />
                <p className="mt-1 text-[10.5px] text-white/50">SVG yalıtılmış resim olarak önizlenir. İndirilen SVG dosyaları başka programlarda aktif içerik barındırabilir.</p>
              </div>
            ) : <pre className="max-h-32 overflow-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-300">{(selNode.content ?? "").slice(0, 1200) || "(boş dosya)"}</pre>}
          </div>
        )}
      </div>
    </div>
  );
}
