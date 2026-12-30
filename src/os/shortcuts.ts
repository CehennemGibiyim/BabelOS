/* ------------------------------------------------------------------ *
 *  Klavye kısayolları kataloğu — Super+/ yardımcısı panelinin verisi.
 *
 *  Tek doğruluk kaynağı: panel ve testler bu listeyi kullanır.
 *  `keys` gösterim dizgesidir ("Super+Tab"); etiketler i18n'de
 *  `sc.*` anahtarlarıyla çevrilir. Yeni kısayol eklenince buraya
 *  ve i18n'e işlenir; aynı `keys` iki kez tanımlanamaz (testte denetlenir).
 * ------------------------------------------------------------------ */

export interface ShortcutDef {
  keys: string;
  labelKey: string;
}

export interface ShortcutGroup {
  titleKey: string;
  items: ShortcutDef[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKey: "sc.groupWindows",
    items: [
      { keys: "Super+←/→/↑/↓", labelKey: "sc.snap" },
      { keys: "Alt+Tab", labelKey: "sc.switcher" },
      { keys: "Super+Tab", labelKey: "sc.overview" },
    ],
  },
  {
    titleKey: "sc.groupWorkspaces",
    items: [
      { keys: "Super+1…4", labelKey: "sc.wsPick" },
      { keys: "Super+Shift+1…4", labelKey: "sc.wsMoveWin" },
      { keys: "Ctrl+Alt+←/→", labelKey: "sc.wsSwitch" },
      { keys: "Ctrl+Alt+Shift+←/→", labelKey: "sc.wsMoveTop" },
    ],
  },
  {
    titleKey: "sc.groupSystem",
    items: [
      { keys: "Ctrl/Cmd+K", labelKey: "sc.spotlight" },
      { keys: "Ctrl+Alt+T", labelKey: "sc.terminal" },
      { keys: "Ctrl/Cmd+C/X", labelKey: "sc.clipboard" },
      { keys: "PrintScreen", labelKey: "sc.screenshot" },
      { keys: "Ctrl+Shift+S", labelKey: "sc.screenshot" },
      { keys: "Boşluk", labelKey: "sc.motion" },
      { keys: "Super+D", labelKey: "sc.showDesktop" },
      { keys: "Super+/", labelKey: "sc.help" },
      { keys: "Esc", labelKey: "sc.close" },
    ],
  },
];

/** Tüm kısayol tanımları (düz liste). */
export function allShortcuts(): ShortcutDef[] {
  return SHORTCUT_GROUPS.flatMap((g) => g.items);
}
