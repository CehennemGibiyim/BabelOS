import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FolderOpen, HardDrive, LoaderCircle, Usb } from "lucide-react";
import { diskUsage, formatBytes, getNode, listDir, normalize, parentOf } from "../os/fs";
import { compareFileEntries, type FileSortMode } from "../os/fileSort";
import { isFavoriteFolder, resolveFavoriteFolders, toggleFavoriteFolder } from "../os/favoriteFolders";
import { pushRecentFile } from "../os/recentFiles";
import { settingsTextMatches } from "../os/settingsSearch";
import { getDriveInventory, operateDrive, type DriveInventory } from "../os/hostStorage";
import { installFromDiskPath } from "../os/packages";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { useCustom } from "../os/custom";
import type { WindowState } from "../os/types";
import { Btn } from "../ui/kit";

/** base64 → bayt dizisi (ana bilgisayar PDF'i Blob URL'e çevrilir). */
function base64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const bin = atob(data);
  const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function Files({ win }: { win: WindowState }) {
  const t = useT();
  const { fs, writePath, makeDir, deletePath, deletePaths, renamePath, openApp, runFile, notify, settings, setFsClipboard, pasteInto, fsClipboard, movePath, undoFs, trash, trashRestore, trashEmpty } = useOS();
  const initialPath = (win.props?.path as string) ?? "/home/babel";
  const [cwd, setCwdState] = useState<string>(initialPath);
  /** Gezgin tarzı geri/ileri gezinme geçmişi. */
  const [hist, setHist] = useState<string[]>([initialPath]);
  const [hi, setHi] = useState(0);
  const navigate = (path: string) => {
    setView("fs");
    if (path === hist[hi]) { setCwdState(path); return; }
    const next = [...hist.slice(0, hi + 1), path];
    setHist(next);
    setHi(next.length - 1);
    setCwdState(path);
  };
  const commitAddress = () => {
    const target = normalize(addressValue);
    if (getNode(fs, target)?.type !== "dir") {
      notify(t("files.address.invalid.t"), t("files.address.invalid.b", { path: target }), "⚠", "warn");
      return;
    }
    navigate(target);
    setSels([]);
    setAddressValue(target);
    setAddressEditing(false);
  };
  /** fs görünümü mü, çöp kutusu mu. */
  const [view, setView] = useState<"fs" | "trash">("fs");
  const [driveInventory, setDriveInventory] = useState<DriveInventory | null>(null);
  const [hostGrant, setHostGrant] = useState<{ token: string; name: string; relative: string } | null>(null);
  const [hostEntries, setHostEntries] = useState<{ name: string; type: string }[] | null>(null);
  const [hostPreview, setHostPreview] = useState<{ name: string; text: string } | null>(null);
  const [hostImage, setHostImage] = useState<{ name: string; url: string } | null>(null);
  const [hostPdf, setHostPdf] = useState<{ name: string; url: string } | null>(null);
  const [hostProperties, setHostProperties] = useState<{ name: string; type: string; size: number; modified: string; mode: number } | null>(null);
  const [hostTrash, setHostTrash] = useState<{ id: string; name: string; relative: string }[] | null>(null);
  const hostBridge = (window as Window & { babelNative?: { hostFiles?: { revoke: (token: string) => Promise<{ ok: boolean }>; choose: (initialPath?: string) => Promise<{ ok: boolean; token?: string; name?: string; cancelled?: boolean; error?: string }>; list: (token: string, relative: string) => Promise<{ ok: boolean; entries?: { name: string; type: string }[]; error?: string }>; readText: (token: string, relative: string) => Promise<{ ok: boolean; text?: string; error?: string }>; readImage: (token: string, relative: string) => Promise<{ ok: boolean; mime?: string; data?: string; error?: string }>; readPdf: (token: string, relative: string) => Promise<{ ok: boolean; mime?: string; data?: string; size?: number; error?: string }>; properties: (token: string, relative: string) => Promise<{ ok: boolean; type?: string; size?: number; modified?: string; mode?: number; error?: string }>; createDirectory: (token: string, parent: string, name: string) => Promise<{ ok: boolean; error?: string }>; rename: (token: string, relative: string, name: string) => Promise<{ ok: boolean; error?: string }>; copyFile: (token: string, relative: string, name: string) => Promise<{ ok: boolean; error?: string }>; move: (token: string, relative: string, destination: string) => Promise<{ ok: boolean; error?: string }>; trash: (token: string, relative: string) => Promise<{ ok: boolean; error?: string }>; listTrash: (token: string) => Promise<{ ok: boolean; entries?: { id: string; relative: string; name: string }[]; error?: string }>; emptyTrash: (token: string) => Promise<{ ok: boolean; error?: string }>; restore: (token: string, id: string) => Promise<{ ok: boolean; error?: string }> } } }).babelNative?.hostFiles;
  /** Önizleme, özellik ve çöp listesi açık klasöre aittir; başka klasörde gösterilmez. */
  const closeHostPdf = () => { if (hostPdf) URL.revokeObjectURL(hostPdf.url); setHostPdf(null); };
  const clearHostViews = () => { setHostPreview(null); setHostImage(null); setHostProperties(null); closeHostPdf(); };
  const closeHostFolder = () => {
    if (hostGrant) void hostBridge?.revoke(hostGrant.token);
    setHostGrant(null); setHostEntries(null); setHostTrash(null); clearHostViews();
  };
  const openHostFolder = async (initialPath?: string) => {
    if (!hostBridge) return;
    const picked = await hostBridge.choose(initialPath);
    if (!picked.ok || !picked.token) return;
    const result = await hostBridge.list(picked.token, "");
    if (!result.ok) {
      await hostBridge.revoke(picked.token);
      notify(t("files.host.openFailed"), result.error || "", "⚠", "warn");
      return;
    }
    if (hostGrant) await hostBridge.revoke(hostGrant.token);
    setHostTrash(null); clearHostViews();
    setHostGrant({ token: picked.token, name: picked.name || t("files.host.selected"), relative: "" });
    setHostEntries(result.entries || []);
  };
  /** Başlat aramasından gelen host hedefi: köprü varsa seçim penceresini o dizinde aç. */
  const hostSeed = typeof win.props?.hostPath === "string" ? win.props.hostPath : "";
  const hostSeedUsed = useRef(false);
  useEffect(() => {
    if (!hostSeedUsed.current && hostSeed && hostBridge) {
      hostSeedUsed.current = true;
      void openHostFolder(hostSeed);
    }
    // openHostFolder her render'da yeniden oluşur; tek sefer koruması ref'tedir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostSeed, hostBridge]);

  /* Son kullanılan klasörler (dock atlama listesi): sanal gezintiyi kaydet. */
  useEffect(() => {
    if (view !== "fs" || hostSeed) return;
    const s = useOS.getState();
    const next = pushRecentFile(s.settings.recentFiles, "files", cwd);
    if (next !== s.settings.recentFiles) s.patchSettings({ recentFiles: next });
  }, [cwd, view, hostSeed]);

  useEffect(() => {
    if (cwd !== "/" || view !== "fs") return;
    let cancelled = false;
    setDriveInventory(null);
    void getDriveInventory().then(result => { if (!cancelled) setDriveInventory(result); });
    return () => { cancelled = true; };
  }, [cwd, view]);
  const listHeading = useRef<HTMLDivElement>(null);
  const addressInput = useRef<HTMLInputElement>(null);
  const [addressEditing, setAddressEditing] = useState(false);
  const [addressValue, setAddressValue] = useState(initialPath);
  const [sels, setSels] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<FileSortMode>("nameAsc");
  const [fileQuery, setFileQuery] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const lastIdxRef = useRef<number | null>(null);
  const [dropDir, setDropDir] = useState<string | null>(null);
  /** Tek seçim türevi — alt panel ve tekil işlemler için. */
  const sel = sels.length === 1 ? sels[0] : null;
  /** Sağ tık menüsü: node=null ise boş alan menüsü. */
  const [ctx, setCtx] = useState<null | { x: number; y: number; node: { name: string; type: string } | null }>(null);
  /** Kenar çubuğu favorisi sağ tık menüsü (absolute yol ile). */
  const [favCtx, setFavCtx] = useState<null | { x: number; y: number; path: string }>(null);
  const favoriteFolders = useMemo(() => resolveFavoriteFolders(settings.favoriteFolders, fs), [settings.favoriteFolders, fs]);
  const [props, setProps] = useState<string | null>(null);
  const [creating, setCreating] = useState<null | "dir" | "file">(null);
  const [name, setName] = useState("");
  // Seçim yalnız görünen listeye aittir: klasör/görünüm değişince Delete görünmeyen öğeyi silmemeli.
  useEffect(() => { setSels([]); lastIdxRef.current = null; setFileQuery(""); }, [cwd, view]);
  const usage = useMemo(() => diskUsage(fs), [fs]);
  const items = useMemo(() => {
    const entries = [...listDir(fs, cwd)];
    entries.sort((a, b) => compareFileEntries(a, b, sortMode, settings.locale));
    return entries.filter((e) => settingsTextMatches(e.name, fileQuery));
  }, [fs, cwd, sortMode, settings.locale, fileQuery]);
  const selNode = sel && parentOf(sel) === normalize(cwd) ? getNode(fs, sel) : null;
  const isSvg = selNode?.type === "file" && selNode.name.toLowerCase().endsWith(".svg");
  const isImage = selNode?.type === "file" && (selNode.content ?? "").startsWith("data:image/");
  const isPdf = selNode?.type === "file" && selNode.name.toLowerCase().endsWith(".pdf") && (selNode.content ?? "").startsWith("data:application/pdf");
  let svgPreview: string | null = null;
  if (isSvg && selNode?.content) {
    try {
      const encoded = encodeURIComponent(selNode.content);
      // Untrusted markup stays inside an image in a sandboxed, restrictive frame.
      svgPreview = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>html,body{margin:0;height:100%;background:#080b13}body{display:grid;place-items:center}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img alt="${t("files.svgAlt")}" src="data:image/svg+xml;charset=utf-8,${encoded}"></body></html>`;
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

  /** Windows Gezgini seçim modeli: tık = tek, Ctrl = aç/kapa, Shift = aralık. */
  const selectAt = (e: React.MouseEvent, path: string, index: number) => {
    if (e.ctrlKey || e.metaKey) {
      setSels((prev) => (prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]));
      lastIdxRef.current = index;
    } else if (e.shiftKey && lastIdxRef.current !== null) {
      const a = Math.min(lastIdxRef.current, index);
      const b = Math.max(lastIdxRef.current, index);
      setSels(items.slice(a, b + 1).map((n) => normalize(`${cwd}/${n.name}`)));
    } else {
      setSels([path]);
      lastIdxRef.current = index;
    }
  };

  /** Sağ tık hedefi: çoklu seçimin üzerindeyse tüm seçim, değilse o öğe. */
  const ctxTargets = (path: string): string[] =>
    sels.length > 1 && sels.includes(path) ? sels : [path];

  const icon = (n: { type: string; name: string }) => {
    if (n.type === "dir") return "▸";
    const e = n.name.split(".").pop() ?? "";
    return e === "pdf" ? "📕" : ["md", "txt"].includes(e) ? "📄" : e === "js" ? "🟨" : e === "html" ? "🌐" : e === "json" ? "🧾" : e === "bapp" ? "📦" : e === "svg" ? "🖼" : "·";
  };

  const openNode = (n: { name: string; type: string }, keyboard = false) => {
    const path = normalize(`${cwd}/${n.name}`);
    if (n.type === "dir") {
      navigate(path);
      setSels([]);
      if (keyboard) requestAnimationFrame(() => listHeading.current?.focus());
      return;
    }
    const ext = path.split(".").pop()?.toLowerCase();
    if (ext === "bapp") {
      void installFromDiskPath(path).then(({ result, rejected }) => {
        if (!result.ok) notify(t("files.pkgFail.t"), result.error?.message ?? t("files.pkgFail.b"), "err");
        else if (rejected) notify(t("store.cancelled.t"), rejected, "warn");
      });
      return;
    }
    if (ext === "pdf") { setSels([path]); return; }
    if (ext === "html" || ext === "js") runFile(path);
    else openApp("code", { path });
  };

  const download = (path: string) => {
    const node = getNode(fs, path);
    if (!node || node.type !== "file") return;
    const content = node.content ?? "";
    const a = document.createElement("a");
    if (content.startsWith("data:image/") || content.startsWith("data:application/")) {
      // PNG gibi binary içerik data URL olarak saklanır — doğrudan indir.
      a.href = content;
    } else {
      const mime = node.name.toLowerCase().endsWith(".svg") ? "image/svg+xml;charset=utf-8" : "text/plain;charset=utf-8";
      a.href = URL.createObjectURL(new Blob([content], { type: mime }));
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }
    a.download = node.name;
    a.click();
  };

  /* Klavye kısayolları — Windows Gezgini: Ctrl+C/X/V/Z, F2, Delete.
     Yazı alanındayken (input/textarea) devre dışı. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Yalnız öndeki pencere yanıt verir; arka plandaki Gezgin dosya silmemeli.
      const os = useOS.getState();
      const front = os.windows.filter((w) => !w.minimized && (w.workspace ?? 1) === os.activeWorkspace).sort((a, b) => b.z - a.z)[0];
      if (front?.id !== win.id) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if ((mod && key === "l") || (e.altKey && key === "d")) {
        e.preventDefault();
        setAddressValue(cwd);
        setAddressEditing(true);
        requestAnimationFrame(() => { addressInput.current?.focus(); addressInput.current?.select(); });
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable || view !== "fs") return;
      if (mod && key === "c" && sels.length) {
        e.preventDefault();
        setFsClipboard({ paths: sels, cut: false });
        notify(t("files.copied", { n: sels.length }), "", "📋", "ok");
      } else if (mod && key === "x" && sels.length) {
        e.preventDefault();
        setFsClipboard({ paths: sels, cut: true });
        notify(t("files.cutted", { n: sels.length }), "", "✂️", "ok");
      } else if (mod && key === "v") {
        e.preventDefault();
        if (fsClipboard) pasteInto(cwd);
      } else if (mod && key === "z") {
        e.preventDefault();
        if (undoFs()) notify(t("files.undone"), "", "↩️", "ok");
      } else if (e.key === "F2" && sel) {
        e.preventDefault();
        const nn = prompt(t("files.newName"), sel.split("/").pop() ?? "");
        if (nn && renamePath(sel, nn)) setSels([normalize(`${parentOf(sel)}/${nn}`)]);
      } else if (e.key === "Delete" && sels.length) {
        e.preventDefault();
        deletePaths(sels);
        setSels([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sels, sel, cwd, view, fsClipboard, win.id]);


  return (
    <div className="flex h-full">
      {/* yan panel */}
      <div className="hidden w-52 shrink-0 flex-col gap-1 border-r border-white/[0.07] bg-black/25 p-3 sm:flex">
        <div className="mb-2 text-[10px] uppercase tracking-widest text-white/30">babel-vfs</div>
        {[
          { label: t("files.nav.computer"), path: "/" },
          { label: t("files.nav.home"), path: "/home/babel" },
          { label: t("files.nav.docs"), path: "/home/babel/Belgeler" },
          { label: t("files.nav.projects"), path: "/home/babel/Projeler" },
          { label: t("files.nav.images"), path: "/home/babel/Gorseller" },
          { label: t("files.nav.factory"), path: "/apps" },
          { label: t("files.nav.system"), path: "/etc" },
          { label: t("files.nav.logs"), path: "/var/log" },
        ].map((s) => (
          <button
            key={s.path}
            onClick={() => navigate(s.path)}
            className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition ${cwd === s.path ? "bg-violet-500/25 text-white" : "text-white/55 hover:bg-white/[0.07]"}`}
          >
            {s.label}
          </button>
        ))}
        {favoriteFolders.length > 0 && (
          <>
            <div className="mb-1 mt-3 text-[10px] uppercase tracking-widest text-white/30">{t("files.nav.favorites")}</div>
            {favoriteFolders.map((fav) => (
              <button
                key={fav.path}
                data-favorite-folder={fav.path}
                onClick={() => navigate(fav.path)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setFavCtx({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 120), path: fav.path });
                }}
                className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition ${cwd === fav.path ? "bg-violet-500/25 text-white" : "text-white/55 hover:bg-white/[0.07]"}`}
              >
                {fav.name}
              </button>
            ))}
          </>
        )}
        <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[11px] text-white/45">
          <div className="text-white/70">{t("files.count", { count: usage.files })}</div>
          <div>{t("files.dirs", { dirs: usage.dirs, bytes: formatBytes(usage.bytes) })}</div>
          <div className="mt-1 text-white/25">{t("files.persistent")}</div>
        </div>
      </div>

      {/* ana liste */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-1.5 border-b border-white/[0.07] px-3 py-2">
          <button aria-label={t("files.back")} disabled={hi === 0} onClick={() => { setHi((i) => i - 1); setCwdState(hist[hi - 1]); }}
            className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15 disabled:cursor-default disabled:opacity-35">
            ←
          </button>
          <button aria-label={t("files.fwd")} disabled={hi >= hist.length - 1} onClick={() => { setHi((i) => i + 1); setCwdState(hist[hi + 1]); }}
            className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15 disabled:cursor-default disabled:opacity-35">
            →
          </button>
          <button onClick={() => navigate(parentOf(cwd))} className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15">
            {t("files.up")}
          </button>
          <button aria-label={t("files.home")} onClick={() => navigate("/home/babel")} className="rounded-md bg-white/[0.07] px-2 py-1 text-[11px] text-white/60 hover:bg-white/15">
            ∿
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-[11.5px] text-white/45">
            {addressEditing ? (
              <input ref={addressInput} autoFocus value={addressValue} aria-label={t("files.address")}
                onChange={e => setAddressValue(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") { e.preventDefault(); commitAddress(); }
                  else if (e.key === "Escape") { setAddressEditing(false); setAddressValue(cwd); }
                }}
                className="min-w-0 flex-1 rounded-md border border-violet-300/40 bg-black/40 px-2 py-1 text-white outline-none focus:ring-2 focus:ring-violet-400/40" />
            ) : <>
              <button onClick={() => navigate("/")} className="hover:text-white/80">vfs://</button>
              {crumbs.map((c) => (
                <span key={c.path} className="flex items-center gap-1">
                  <button onClick={() => navigate(c.path)} className="whitespace-nowrap hover:text-white/80">
                    {c.label}
                  </button>
                  <span className="text-white/20">/</span>
                </span>
              ))}
              <button aria-label={t("files.address.edit")} title={t("files.address.edit")} onClick={() => { setAddressValue(cwd); setAddressEditing(true); }}
                className="ms-auto shrink-0 rounded-md px-1.5 py-1 text-white/45 hover:bg-white/10 hover:text-white">⌕</button>
            </>}
          </div>
          <input data-file-search type="search" value={fileQuery} onChange={e => setFileQuery(e.target.value)}
            placeholder={t("files.search")} aria-label={t("files.search")}
            className="w-28 shrink-0 rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[11px] text-white/85 placeholder:text-white/35 focus:border-white/25 focus:outline-none" />
          <select aria-label={t("files.sortBy")} value={sortMode} onChange={e => setSortMode(e.target.value as typeof sortMode)}
            className="max-w-28 rounded-md border border-white/10 bg-slate-900 px-2 py-1 text-[10.5px] text-white/70 focus:outline-none focus:ring-2 focus:ring-violet-400/50">
            <option value="nameAsc">{t("files.sort.nameAsc")}</option>
            <option value="nameDesc">{t("files.sort.nameDesc")}</option>
            <option value="type">{t("files.sort.type")}</option>
            <option value="modified">{t("files.sort.modified")}</option>
            <option value="size">{t("files.sort.size")}</option>
          </select>
          <button type="button" aria-label={t(viewMode === "list" ? "files.view.grid" : "files.view.list")} title={t(viewMode === "list" ? "files.view.grid" : "files.view.list")}
            onClick={() => setViewMode(mode => mode === "list" ? "grid" : "list")}
            className="rounded-md bg-white/[0.07] px-2 py-1 text-[12px] text-white/65 hover:bg-white/15">{viewMode === "list" ? "▦" : "☷"}</button>
          {hostBridge && <Btn size="sm" onClick={() => void openHostFolder()}><FolderOpen size={13} />{t("files.host.open")}</Btn>}
          <Btn size="sm" variant={view === "trash" ? "primary" : undefined} aria-pressed={view === "trash"}
            onClick={() => setView((v) => (v === "fs" ? "trash" : "fs"))}>
            {t("files.trash")}
          </Btn>
          <Btn size="sm" onClick={() => { setCreating("dir"); setName(""); }}>
            {t("files.newDir")}
          </Btn>
          <Btn size="sm" onClick={() => { setCreating("file"); setName(""); }}>
            {t("files.newFile")}
          </Btn>
        </div>

        {hostGrant && <section className="mx-3 mb-2 rounded-lg border border-sky-300/20 bg-sky-400/[0.04] p-2" aria-label={t("files.host.aria")} data-host-folder>
          <div className="flex items-center justify-between text-xs"><strong>{hostGrant.name}{hostGrant.relative ? ` / ${hostGrant.relative}` : ""}</strong><span className="flex gap-3"><button onClick={async () => { const name = prompt(t("files.host.newDir")); if (!name || !hostBridge || !hostGrant) return; const result = await hostBridge.createDirectory(hostGrant.token, hostGrant.relative, name); if (result.ok) { const listing = await hostBridge.list(hostGrant.token, hostGrant.relative); if (listing.ok) setHostEntries(listing.entries || []); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }} className="text-sky-200">{t("files.host.newDir")}</button><button onClick={async () => { if (!hostBridge || !hostGrant) return; const result = await hostBridge.listTrash(hostGrant.token); if (result.ok) setHostTrash(result.entries || []); }} className="text-sky-200">{t("files.host.trash")}</button>{hostGrant.relative && <button onClick={async () => { if (!hostBridge) return; const parent = hostGrant.relative.split("/").slice(0, -1).join("/"); const result = await hostBridge.list(hostGrant.token, parent); if (result.ok) { setHostGrant({ ...hostGrant, relative: parent }); setHostEntries(result.entries || []); clearHostViews(); } }} className="text-sky-200">{t("files.host.up")}</button>}<button onClick={closeHostFolder} className="text-white/60">{t("files.host.close")}</button></span></div>
          <p className="my-1 text-[10px] text-white/45">{t("files.host.hint")}</p>
          {hostTrash && <div className="my-2 rounded bg-black/30 p-2"><div className="mb-1 flex justify-between text-xs"><strong>{t("files.host.recycleTitle")}</strong><span className="flex gap-2"><button onClick={async () => { if (!hostBridge || !hostGrant || !confirm(t("files.host.emptyConfirm"))) return; const result = await hostBridge.emptyTrash(hostGrant.token); const current = await hostBridge.listTrash(hostGrant.token); setHostTrash(current.entries || []); if (!result.ok) notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }} disabled={hostTrash.length === 0}>{t("files.host.empty")}</button><button onClick={() => setHostTrash(null)}>×</button></span></div>{hostTrash.map(item => <div key={item.id} className="flex justify-between text-xs"><span>{item.name}</span><button onClick={async () => { if (!hostBridge || !hostGrant) return; const result = await hostBridge.restore(hostGrant.token, item.id); if (result.ok) { const [trash, listing] = await Promise.all([hostBridge.listTrash(hostGrant.token), hostBridge.list(hostGrant.token, hostGrant.relative)]); setHostTrash(trash.entries || []); if (listing.ok) setHostEntries(listing.entries || []); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.restore")}</button></div>)}</div>}
          {hostProperties && <div className="my-2 rounded bg-black/30 p-2 text-xs"><div className="flex justify-between"><strong>{hostProperties.name}</strong><button onClick={() => setHostProperties(null)}>×</button></div><div>{t("files.host.itemType")}: {hostProperties.type} · {t("files.host.size")}: {hostProperties.size.toLocaleString()} B</div><div>{t("files.host.modified")}: {hostProperties.modified}</div><div>{t("files.host.permissions")}: {hostProperties.mode.toString(8)}</div></div>}
          {hostImage && <div className="my-2 rounded bg-black/30 p-2"><div className="mb-1 flex justify-between text-xs"><strong>{hostImage.name}</strong><button onClick={() => setHostImage(null)}>×</button></div><img src={hostImage.url} alt={hostImage.name} className="max-h-52 max-w-full object-contain" /></div>}
          {hostPdf && <div className="my-2 rounded bg-black/30 p-2" data-host-pdf><div className="mb-1 flex justify-between text-xs"><strong>{hostPdf.name}</strong><button onClick={() => closeHostPdf()}>×</button></div><embed src={hostPdf.url} type="application/pdf" title={t("files.pdfTitle", { name: hostPdf.name })} className="h-96 w-full rounded bg-white" /><p className="mt-1 text-[10.5px] text-white/50">{t("files.pdfNote")}</p></div>}
          {hostPreview && <div className="my-2 rounded bg-black/30 p-2"><div className="mb-1 flex justify-between text-xs"><strong>{hostPreview.name}</strong><button onClick={() => setHostPreview(null)}>×</button></div><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px] text-white/75">{hostPreview.text}</pre></div>}
          <div className="max-h-40 overflow-auto">{hostEntries?.map(entry => <div key={entry.name} className="flex items-center"><button className="min-w-0 flex-1 truncate px-2 py-1 text-left text-xs hover:bg-white/10" onClick={async () => {
            if (!hostBridge || !hostGrant) return;
            const relative = [hostGrant.relative, entry.name].filter(Boolean).join("/");
            if (entry.type === "dir") {
              const result = await hostBridge.list(hostGrant.token, relative);
              if (result.ok) { setHostGrant({ ...hostGrant, relative }); setHostEntries(result.entries || []); clearHostViews(); }
              else notify(t("files.host.openFailed"), result.error || "", "⚠", "warn");
            } else if (entry.type === "file") {
              if (/\.pdf$/i.test(entry.name)) {
                const result = await hostBridge.readPdf(hostGrant.token, relative);
                if (result.ok && result.data) {
                  closeHostPdf();
                  const url = URL.createObjectURL(new Blob([base64ToBytes(result.data)], { type: "application/pdf" }));
                  setHostPdf({ name: entry.name, url }); setHostPreview(null); setHostImage(null);
                }
                else notify(t("files.host.noPreview"), result.error || "", "⚠", "warn");
              } else if (/\.(png|jpe?g|gif|webp)$/i.test(entry.name)) {
                const result = await hostBridge.readImage(hostGrant.token, relative);
                if (result.ok && result.mime && result.data) { setHostImage({ name: entry.name, url: `data:${result.mime};base64,${result.data}` }); setHostPreview(null); closeHostPdf(); }
                else notify(t("files.host.noPreview"), result.error || "", "⚠", "warn");
              } else {
                const result = await hostBridge.readText(hostGrant.token, relative);
                if (result.ok) { setHostPreview({ name: entry.name, text: result.text || "" }); setHostImage(null); closeHostPdf(); }
                else notify(t("files.host.noPreview"), result.error || "", "⚠", "warn");
              }
            }
          }}>{entry.type === "dir" ? "📁" : "📄"} {entry.name}</button><button className="px-2 text-[10px] text-white/55 hover:text-white" onClick={async () => { const next = prompt(t("files.host.renamePrompt"), entry.name); if (!next || !hostBridge || !hostGrant) return; const relative = [hostGrant.relative, entry.name].filter(Boolean).join("/"); const result = await hostBridge.rename(hostGrant.token, relative, next); if (result.ok) { const listing = await hostBridge.list(hostGrant.token, hostGrant.relative); if (listing.ok) setHostEntries(listing.entries || []); clearHostViews(); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.rename")}</button><button className="px-2 text-[10px] text-white/55 hover:text-white" onClick={async () => { if (!hostBridge || !hostGrant) return; const relative = [hostGrant.relative, entry.name].filter(Boolean).join("/"); const result = await hostBridge.properties(hostGrant.token, relative); if (result.ok) setHostProperties({ name: entry.name, type: result.type || "other", size: result.size || 0, modified: result.modified || "", mode: result.mode || 0 }); else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.properties")}</button>{entry.type === "file" && <button className="px-2 text-[10px] text-white/55 hover:text-white" onClick={async () => { if (!hostBridge || !hostGrant) return; const copyName = prompt(t("files.host.copyPrompt"), t("files.host.copyName", { name: entry.name })); if (!copyName) return; const rel = [hostGrant.relative, entry.name].filter(Boolean).join("/"); const result = await hostBridge.copyFile(hostGrant.token, rel, copyName); if (result.ok) { const listing = await hostBridge.list(hostGrant.token, hostGrant.relative); if (listing.ok) setHostEntries(listing.entries || []); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.copy")}</button>}<button className="px-2 text-[10px] text-white/55 hover:text-white" onClick={async () => { if (!hostBridge || !hostGrant) return; const destination = prompt(t("files.host.movePrompt"), hostGrant.relative); if (destination === null) return; const rel = [hostGrant.relative, entry.name].filter(Boolean).join("/"); const result = await hostBridge.move(hostGrant.token, rel, destination); if (result.ok) { const listing = await hostBridge.list(hostGrant.token, hostGrant.relative); if (listing.ok) setHostEntries(listing.entries || []); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.move")}</button><button className="px-2 text-[10px] text-rose-300/70 hover:text-rose-200" onClick={async () => { if (!hostBridge || !hostGrant || !confirm(t("files.host.deleteConfirm", { name: entry.name }))) return; const rel = [hostGrant.relative, entry.name].filter(Boolean).join("/"); const result = await hostBridge.trash(hostGrant.token, rel); if (result.ok) { const [listing, trash] = await Promise.all([hostBridge.list(hostGrant.token, hostGrant.relative), hostBridge.listTrash(hostGrant.token)]); if (listing.ok) setHostEntries(listing.entries || []); if (trash.ok) setHostTrash(trash.entries || []); } else notify(t("files.host.failed"), result.error || "", "⚠", "warn"); }}>{t("files.host.delete")}</button></div>)}</div>
        </section>}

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
                if (ok) { setCreating(null); notify(t("files.created.t"), p, "🗂", "ok"); }
              }}
              placeholder={creating === "dir" ? t("files.dirName.ph") : t("files.fileName.ph")}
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
              {t("files.create")}
            </Btn>
            <Btn size="sm" onClick={() => setCreating(null)}>
              ✕
            </Btn>
          </div>
        )}

        <div
          className="min-h-0 flex-1 overflow-y-auto p-2"
          onContextMenu={(e) => {
            e.preventDefault();
            setCtx({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 220), node: null });
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("text/plain")) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const srcPath = e.dataTransfer.getData("text/plain");
            if (srcPath && parentOf(srcPath) !== normalize(cwd)) movePath(srcPath, cwd);
          }}
        >
          {cwd === "/" && view === "fs" && <section aria-label={t("files.nav.computer")} className="mx-2 mb-4 rounded-xl border border-white/10 bg-white/[0.035] p-4">
            <div className="mb-1 flex items-center gap-2 text-[15px] font-semibold text-white/90"><HardDrive size={18} />{t("files.nav.computer")}</div>
            <div className="mb-3 text-[11px] text-white/45">{t("files.drives.hint")}</div>
            {driveInventory === null ? <div className="flex items-center gap-2 py-3 text-[12px] text-white/50"><LoaderCircle size={15} className="animate-spin" />{t("files.drives.loading")}</div> : <>
              {driveInventory.source === "demo" && <div role="status" className="mb-3 flex items-center gap-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-2 text-[11px] text-amber-100/80"><AlertTriangle size={14} />{t("files.drives.demo")}</div>}
              {driveInventory.source === "unavailable" && <div role="status" className="mb-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-2 text-[11px] text-amber-100/80">{t("files.drives.unavailable", { error: driveInventory.error || "" })}</div>}
              {driveInventory.source !== "unavailable" && !driveInventory.devices.length && <div className="py-3 text-[12px] text-white/50">{t("files.drives.empty")}</div>}
              {driveInventory.devices.length > 0 && <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{driveInventory.devices.map((drive, index) => {
                const capacity = drive.size && drive.size > 0 ? drive.size : null;
                const measured = drive.used !== null && drive.available !== null ? drive.used + drive.available : 0;
                const percent = measured > 0 ? Math.min(100, Math.round(drive.used! / measured * 100)) : 0;
                return <article key={`${drive.path}-${index}`} className="min-w-0 rounded-lg border border-white/10 bg-black/15 p-3" data-drive-type={drive.type}>
                  <div className="flex items-start gap-2">
                    {drive.removable ? <Usb size={20} className="mt-0.5 shrink-0 text-sky-300" /> : <HardDrive size={20} className="mt-0.5 shrink-0 text-sky-300" />}
                    <div className="min-w-0 flex-1"><div className="truncate text-[12px] font-semibold text-white/85">{drive.path} · {drive.label || drive.name}</div>
                      <div className="mt-1 break-all text-[10.5px] text-white/45">{drive.model || drive.name} · {drive.filesystem || t("files.drives.unknownFs")}</div>
                      <div className="mt-1 break-all text-[10px] text-white/35">{drive.mountpoints.length ? drive.mountpoints.join(", ") : t("files.drives.notMounted")}</div>
                    </div>
                  </div>
                  {capacity !== null && <>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky-400" style={{ width: `${percent}%` }} /></div>
                    <div className="mt-1 flex justify-between gap-2 text-[10px] text-white/45"><span>{measured > 0 ? `${formatBytes(drive.available!)} ${t("files.drives.free")}` : t("files.drives.capacity")}</span><span>{formatBytes(capacity)}</span></div>
                  </>}
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-white/35"><span>{drive.readOnly ? t("files.drives.readOnly") : t("files.drives.online")}</span>{driveInventory.source === "host" && drive.type === "part" && (drive.mountpoints.length === 0 || drive.mountpoints.every((m) => m.startsWith("/run/media/") || m.startsWith("/media/"))) && <Btn size="sm" onClick={async () => {
                    const mounted = drive.mountpoints.length > 0;
                    const action = mounted ? "unmount" : "mount";
                    if (!confirm(t(mounted ? "files.drives.unmountConfirm" : "files.drives.mountConfirm", { device: drive.path }))) return;
                    const result = await operateDrive(action, drive.path);
                    if (!result.ok) notify(t("files.drives.operationFailed"), result.error || "", "⚠", "warn");
                    else { notify(t(mounted ? "files.drives.unmounted" : "files.drives.mounted"), result.mountpoint || drive.path, "💽", "ok"); setDriveInventory(await getDriveInventory()); if (action === "mount" && result.mountpoint) await openHostFolder(result.mountpoint); }
                  }}>{drive.mountpoints.length > 0 ? t("files.drives.unmount") : t("files.drives.mount")}</Btn>}</div>
                </article>;
              })}</div>}
            </>}
          </section>}
          <div ref={listHeading} tabIndex={-1} className="file-list-heading px-3 py-1 text-[11px] text-white/50" aria-label={t("files.folderAria", { path: normalize(cwd) })}>
            {view === "trash" ? t("files.trash.hint") : t("files.hint")}
          </div>
          {view === "fs" && !items.length && <div className="p-6 text-center text-[12px] text-white/30">{fileQuery.trim() ? t("files.noMatch") : t("files.empty")}</div>}
          {view === "fs" && <div className={viewMode === "grid" ? "file-grid" : "space-y-0"} data-file-view={viewMode}>{items.map((n, idx) => {
            const path = normalize(`${cwd}/${n.name}`);
            return (
              <div
                key={n.name}
                data-file-row={n.name}
                onClick={(e) => selectAt(e, path, idx)}
                onDoubleClick={() => openNode(n)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!sels.includes(path)) setSels([path]);
                  setCtx({ x: Math.min(e.clientX, window.innerWidth - 230), y: Math.min(e.clientY, window.innerHeight - 320), node: { name: n.name, type: n.type } });
                }}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", path);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (n.type === "dir" && e.dataTransfer.types.includes("text/plain")) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDropDir(path);
                  }
                }}
                onDragLeave={() => setDropDir((d) => (d === path ? null : d))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropDir(null);
                  const srcPath = e.dataTransfer.getData("text/plain");
                  if (srcPath && n.type === "dir" && srcPath !== path) movePath(srcPath, path);
                }}
                className={`group cursor-default rounded-xl text-[12.5px] transition ${viewMode === "grid" ? "flex min-h-28 flex-col items-start gap-2 p-3" : "flex items-center gap-3 px-3 py-2"} ${sels.includes(path) ? "bg-violet-500/20" : "hover:bg-white/[0.06]"} ${dropDir === path ? "ring-2 ring-violet-400/70" : ""}`}
              >
                <button
                  type="button"
                  aria-label={`${n.type === "dir" ? t("files.kind.dir") : t("files.kind.file")}: ${n.name}`}
                  aria-pressed={sels.includes(path)}
                  onClick={(e) => { e.stopPropagation(); selectAt(e, path, idx); }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") { event.preventDefault(); openNode(n, true); }
                  }}
                  className={`flex min-w-0 flex-1 items-center gap-3 rounded text-left text-white/85 ${viewMode === "grid" ? "w-full" : ""}`}
                >
                  <span aria-hidden="true" className="w-5 shrink-0 text-center">{icon(n as never)}</span>
                  <span className="min-w-0 truncate">{n.name}</span>
                </button>
                <span className="shrink-0 text-[11px] text-white/30">{n.type === "dir" ? t("files.dirTag") : formatBytes((n.content ?? "").length)}</span>
                <span className="hidden shrink-0 text-[10.5px] text-white/25 sm:block">{new Date(n.modified).toLocaleDateString(settings.locale)}</span>
                <div className="file-actions flex shrink-0 gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                  <button onClick={(e) => { e.stopPropagation(); openNode(n as never); }} title={t("files.open")} aria-label={t("files.openAria", { name: n.name })} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-violet-500/40">
                    ⤢
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const nn = prompt(t("files.newName"), n.name);
                      if (nn && renamePath(path, nn)) setSels([normalize(`${cwd}/${nn}`)]);
                    }}
                    title={t("files.rename")} aria-label={t("files.renameAria", { name: n.name })}
                    className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-amber-500/40"
                  >
                    ✎
                  </button>
                  {n.type === "file" && (
                    <button onClick={(e) => { e.stopPropagation(); download(path); }} title={t("files.download")} aria-label={t("files.downloadAria", { name: n.name })} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-sky-500/40">
                      ⤓
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); deletePath(path); setSels([]); }} title={t("files.delete")} aria-label={t("files.deleteAria", { name: n.name })} className="rounded bg-white/10 px-1.5 text-[11px] hover:bg-red-500/50">
                    ✕
                  </button>
                </div>
              </div>
            );
          })}</div>}
          {view === "fs" && sels.length > 1 && (
            <div className="mt-1 flex items-center gap-3 rounded-xl border border-violet-400/25 bg-violet-500/15 px-3 py-2 text-[11.5px]" data-selection-bar>
              <span className="text-violet-100">{t("files.selected", { n: sels.length })}</span>
              <button className="rounded bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => { setFsClipboard({ paths: sels, cut: false }); notify(t("files.copied", { n: sels.length }), "", "📋", "ok"); }}>
                {t("files.copy")}
              </button>
              <button className="rounded bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => { setFsClipboard({ paths: sels, cut: true }); notify(t("files.cutted", { n: sels.length }), "", "✂️", "ok"); }}>
                {t("files.cut")}
              </button>
              <button className="rounded bg-red-500/25 px-2 py-1 hover:bg-red-500/40" onClick={() => { deletePaths(sels); setSels([]); }}>
                {t("files.delete")}
              </button>
              <button className="ml-auto rounded bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => setSels([])}>
                {t("files.clearSel")}
              </button>
            </div>
          )}

          {view === "trash" && (
            <div data-trash-list>
              {!trash.length && (
                <div className="p-6 text-center text-[12px] text-white/30">{t("files.trash.empty")}</div>
              )}
              {trash.map((item) => (
                <div key={item.id} data-trash-row className="flex items-center gap-3 rounded-xl px-3 py-2 text-[12.5px] hover:bg-white/[0.06]">
                  <span aria-hidden className="text-[16px]">{item.node.type === "dir" ? "📁" : "📄"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-white/90">{item.node.name}</div>
                    <div className="truncate text-[10.5px] text-white/40">
                      {t("files.trash.origin", { path: item.origin })} · {new Date(item.at).toLocaleString(settings.locale)}
                    </div>
                  </div>
                  <Btn size="sm" onClick={() => {
                    if (trashRestore(item.id)) notify(t("files.trash.restored"), item.node.name, "↩️", "ok");
                  }}>{t("files.trash.restore")}</Btn>
                </div>
              ))}
              {trash.length > 0 && (
                <div className="px-3 py-2">
                  <Btn size="sm" onClick={() => { trashEmpty(); notify(t("files.trash.purged"), "", "🗑", "warn"); }}>
                    {t("files.trash.purge")}
                  </Btn>
                </div>
              )}
            </div>
          )}
        </div>

        {selNode && selNode.type === "file" && (
          <div className="shrink-0 border-t border-white/[0.07] bg-black/30 p-3">
            <div className="mb-2 flex items-center gap-2 text-[11px] text-white/45">
              <span className="text-white/70">{selNode.name}</span>
              <span>· {formatBytes((selNode.content ?? "").length)}</span>
              <span>· {new Date(selNode.modified).toLocaleString(settings.locale)}</span>
              <div className="ml-auto flex gap-1.5">
                {selNode.name.toLowerCase().endsWith(".html") && (
                  <Btn
                    size="sm"
                    onClick={() => {
                      const content = selNode.content ?? "";
                      const fileName = selNode.name.replace(/\.html?$/i, "");
                      const slug = fileName.toLocaleLowerCase("tr").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "uygulama";
                      const id = `my-${slug}`;
                      const existing = useCustom.getState().apps.find((a) => a.id === id);
                      useCustom.getState().install({
                        id,
                        name: fileName,
                        icon: existing?.icon ?? "🧩",
                        html: content,
                        desc: existing?.desc ?? t("files.installApp.desc"),
                        createdAt: existing?.createdAt ?? Date.now(),
                        provider: "dosyalar",
                        shortcut: true,
                      });
                      notify(t("files.installApp.ok", { name: fileName }), id, "🚀", "ok");
                    }}
                  >
                    {t("files.installApp")}
                  </Btn>
                )}
                <Btn size="sm" onClick={() => openApp("code", { path: sel, mode: "run" })}>
                  {t("files.openCode")}
                </Btn>
                <Btn size="sm" onClick={() => openApp("writer", { path: sel })}>
                  {t("files.openWriter")}
                </Btn>
              </div>
            </div>
            {isPdf ? (
              <div>
                <embed src={selNode.content} type="application/pdf" title={t("files.pdfTitle", { name: selNode.name })} className="h-72 w-full rounded-lg border border-white/10 bg-white" data-pdf-preview />
                <p className="mt-1 text-[10.5px] text-white/50">{t("files.pdfNote")}</p>
              </div>
            ) : isImage ? (
              <div>
                <img src={selNode.content} alt={selNode.name} className="max-h-40 rounded-lg border border-white/10 bg-black/50" />
              </div>
            ) : isSvg && svgPreview ? (
              <div>
                <iframe title={t("files.svgTitle", { name: selNode.name })} sandbox="" srcDoc={svgPreview} className="h-32 w-full rounded-lg border border-white/10 bg-black/50" />
                <p className="mt-1 text-[10.5px] text-white/50">{t("files.svgNote")}</p>
              </div>
            ) : <pre className="max-h-32 overflow-auto rounded-lg bg-black/50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-300">{(selNode.content ?? "").slice(0, 1200) || t("files.emptyFile")}</pre>}
          </div>
        )}
      </div>

      {/* Sağ tık menüsü — Windows Gezgini gibi: öğe veya boş alan */}
      {ctx && (
        <div className="menu-dismiss" onClick={() => setCtx(null)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setCtx(null); }}>
          <div className="tray-popup context-popup" style={{ left: ctx.x, top: ctx.y }} onClick={(e) => e.stopPropagation()} role="menu" aria-label={t("files.ctx.aria")}>
            {ctx.node ? (() => {
              const target = normalize(`${cwd}/${ctx.node!.name}`);
              const targets = ctxTargets(target);
              return (
              <>
                <button className="menu-option" role="menuitem" onClick={() => { const node = ctx.node!; setCtx(null); openNode(node as never); }}>{t("files.open")}</button>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); setFsClipboard({ paths: targets, cut: false }); notify(t("files.copied", { n: targets.length }), "", "📋", "ok"); }}>{t("files.copy")}</button>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); setFsClipboard({ paths: targets, cut: true }); notify(t("files.cutted", { n: targets.length }), "", "✂️", "ok"); }}>{t("files.cut")}</button>
                <button className="menu-option" role="menuitem" data-files-copy-path onClick={() => {
                  setCtx(null);
                  const fail = () => notify(t("files.pathCopyFail.t"), t("files.pathCopyFail.b"), "⚠", "err");
                  if (!navigator.clipboard?.writeText) { fail(); return; }
                  void navigator.clipboard.writeText(targets.join("\n")).then(
                    () => notify(t("files.pathCopied", { n: targets.length }), "", "📋", "ok"),
                    fail,
                  );
                }}>{t("files.copyPath")}</button>
                {ctx.node.type === "dir" && fsClipboard && (
                  <button className="menu-option" role="menuitem" onClick={() => { const p = normalize(`${cwd}/${ctx.node!.name}`); setCtx(null); pasteInto(p); }}>{t("files.paste")}</button>
                )}
                {ctx.node.type === "dir" && (
                  <button className="menu-option" role="menuitem" data-toggle-favorite onClick={() => {
                    const p = normalize(`${cwd}/${ctx.node!.name}`);
                    setCtx(null);
                    useOS.getState().patchSettings({ favoriteFolders: toggleFavoriteFolder(settings.favoriteFolders, p) });
                  }}>{isFavoriteFolder(settings.favoriteFolders, normalize(`${cwd}/${ctx.node!.name}`)) ? t("files.ctx.removeFavorite") : t("files.ctx.addFavorite")}</button>
                )}
                <hr />
                <button className="menu-option" role="menuitem" onClick={() => {
                  const node = ctx.node!;
                  setCtx(null);
                  const nn = prompt(t("files.newName"), node.name);
                  if (nn && renamePath(normalize(`${cwd}/${node.name}`), nn)) setSels([normalize(`${cwd}/${nn}`)]);
                }}>{t("files.rename")}</button>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); deletePaths(targets); setSels([]); }}>{t("files.delete")}</button>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); setProps(target); }}>{t("files.props")}</button>
              </>
              );
            })() : (
              <>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); setCreating("dir"); setName(""); }}>{t("files.newDir")}</button>
                <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); setCreating("file"); setName(""); }}>{t("files.newFile")}</button>
                {fsClipboard && (
                  <button className="menu-option" role="menuitem" onClick={() => { setCtx(null); pasteInto(cwd); }}>{t("files.paste")}</button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Kenar çubuğu favorisi sağ tık menüsü */}
      {favCtx && (
        <div className="menu-dismiss" onClick={() => setFavCtx(null)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setFavCtx(null); }}>
          <div className="tray-popup context-popup" style={{ left: favCtx.x, top: favCtx.y }} onClick={(e) => e.stopPropagation()} role="menu" aria-label={t("files.ctx.aria")}>
            <button className="menu-option" role="menuitem" data-remove-favorite onClick={() => {
              const p = favCtx.path;
              setFavCtx(null);
              useOS.getState().patchSettings({ favoriteFolders: toggleFavoriteFolder(settings.favoriteFolders, p) });
            }}>{t("files.ctx.removeFavorite")}</button>
          </div>
        </div>
      )}

      {/* Özellikler — seçili öğenin künyesi */}
      {props && (() => {
        const node = getNode(fs, props);
        if (!node) { setProps(null); return null; }
        const rows: [string, string][] = [
          [t("files.prop.name"), node.name],
          [t("files.prop.kind"), node.type === "dir" ? t("files.kind.dir") : t("files.kind.file")],
          [t("files.prop.size"), node.type === "dir" ? t("files.dirTag") : formatBytes((node.content ?? "").length)],
          [t("files.prop.path"), props],
          [t("files.prop.modified"), new Date(node.modified).toLocaleString(settings.locale)],
        ];
        return (
          <div className="menu-dismiss" onClick={() => setProps(null)} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setProps(null); }}>
            <div className="tray-popup context-popup" style={{ left: "50%", top: "42%", transform: "translate(-50%, -50%)" }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t("files.props")} data-file-props>
              <div className="px-3 pt-1 pb-2 text-[12.5px] font-semibold">{node.name}</div>
              <dl className="space-y-1 px-3 pb-2 text-[11.5px]">
                {rows.map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="w-24 shrink-0 text-white/45">{k}</dt>
                    <dd className="min-w-0 break-all text-white/85">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex justify-end px-3 pb-1">
                <Btn size="sm" onClick={() => setProps(null)}>{t("files.propsClose")}</Btn>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
