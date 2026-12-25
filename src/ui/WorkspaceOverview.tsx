import { useEffect, useRef, useState, type DragEvent as RDragEvent } from "react";
import { Plus, Search, Trash2, X } from "lucide-react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { MAX_WORKSPACES, activeAfterRemoval, highlightTitleParts, moveNavIndex, renumberWorkspacesAfterRemoval, windowTitleMatches, workspaceCardRects, workspaceDisplayName } from "../os/workspaceCards";
import { prepareWindowClone, thumbnailScale } from "./windowThumbnail";

/**
 * Masaüstüne genel bakış (sanal masaüstü önizlemesi): her çalışma alanı
 * bir kart; pencereler gerçek konumlarından ölçekli dikdörtgenler.
 * Pencereye tıklamak o masaüstüne geçip pencereyi odaklara, karta
 * tıklamak yalnızca masaüstünü değiştirir. Esc/arka plan kapatır.
 */
export function WorkspaceOverview({ onClose }: { onClose: () => void }) {
  const t = useT();
  const windows = useOS((s) => s.windows);
  const activeWorkspace = useOS((s) => s.activeWorkspace);
  const count = Math.max(1, useOS((s) => s.settings.workspaces) || 1);
  const workspaceNames = useOS((s) => s.settings.workspaceNames);
  const setActiveWorkspace = useOS((s) => s.setActiveWorkspace);
  const focusWindow = useOS((s) => s.focusWindow);
  const [size] = useState(() => ({ vw: window.innerWidth, vh: window.innerHeight }));

  const panelRef = useRef<HTMLElement>(null);

  /* Pencere arama: yazmaya başlayınca odak kutuya geçer, kartlar yalnız
     eşleşen pencereleri gösterir; Enter ilk eşleşmeye gider. */
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const searching = query.trim().length > 0;
  const firstMatchWindow = (): { workspace: number; id: string } | null => {
    for (let n = 1; n <= count; n++) {
      const w = windows
        .filter((w) => (w.workspace ?? 1) === n && windowTitleMatches(w.title, query))
        .sort((a, b) => b.z - a.z)[0];
      if (w) return { workspace: n, id: w.id };
    }
    return null;
  };
  const renderTitle = (title: string) =>
    highlightTitleParts(title, query).map((p, i) =>
      p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>,
    );

  /* Açılışta odak etkin masaüstünün kart başlığına geçer; ok tuşları
     kart başlıkları ve pencere çipleri arasında dolaşır (DOM sırası),
     Enter/Space yerleşik düğme davranışıyla geçiş yapar. */
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>(`[data-ws-card="${activeWorkspace}"] .ws-card-head`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const inSearch = activeEl === searchRef.current;
      const inField = activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;
      if (e.key === "Escape") {
        e.preventDefault();
        if (query) { setQuery(""); searchRef.current?.focus(); }
        else onClose();
        return;
      }
      if (e.key === "Enter" && inSearch) {
        const first = firstMatchWindow();
        if (first) { e.preventDefault(); gotoWindow(first.workspace, first.id); }
        return;
      }
      /* Yazmaya başlayınca odak arama kutusuna geçer (boşluk düğme
         etkinleştirmesinde kalır). */
      if (!inSearch && !inField && e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchRef.current?.focus();
        setQuery((q) => q + e.key);
        requestAnimationFrame(() => {
          const inp = searchRef.current;
          if (inp) inp.setSelectionRange(inp.value.length, inp.value.length);
        });
        return;
      }
      const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!dir && e.key !== "Home" && e.key !== "End") return;
      /* Arama kutusundayken yatay oklar ile Home/End yazı imlecinde
         kalır; dikey oklar sonuçlar arasında gezinir. */
      if ((inSearch || inField) && (dir === 0 || e.key === "ArrowLeft" || e.key === "ArrowRight")) return;
      const els = [...(panelRef.current?.querySelectorAll<HTMLElement>("[data-nav-target]") ?? [])];
      if (!els.length) return;
      e.preventDefault();
      if (e.key === "Home") { els[0].focus(); return; }
      if (e.key === "End") { els[els.length - 1].focus(); return; }
      let current = els.indexOf(document.activeElement as HTMLElement);
      if (current < 0 && (inSearch || inField)) {
        const head = panelRef.current?.querySelector<HTMLElement>(`[data-ws-card="${activeWorkspace}"] .ws-card-head`);
        if (head) current = els.indexOf(head);
      }
      const idx = moveNavIndex(current, els.length, dir);
      if (idx >= 0) els[idx].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, query, windows, count, activeWorkspace, setActiveWorkspace, focusWindow]);

  /* Filtre odaklı öğeyi kaldırırsa odak kaybolmasın: arama kutusuna al. */
  useEffect(() => {
    if (searching && panelRef.current && !panelRef.current.contains(document.activeElement)) {
      searchRef.current?.focus();
    }
  }, [searching, query]);

  /* Canlı küçük resimler: kart genişliği ölçülür, her pencerenin DOM'u
     çipine ölçekli klonlanır. Küçültülmüş pencereler klonlanmaz (dikdörtgen
     + başlık yeterli); kaynak düğüm bulunamazsa da aynı yedek görünür. */
  const cardsRef = useRef<HTMLDivElement>(null);
  const thumbRefs = useRef(new Map<string, HTMLSpanElement>());
  const [cardW, setCardW] = useState(0);
  useEffect(() => {
    const screen = cardsRef.current?.querySelector<HTMLElement>(".ws-screen");
    if (screen) setCardW(screen.clientWidth);
  }, []);
  useEffect(() => {
    if (!cardW) return;
    const hosts: HTMLSpanElement[] = [];
    for (const w of windows) {
      if (w.minimized) continue;
      const host = thumbRefs.current.get(w.id);
      const src = document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(w.id)}"]`);
      if (!host || !src) continue;
      const rect = workspaceCardRects([w], w.workspace ?? 1, size.vw, size.vh)[0];
      if (!rect) continue;
      const naturalW = src.clientWidth || w.w;
      const naturalH = src.clientHeight || w.h;
      const scale = thumbnailScale((rect.width / 100) * cardW, naturalW);
      if (!(scale > 0)) continue;
      const clone = prepareWindowClone(src, w.title);
      clone.dataset.thumbFor = w.id;
      const wrap = document.createElement("div");
      wrap.className = "ws-thumb-scale";
      wrap.style.width = `${naturalW}px`;
      wrap.style.height = `${naturalH}px`;
      wrap.style.transform = `scale(${scale})`;
      wrap.appendChild(clone);
      host.replaceChildren(wrap);
      hosts.push(host);
    }
    return () => hosts.forEach((h) => h.replaceChildren());
  }, [windows, cardW, size, query]);

  /* Sürükle-taşı: pencere çipi ya da liste öğesi başka karta bırakılınca
     pencere o masaüstüne taşınır (panel açık kalır). */
  const moveToWorkspace = useOS((s) => s.moveToWorkspace);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const onItemDragStart = (e: RDragEvent, id: string) => {
    e.dataTransfer.setData("application/x-babel-window", id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };
  const onCardDragOver = (e: RDragEvent, n: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTarget(n);
  };
  const onCardDragLeave = (e: RDragEvent, n: number) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setDropTarget((cur) => (cur === n ? null : cur));
  };
  const onCardDrop = (e: RDragEvent, n: number) => {
    e.preventDefault();
    setDropTarget(null);
    const id = e.dataTransfer.getData("application/x-babel-window") || e.dataTransfer.getData("text/plain");
    if (id && windows.some((w) => w.id === id)) moveToWorkspace(id, n);
  };

  /* Yeni masaüstü: sayı bir artırılır (üst sınır MAX_WORKSPACES), panel
     açık kalır ve odak yeni kartın başlığına taşınır. */
  const patchSettings = useOS((s) => s.patchSettings);
  const addWorkspace = () => {
    if (count >= MAX_WORKSPACES) return;
    patchSettings({ workspaces: count + 1 });
    requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>(`[data-ws-card="${count + 1}"] .ws-card-head`)?.focus();
    });
  };

  /* Boş masaüstünü kaldır: üstteki alanlardaki pencereler bir kayar,
     sayı bir azalır; odak yerine geçen kartın başlığına taşınır. */
  const removeWorkspace = (n: number) => {
    if (count <= 1) return;
    for (const r of renumberWorkspacesAfterRemoval(windows, n)) moveToWorkspace(r.id, r.workspace);
    const names = workspaceNames ? workspaceNames.filter((_, i) => i !== n - 1) : undefined;
    patchSettings({ workspaces: count - 1, ...(names ? { workspaceNames: names } : {}) });
    const nextActive = activeAfterRemoval(activeWorkspace, n, count);
    if (nextActive !== activeWorkspace) setActiveWorkspace(nextActive);
    const focusCard = Math.min(n, count - 1);
    requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>(`[data-ws-card="${focusCard}"] .ws-card-head`)?.focus();
    });
  };

  /* Yeniden adlandırma: başlığa çift tıklama düzenlemeyi açar; tek
     tıklama gecikmeli geçiş yapar (çift tıklamayı kaçırmamak için).
     Boş ad, özel adı kaldırır. */
  const [editingWs, setEditingWs] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const renameCancelled = useRef(false);
  const headClickTimer = useRef<number | null>(null);
  useEffect(() => () => { if (headClickTimer.current) window.clearTimeout(headClickTimer.current); }, []);
  const startRename = (n: number) => {
    renameCancelled.current = false;
    setDraft(workspaceDisplayName(workspaceNames, n) ?? "");
    setEditingWs(n);
  };
  const commitRename = (n: number) => {
    if (renameCancelled.current) { renameCancelled.current = false; return; }
    if (editingWs !== n) return;
    setEditingWs(null);
    const name = draft.trim().slice(0, 24);
    const names = [...(workspaceNames ?? [])];
    while (names.length < n) names.push("");
    if ((names[n - 1] ?? "") !== name) {
      names[n - 1] = name;
      patchSettings({ workspaceNames: names });
    }
  };
  const onHeadClick = (n: number) => {
    if (headClickTimer.current) {
      window.clearTimeout(headClickTimer.current);
      headClickTimer.current = null;
      startRename(n);
      return;
    }
    headClickTimer.current = window.setTimeout(() => { headClickTimer.current = null; gotoWorkspace(n); }, 260);
  };

  const gotoWindow = (workspace: number, id: string) => { setActiveWorkspace(workspace); focusWindow(id); onClose(); };
  const gotoWorkspace = (workspace: number) => { setActiveWorkspace(workspace); onClose(); };
  const totalMatches = searching ? windows.filter((w) => windowTitleMatches(w.title, query)).length : 0;

  return (
    <div className="ws-overview-backdrop" onClick={onClose} data-workspace-overview>
      <section className="ws-overview" role="dialog" aria-label={t("overview.title")} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <header className="ws-overview-head">
          <h2>{t("overview.title")}</h2>
          <button type="button" className="ws-overview-close" aria-label={t("overview.close")} onClick={onClose}><X size={16} /></button>
        </header>
        <p className="ws-overview-hint">{t("overview.hint")}</p>
        <div className="ws-search">
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            data-overview-search
            value={query}
            placeholder={t("overview.search")}
            aria-label={t("overview.search")}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="ws-search-clear" aria-label={t("overview.clearSearch")}
              onClick={() => { setQuery(""); searchRef.current?.focus(); }}>
              <X size={14} />
            </button>
          )}
          {searching && <span className="ws-search-count" role="status">{totalMatches} {t("overview.matches")}</span>}
        </div>
        <div className="ws-cards" ref={cardsRef}>
          {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
            const winsAll = windows.filter((w) => (w.workspace ?? 1) === n).sort((a, b) => b.z - a.z);
            const wins = searching ? winsAll.filter((w) => windowTitleMatches(w.title, query)) : winsAll;
            if (searching && wins.length === 0) return null;
            const rects = new Map(workspaceCardRects(windows, n, size.vw, size.vh).map((r) => [r.id, r]));
            return (
              <section key={n} data-ws-card={n} className={`ws-card${n === activeWorkspace ? " is-active" : ""}${dropTarget === n ? " is-drop" : ""}`} aria-label={workspaceDisplayName(workspaceNames, n) ?? t("dock.ws", { n })}
                onDragOver={(e) => onCardDragOver(e, n)} onDragLeave={(e) => onCardDragLeave(e, n)} onDrop={(e) => onCardDrop(e, n)}>
                {editingWs === n ? (
                  <input
                    className="ws-card-rename"
                    data-rename-workspace
                    value={draft}
                    autoFocus
                    aria-label={t("overview.rename")}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === "Enter") commitRename(n);
                      else if (e.key === "Escape") { renameCancelled.current = true; setEditingWs(null); }
                    }}
                    onBlur={() => commitRename(n)}
                  />
                ) : (
                  <button type="button" className="ws-card-head" data-nav-target onClick={() => onHeadClick(n)} onDoubleClick={() => startRename(n)}>
                    {workspaceDisplayName(workspaceNames, n) ?? t("dock.ws", { n })}
                    {n === activeWorkspace && <span className="ws-card-badge">{t("overview.current")}</span>}
                  </button>
                )}
                {!searching && count > 1 && winsAll.length === 0 && (
                  <button type="button" className="ws-card-remove" data-remove-workspace={n} data-nav-target
                    aria-label={t("overview.remove", { n })} title={t("overview.remove", { n })}
                    onClick={() => removeWorkspace(n)}>
                    <Trash2 size={14} />
                  </button>
                )}
                <div className="ws-screen" style={{ aspectRatio: `${size.vw} / ${size.vh}` }} onClick={() => gotoWorkspace(n)}>
                  {wins.length === 0 && <span className="ws-empty">{t("overview.empty")}</span>}
                  {[...wins].reverse().map((w) => {
                    const r = rects.get(w.id);
                    if (!r) return null;
                    return (
                      <button key={w.id} type="button" draggable data-ws-window={w.id} data-nav-target
                        onDragStart={(e) => onItemDragStart(e, w.id)} onDragEnd={() => setDropTarget(null)}
                        className={`ws-chip${w.minimized ? " is-min" : ""}`}
                        style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}
                        title={w.title} aria-label={w.title}
                        onClick={(e) => { e.stopPropagation(); gotoWindow(n, w.id); }}>
                        <span className="ws-thumb" aria-hidden="true" inert ref={(el) => { if (el) thumbRefs.current.set(w.id, el); else thumbRefs.current.delete(w.id); }} />
                        <span className="ws-chip-label">{w.icon} {renderTitle(w.title)}{w.minimized ? ` ${t("overview.minimized")}` : ""}</span>
                      </button>
                    );
                  })}
                </div>
                {wins.length > 0 && (
                  <ul className="ws-list">
                    {wins.map((w) => (
                      <li key={w.id}>
                        <button type="button" draggable onDragStart={(e) => onItemDragStart(e, w.id)} onDragEnd={() => setDropTarget(null)} onClick={() => gotoWindow(n, w.id)}>
                          <span aria-hidden="true">{w.icon}</span><span>{renderTitle(w.title)}</span>
                          {w.minimized && <em>{t("overview.minimized")}</em>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {!searching && count < MAX_WORKSPACES && (
            <button type="button" className="ws-add-card" data-add-workspace data-nav-target aria-label={t("overview.add")} onClick={addWorkspace}>
              <Plus size={28} />
              <span>{t("overview.add")}</span>
            </button>
          )}
        </div>
        {searching && totalMatches === 0 && (
          <p className="ws-nomatch" data-overview-nomatch>{t("overview.noMatch")}</p>
        )}
      </section>
    </div>
  );
}
