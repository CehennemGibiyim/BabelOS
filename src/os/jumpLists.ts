/* ------------------------------------------------------------------ *
 *  Dock atlama listeleri — simgeye sağ tıklayınca hızlı görevler.
 *
 *  İki bölüm: "Hızlı görevler" (sabit yerler/görevler) ve kullanıcının
 *  son kullanılanları (Dosyalar klasörleri, Kod/Yazar dosyaları,
 *  Tarayıcı adresleri). Her öge hedef uygulamayı props ile açar;
 *  props verildiğinde openApp yeni pencere oluşturur (Windows
 *  atlama listesi davranışı). Dosyalar listesi ayrıca sık kullanılan
 *  klasörleri (#160) hızlı görev olarak içerir.
 * ------------------------------------------------------------------ */

import { getNode, normalize } from "./fs";
import { resolveFavoriteFolders } from "./favoriteFolders";
import { recentFilesFor, type RecentFilesMap } from "./recentFiles";
import type { FSNode } from "./types";

/** Tarayıcının varsayılan açılış adresi (Browser ile ortak sabit). */
export const BROWSER_HOME_URL = "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2";
/** Yazarı'nın yeni belge yolu (Writer ile ortak sabit). */
export const WRITER_NEW_DOC_PATH = "/home/babel/Belgeler/yeni-dokuman.md";
/** Kod Stüdyosu'nun örnek dosyası (CodeStudio ile ortak sabit). */
export const CODE_SAMPLE_PATH = "/home/babel/Projeler/merhaba.js";

export type JumpSection = "tasks" | "recent";

export interface JumpItem {
  id: string;
  /** i18n etiketi (label verilmezse kullanılır). */
  labelKey?: string;
  /** Dinamik etiket (klasör adı gibi); labelKey yokken kullanılır. */
  label?: string;
  appId: string;
  props?: Record<string, unknown>;
  section: JumpSection;
}

export interface JumpContext {
  favoriteFolders?: readonly string[];
  recentFiles?: RecentFilesMap;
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

function baseName(path: string): string {
  return path === "/" ? "/" : (path.split("/").pop() ?? path);
}

/** Var olan dizinlere çözülmüş son klasörler (görev ögeleriyle çakışanlar elenir). */
function recentDirItems(ctx: JumpContext, excluded: ReadonlySet<string>): JumpItem[] {
  if (!ctx.fs) return [];
  const out: JumpItem[] = [];
  const seen = new Set<string>(excluded);
  for (const raw of recentFilesFor(ctx.recentFiles, "files")) {
    const path = normalize(raw);
    if (seen.has(path)) continue;
    const node = getNode(ctx.fs, path);
    if (!node || node.type !== "dir") continue;
    seen.add(path);
    out.push({ id: `files:recent:${path}`, label: baseName(path), appId: "files", props: { path }, section: "recent" });
  }
  return out;
}

/** Var olan dosyalara çözülmüş son dosyalar (Kod/Yazar ortak biçimi). */
function recentFileItems(ctx: JumpContext, appId: string): JumpItem[] {
  if (!ctx.fs) return [];
  const out: JumpItem[] = [];
  const seen = new Set<string>();
  for (const raw of recentFilesFor(ctx.recentFiles, appId)) {
    const path = normalize(raw);
    if (seen.has(path)) continue;
    const node = getNode(ctx.fs, path);
    if (!node || node.type !== "file") continue;
    seen.add(path);
    out.push({ id: `${appId}:recent:${path}`, label: baseName(path), appId, props: { path }, section: "recent" });
  }
  return out;
}

/** Son kullanılan tarayıcı adresleri (ana sayfa ögesiyle çakışan elenir). */
function recentUrlItems(ctx: JumpContext): JumpItem[] {
  const out: JumpItem[] = [];
  const seen = new Set<string>([BROWSER_HOME_URL]);
  for (const raw of recentFilesFor(ctx.recentFiles, "browser")) {
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({
      id: `browser:recent:${url}`,
      label: url.length > 48 ? `${url.slice(0, 47)}…` : url,
      appId: "browser",
      props: { url },
      section: "recent",
    });
  }
  return out;
}

/** Uygulamanın atlama listesi; bilinmeyen uygulamalar için boş dizi. */
export function jumpListFor(appId: string, ctx: JumpContext = {}): JumpItem[] {
  switch (appId) {
    case "files": {
      const items: JumpItem[] = FILES_PLACES.map(p => ({
        id: p.id, labelKey: p.labelKey, appId: "files", props: { path: p.path }, section: "tasks" as const,
      }));
      const known = new Set(FILES_PLACES.map(p => p.path));
      if (ctx.fs) {
        for (const fav of resolveFavoriteFolders(ctx.favoriteFolders, ctx.fs)) {
          if (known.has(fav.path)) continue;
          known.add(fav.path);
          items.push({ id: `files:fav:${fav.path}`, label: fav.name, appId: "files", props: { path: fav.path }, section: "tasks" });
        }
      }
      return [...items, ...recentDirItems(ctx, known)];
    }
    case "terminal":
      return [{ id: "terminal:new", labelKey: "jump.terminal.new", appId: "terminal", props: {}, section: "tasks" }];
    case "browser":
      return [
        { id: "browser:home", labelKey: "jump.browser.home", appId: "browser", props: { url: BROWSER_HOME_URL }, section: "tasks" },
        { id: "browser:new", labelKey: "jump.browser.new", appId: "browser", props: {}, section: "tasks" },
        ...recentUrlItems(ctx),
      ];
    case "code":
      return [
        { id: "code:run", labelKey: "jump.code.run", appId: "code", props: { path: CODE_SAMPLE_PATH, mode: "run" }, section: "tasks" },
        ...recentFileItems(ctx, "code"),
      ];
    case "writer":
      return [
        { id: "writer:new", labelKey: "jump.writer.new", appId: "writer", props: { path: WRITER_NEW_DOC_PATH }, section: "tasks" },
        ...recentFileItems(ctx, "writer"),
      ];
    case "docs":
      return [{ id: "docs:tour", labelKey: "jump.docs.tour", appId: "docs", props: { tour: true }, section: "tasks" }];
    case "monitor":
      return [{ id: "monitor:startup", labelKey: "mon.startup", appId: "monitor", props: { panel: "startup" }, section: "tasks" }];
    case "control":
      return CONTROL_TABS.map(t => ({
        id: `control:${t.tab}`, labelKey: t.labelKey, appId: "control", props: { tab: t.tab }, section: "tasks" as const,
      }));
    case "settings":
      return SETTINGS_TABS.map(t => ({
        id: `settings:${t.tab}`, labelKey: t.labelKey, appId: "settings", props: { tab: t.tab }, section: "tasks" as const,
      }));
    default:
      return [];
  }
}

/** Başlat menüsünde gösterilen toplam son kullanılan öğe üst sınırı. */
export const MAX_START_RECENT_ITEMS = 6;

/** Son kullanılanlara giren uygulamalar (Başlat bölümü sırası). */
const RECENT_JUMP_APPS: readonly string[] = ["files", "code", "writer", "browser"];

/**
 * Tüm uygulamaların son kullanılanlarını tek listede toplar (Başlat
 * menüsü bölümü). Öğeler uygulama içi MRU sırasına göre katmanlanır:
 * önce her uygulamanın en yenisi, sonra ikinciler… Aynı hedefe (yol/
 * adres) çıkan yinelenenler ilk görüldüğü yerde tekilleştirilir.
 */
export function aggregateRecentItems(ctx: JumpContext, limit = MAX_START_RECENT_ITEMS): JumpItem[] {
  const perApp = RECENT_JUMP_APPS.map(app => jumpListFor(app, ctx).filter(i => i.section === "recent"));
  const out: JumpItem[] = [];
  const seen = new Set<string>();
  for (let rank = 0; out.length < limit; rank++) {
    let anyAtRank = false;
    for (const list of perApp) {
      const item = list[rank];
      if (!item) continue;
      anyAtRank = true;
      const key = String(item.props?.path ?? item.props?.url ?? item.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= limit) break;
    }
    if (!anyAtRank) break;
  }
  return out;
}
