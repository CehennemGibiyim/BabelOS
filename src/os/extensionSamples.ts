/* Hazır eklenti örnekleri: kullanıcı mağaza olmadan da deneyebilsin. */
import { createExtensionManifest } from "./extensionPackage";
import type { ExtensionManifest } from "./extensionPackage";

export type { ExtensionManifest };

export const EXAMPLE_RULES = [
  {
    id: "temiz-oku",
    label: "Temiz Oku",
    desc: "Reklam/yan panel ve çerez afişlerini gizler, okunabilir tek sütun sağlar.",
    hosts: ["example.com", "news.example.org"],
    hide: ["aside", "[role=banner]", ".cookie-banner", "#ad-slot"],
    css: "article, main { max-width: 72ch; margin: 0 auto; line-height: 1.7; } img { max-width: 100%; }",
  },
  {
    id: "koyu-mod",
    label: "Koyu Mod",
    desc: "Açık temalı siteleri zorla koyu moda çeker.",
    hosts: ["example.com", "example.net"],
    hide: [] as string[],
    css: "html { filter: invert(1) hue-rotate(180deg); background: #111 !important; } img, video, picture, canvas { filter: invert(1) hue-rotate(180deg); }",
  },
  {
    id: "video-odak",
    label: "Video Odak",
    desc: "YouTube sayfasında öneri sütununu ve yorumları gizler.",
    hosts: ["youtube.com", "youtube-nocookie.com"],
    hide: ["#secondary", "#comments", "#related"],
    css: "ytd-watch-flexy #primary { max-width: 1100px !important; }",
  },
];

/** Tek bir kural eklentisi üretir. */
export function createSampleExtension(index = 0): ExtensionManifest {
  const example = EXAMPLE_RULES[index] ?? EXAMPLE_RULES[0];
  return createExtensionManifest({
    id: example.id,
    name: example.label,
    icon: example.id === "koyu-mod" ? "🌙" : example.id === "video-odak" ? "▶" : "📖",
    desc: example.desc,
    rules: [{
      id: "ana",
      label: example.label,
      urls: example.hosts.map((value) => ({ type: "domain" as const, value })),
      hide: example.hide,
      css: example.css,
    }],
    provider: "BabelOS örnek paketi",
  });
}

/** Üç örneği bir kerede üretir (toplu indirme için). */
export function createExtensionsDemo(): ExtensionManifest[] {
  return EXAMPLE_RULES.map((_, index) => createSampleExtension(index));
}

/** Zamanlayıcı örneği: kullanıcı betiği (yalnızca yerel kabukta çalışır). */
export function createScriptSampleExtension(): ExtensionManifest {
  return createExtensionManifest({
    id: "zamanlayici",
    name: "Zamanlayıcı",
    icon: "⏱",
    desc: "Video sayfalarında saat gösterir. Yerel kabukta açık izinle çalışır.",
    kind: "script",
    matches: ["youtube.com"],
    permissionNote: "Bu betik yalnızca YouTube sayfalarında küçük bir saat gösterir. Sayfa içeriğine erişir.",
    script: "const el = document.createElement('div'); el.textContent = new Date().toLocaleTimeString('tr-TR'); el.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#000a;color:#fff;padding:6px 10px;border-radius:10px;font:13px system-ui'; document.documentElement.appendChild(el);",
    provider: "BabelOS örnek paketi",
  });
}
