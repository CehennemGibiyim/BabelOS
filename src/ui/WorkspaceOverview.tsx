import { useEffect, useRef, useState, type DragEvent as RDragEvent } from "react";
import { Plus, X } from "lucide-react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { MAX_WORKSPACES, moveNavIndex, workspaceCardRects } from "../os/workspaceCards";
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
  const setActiveWorkspace = useOS((s) => s.setActiveWorkspace);
  const focusWindow = useOS((s) => s.focusWindow);
  const [size] = useState(() => ({ vw: window.innerWidth, vh: window.innerHeight }));

  const panelRef = useRef<HTMLElement>(null);

  /* Açılışta odak etkin masaüstünün kart başlığına geçer; ok tuşları
     kart başlıkları ve pencere çipleri arasında dolaşır (DOM sırası),
     Enter/Space yerleşik düğme davranışıyla geçiş yapar. */
  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>(`[data-ws-card="${activeWorkspace}"] .ws-card-head`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!dir && e.key !== "Home" && e.key !== "End") return;
      const els = [...(panelRef.current?.querySelectorAll<HTMLElement>("[data-nav-target]") ?? [])];
      if (!els.length) return;
      e.preventDefault();
      if (e.key === "Home") { els[0].focus(); return; }
      if (e.key === "End") { els[els.length - 1].focus(); return; }
      const idx = moveNavIndex(els.indexOf(document.activeElement as HTMLElement), els.length, dir);
      if (idx >= 0) els[idx].focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
  }, [windows, cardW, size]);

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

  const gotoWindow = (workspace: number, id: string) => { setActiveWorkspace(workspace); focusWindow(id); onClose(); };
  const gotoWorkspace = (workspace: number) => { setActiveWorkspace(workspace); onClose(); };

  return (
    <div className="ws-overview-backdrop" onClick={onClose} data-workspace-overview>
      <section className="ws-overview" role="dialog" aria-label={t("overview.title")} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <header className="ws-overview-head">
          <h2>{t("overview.title")}</h2>
          <button type="button" className="ws-overview-close" aria-label={t("overview.close")} onClick={onClose}><X size={16} /></button>
        </header>
        <p className="ws-overview-hint">{t("overview.hint")}</p>
        <div className="ws-cards" ref={cardsRef}>
          {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
            const wins = windows.filter((w) => (w.workspace ?? 1) === n).sort((a, b) => b.z - a.z);
            const rects = new Map(workspaceCardRects(windows, n, size.vw, size.vh).map((r) => [r.id, r]));
            return (
              <section key={n} data-ws-card={n} className={`ws-card${n === activeWorkspace ? " is-active" : ""}${dropTarget === n ? " is-drop" : ""}`} aria-label={t("dock.ws", { n })}
                onDragOver={(e) => onCardDragOver(e, n)} onDragLeave={(e) => onCardDragLeave(e, n)} onDrop={(e) => onCardDrop(e, n)}>
                <button type="button" className="ws-card-head" data-nav-target onClick={() => gotoWorkspace(n)}>
                  {t("dock.ws", { n })}
                  {n === activeWorkspace && <span className="ws-card-badge">{t("overview.current")}</span>}
                </button>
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
                        <span className="ws-chip-label">{w.icon} {w.title}{w.minimized ? ` ${t("overview.minimized")}` : ""}</span>
                      </button>
                    );
                  })}
                </div>
                {wins.length > 0 && (
                  <ul className="ws-list">
                    {wins.map((w) => (
                      <li key={w.id}>
                        <button type="button" draggable onDragStart={(e) => onItemDragStart(e, w.id)} onDragEnd={() => setDropTarget(null)} onClick={() => gotoWindow(n, w.id)}>
                          <span aria-hidden="true">{w.icon}</span><span>{w.title}</span>
                          {w.minimized && <em>{t("overview.minimized")}</em>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {count < MAX_WORKSPACES && (
            <button type="button" className="ws-add-card" data-add-workspace data-nav-target aria-label={t("overview.add")} onClick={addWorkspace}>
              <Plus size={28} />
              <span>{t("overview.add")}</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
