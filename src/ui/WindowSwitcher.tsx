import { useT } from "../os/i18n";
import { useOS } from "../os/store";

/**
 * Alt+Tab hızlı pencere geçişi paneli: pencereler son odaklanılandan
 * geriye doğru listelenir. Seçim klavyeyle gezilir (Desktop işler);
 * Alt bırakılınca ya da satıra tıklanınca geçiş yapılır.
 */
export function WindowSwitcher({ selectedId, onPick }: { selectedId: string; onPick: (id: string) => void }) {
  const t = useT();
  const windows = useOS((s) => s.windows);
  const ordered = [...windows].sort((a, b) => b.z - a.z);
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
            <span aria-hidden="true">{w.icon}</span>
            <span className="ws-switch-title">{w.title}</span>
            {w.minimized && <em>{t("overview.minimized")}</em>}
            <span className="ws-switch-ws">{t("dock.ws", { n: w.workspace ?? 1 })}</span>
          </button>
        ))}
        <p className="ws-switch-hint">{t("switcher.hint")}</p>
      </div>
    </div>
  );
}
