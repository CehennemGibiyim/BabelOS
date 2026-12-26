/* ------------------------------------------------------------------ *
 *  Dock atlama listeleri — simgeye sağ tıklayınca hızlı görevler.
 *
 *  Her öge hedef uygulamayı props ile açar; props verildiğinde
 *  openApp yeni pencere oluşturur (Windows atlama listesi davranışı).
 *  Dosyalar listesi ayrıca kullanıcının sık kullanılan klasörlerini
 *  (#160) dinamik öge olarak içerir.
 * ------------------------------------------------------------------ */

import { resolveFavoriteFolders } from "./favoriteFolders";
import type { FSNode } from "./types";

/** Tarayıcının varsayılan açılış adresi (Browser ile ortak sabit). */
export const BROWSER_HOME_URL = "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2";
/** Yazarı'nın yeni belge yolu (Writer ile ortak sabit). */
export const WRITER_NEW_DOC_PATH = "/home/babel/Belgeler/yeni-dokuman.md";
/** Kod Stüdyosu'nun örnek dosyası (CodeStudio ile ortak sabit). */
export const CODE_SAMPLE_PATH = "/home/babel/Projeler/merhaba.js";

export interface JumpItem {
  id: string;
  /** i18n etiketi (label verilmezse kullanılır). */
  labelKey?: string;
  /** Dinamik etiket (klasör adı gibi); labelKey yokken kullanılır. */
  label?: string;
  appId: string;
  props?: Record<string, unknown>;
}

export interface JumpContext {
  favoriteFolders?: readonly string[];
  fs?: FSNode;
}

/** Dosyalar'ın standart yerleri (kenar çubuğu nav'ı ile aynı yollar). */
const FILES_PLACES: { id: string; labelKey: string; path: string }[] = [
  { id: "files:docs", labelKey: "files.nav.docs", path: "/home/babel/Belgeler" },
  { id: "files:projects", labelKey: "files.nav.projects", path: "/home/babel/Projeler" },
  { id: "files:images", labelKey: "files.nav.images", path: "/home/babel/Gorseller" },
];

/** Denetim Masası hızlı sekmeleri (cp.* etiket anahtarları ControlPanel ile ortak). */
const CONTROL_TABS: { tab: string; labelKey: string }[] = [
  { tab: "network", labelKey: "cp.network" },
  { tab: "bt", labelKey: "cp.bt" },
  { tab: "ses", labelKey: "cp.sound" },
  { tab: "appearance", labelKey: "cp.appearance" },
  { tab: "devices", labelKey: "cp.devices" },
];

/** Ayarlar hızlı sekmeleri (set.tab.* etiketleri Settings ile ortak). */
const SETTINGS_TABS: { tab: string; labelKey: string }[] = [
  { tab: "gorunum", labelKey: "set.tab.view" },
  { tab: "kullanici", labelKey: "set.tab.user" },
  { tab: "uygulamalar", labelKey: "set.tab.apps" },
  { tab: "update", labelKey: "set.tab.update" },
];

/** Uygulamanın atlama listesi; bilinmeyen uygulamalar için boş dizi. */
export function jumpListFor(appId: string, ctx: JumpContext = {}): JumpItem[] {
  switch (appId) {
    case "files": {
      const items: JumpItem[] = FILES_PLACES.map(p => ({
        id: p.id, labelKey: p.labelKey, appId: "files", props: { path: p.path },
      }));
      if (ctx.fs) {
        const known = new Set(FILES_PLACES.map(p => p.path));
        for (const fav of resolveFavoriteFolders(ctx.favoriteFolders, ctx.fs)) {
          if (known.has(fav.path)) continue;
          items.push({ id: `files:fav:${fav.path}`, label: fav.name, appId: "files", props: { path: fav.path } });
        }
      }
      return items;
    }
    case "terminal":
      return [{ id: "terminal:new", labelKey: "jump.terminal.new", appId: "terminal", props: {} }];
    case "browser":
      return [
        { id: "browser:home", labelKey: "jump.browser.home", appId: "browser", props: { url: BROWSER_HOME_URL } },
        { id: "browser:new", labelKey: "jump.browser.new", appId: "browser", props: {} },
      ];
    case "code":
      return [{ id: "code:run", labelKey: "jump.code.run", appId: "code", props: { path: CODE_SAMPLE_PATH, mode: "run" } }];
    case "writer":
      return [{ id: "writer:new", labelKey: "jump.writer.new", appId: "writer", props: { path: WRITER_NEW_DOC_PATH } }];
    case "docs":
      return [{ id: "docs:tour", labelKey: "jump.docs.tour", appId: "docs", props: { tour: true } }];
    case "monitor":
      return [{ id: "monitor:startup", labelKey: "mon.startup", appId: "monitor", props: { panel: "startup" } }];
    case "control":
      return CONTROL_TABS.map(t => ({
        id: `control:${t.tab}`, labelKey: t.labelKey, appId: "control", props: { tab: t.tab },
      }));
    case "settings":
      return SETTINGS_TABS.map(t => ({
        id: `settings:${t.tab}`, labelKey: t.labelKey, appId: "settings", props: { tab: t.tab },
      }));
    default:
      return [];
  }
}
