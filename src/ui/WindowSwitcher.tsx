import { useEffect, useRef } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { prepareWindowClone, thumbnailScale } from "./windowThumbnail";
import { workspaceDisplayName } from "../os/workspaceCards";

/** Satırdaki canlı küçük resim genişliği (px). */
const SWITCH_THUMB_W = 96;

/**
 * Alt+Tab hızlı pencere geçişi paneli: pencereler son odaklanılandan
 * geriye doğru listelenir; küçültülmemiş pencerelerin canlı DOM
 * küçük resimleri satırda gösterilir (genel bakıştaki teknolojiyle).
 * Seçim klavyeyle gezilir (Desktop işler); Alt bırakılınca ya da
 * satıra tıklanınca geçiş yapılır.
 */
export function WindowSwitcher({ selectedId, onPick }: { selectedId: string; onPick: (id: string) => void }) {
  const t = useT();
  const windows = useOS((s) => s.windows);
  const workspaceNames = useOS((s) => s.settings.workspaceNames);
  const ordered = [...windows].sort((a, b) => b.z - a.z);

  /* Canlı küçük resimler: her pencerenin DOM'u satırındaki konağa sabit
     genişliğe ölçekli klonlanır (küçültülmüşler ikonda kalır). */
  const thumbRefs = useRef(new Map<string, HTMLSpanElement>());
  useEffect(() => {
    const hosts: HTMLSpanElement[] = [];
    for (const w of windows) {
      if (w.minimized) continue;
      const host = thumbRefs.current.get(w.id);
      const src = document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(w.id)}"]`);
      if (!host || !src) continue;
      const naturalW = src.clientWidth || w.w;
      const naturalH = src.clientHeight || w.h;
      const scale = thumbnailScale(SWITCH_THUMB_W, naturalW);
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
  }, [windows]);

  return (
    <div className="ws-switch-backdrop" data-window-switcher>
      <div className="ws-switch-panel" role="listbox" aria-label={t("switcher.title")}>
        {ordered.map((w) => (
          <button
            key={w.id}
            type="button"
            role="option"
            aria-selected={w.id === selectedId}
            className={`ws-switch-item${w.id === selectedId ? " is-selected" : ""}`}
            data-switcher-item
            data-window-id={w.id}
            title={w.title}
            onClick={() => onPick(w.id)}
          >
            {w.minimized ? (
              <span aria-hidden="true">{w.icon}</span>
            ) : (
              <span
                className="ws-switch-thumb"
                style={{ aspectRatio: `${w.w} / ${w.h}` }}
                aria-hidden="true"
                inert
                ref={(el) => { if (el) thumbRefs.current.set(w.id, el); else thumbRefs.current.delete(w.id); }}
              />
            )}
            <span className="ws-switch-title">{w.title}</span>
            {w.minimized && <em>{t("overview.minimized")}</em>}
            <span className="ws-switch-ws">{workspaceDisplayName(workspaceNames, w.workspace ?? 1) ?? t("dock.ws", { n: w.workspace ?? 1 })}</span>
          </button>
        ))}
        <p className="ws-switch-hint">{t("switcher.hint")}</p>
      </div>
    </div>
  );
}
