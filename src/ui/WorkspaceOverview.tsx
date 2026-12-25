import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { workspaceCardRects } from "../os/workspaceCards";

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const gotoWindow = (workspace: number, id: string) => { setActiveWorkspace(workspace); focusWindow(id); onClose(); };
  const gotoWorkspace = (workspace: number) => { setActiveWorkspace(workspace); onClose(); };

  return (
    <div className="ws-overview-backdrop" onClick={onClose} data-workspace-overview>
      <section className="ws-overview" role="dialog" aria-label={t("overview.title")} onClick={(e) => e.stopPropagation()}>
        <header className="ws-overview-head">
          <h2>{t("overview.title")}</h2>
          <button type="button" className="ws-overview-close" aria-label={t("overview.close")} onClick={onClose}><X size={16} /></button>
        </header>
        <p className="ws-overview-hint">{t("overview.hint")}</p>
        <div className="ws-cards">
          {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
            const wins = windows.filter((w) => (w.workspace ?? 1) === n).sort((a, b) => b.z - a.z);
            const rects = new Map(workspaceCardRects(windows, n, size.vw, size.vh).map((r) => [r.id, r]));
            return (
              <section key={n} data-ws-card={n} className={`ws-card${n === activeWorkspace ? " is-active" : ""}`} aria-label={t("dock.ws", { n })}>
                <button type="button" className="ws-card-head" onClick={() => gotoWorkspace(n)}>
                  {t("dock.ws", { n })}
                  {n === activeWorkspace && <span className="ws-card-badge">{t("overview.current")}</span>}
                </button>
                <div className="ws-screen" style={{ aspectRatio: `${size.vw} / ${size.vh}` }} onClick={() => gotoWorkspace(n)}>
                  {wins.length === 0 && <span className="ws-empty">{t("overview.empty")}</span>}
                  {[...wins].reverse().map((w) => {
                    const r = rects.get(w.id);
                    if (!r) return null;
                    return (
                      <button key={w.id} type="button" data-ws-window={w.id}
                        className={`ws-chip${w.minimized ? " is-min" : ""}`}
                        style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}
                        title={w.title} aria-label={w.title}
                        onClick={(e) => { e.stopPropagation(); gotoWindow(n, w.id); }}>
                        <span className="ws-chip-label">{w.icon} {w.title}{w.minimized ? ` ${t("overview.minimized")}` : ""}</span>
                      </button>
                    );
                  })}
                </div>
                {wins.length > 0 && (
                  <ul className="ws-list">
                    {wins.map((w) => (
                      <li key={w.id}>
                        <button type="button" onClick={() => gotoWindow(n, w.id)}>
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
        </div>
      </section>
    </div>
  );
}
