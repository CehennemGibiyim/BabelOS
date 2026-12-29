import { useT } from "../os/i18n";
import { SHORTCUT_GROUPS } from "../os/shortcuts";

/**
 * Kısayol yardımcısı (Super+/): grup grup kısayol listesi.
 * Arka plana tıklamak ya da Esc ile kapanır (Esc Desktop'ta işlenir).
 */
export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/45 p-4" data-shortcut-help onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("sc.title")}
        className="max-h-[82vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#141825]/95 p-5 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-white/95">{t("sc.title")}</h2>
          <button type="button" className="rounded px-2 py-1 text-[12px] text-white/60 hover:bg-white/10 hover:text-white" onClick={onClose}>
            {t("sc.close")}
          </button>
        </div>
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.titleKey} className="mb-4 last:mb-0">
            <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/45">{t(group.titleKey)}</h3>
            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.keys} className="flex items-center justify-between gap-3 rounded-lg px-1 py-1 text-[13px] hover:bg-white/5">
                  <span className="text-white/85">{t(item.labelKey)}</span>
                  <kbd className="shrink-0 rounded border border-white/15 bg-white/[0.07] px-1.5 py-0.5 font-mono text-[11px] text-white/75">
                    {item.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
