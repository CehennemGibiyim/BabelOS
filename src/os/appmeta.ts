import type { CSSProperties } from "react";
import type { AppDefinition } from "./types";
import machine from "../assets/machine.jpg";
import hypercore from "../assets/hypercore.jpg";
import horizon2027 from "../assets/scene-horizon.jpg";
import constellation2027 from "../assets/scene-constellation.jpg";
import gateway2027 from "../assets/scene-gateway.jpg";
import aetherPlanet from "../assets/planet-aether.jpg";
import nexusPlanet from "../assets/planet-nexus.jpg";
import singularityPlanet from "../assets/planet-singularity.jpg";
import infinityEngine from "../assets/engine-infinity.jpg";
import prismEngine from "../assets/engine-prism.jpg";
import pulseEngine from "../assets/engine-pulse.jpg";
import wallNight from "../assets/wallpaper-night.jpg";
import wallEmber from "../assets/wallpaper-ember.jpg";

export const APPS: AppDefinition[] = [
  { id: "assistant", name: "Babel Zeka", icon: "🜁", color: "from-violet-500 to-indigo-600", category: "ai", desc: "Sistemin beyni: sor, yazdır, kodla, planla.", w: 900, h: 620, desktop: true, dock: true },
  { id: "terminal", name: "Terminal", icon: "❯_", color: "from-slate-700 to-slate-900", category: "system", desc: "Gerçek kabuk: dosya sistemi, süreçler, zeka.", w: 860, h: 520, desktop: true, dock: true },
  { id: "files", name: "Dosyalar", icon: "🗂", color: "from-amber-400 to-orange-500", category: "tools", desc: "Sanal disk: klasörler, dosyalar, düzenleme.", w: 900, h: 560, desktop: true, dock: true },
  { id: "code", name: "Kod Stüdyosu", icon: "⌨", color: "from-emerald-500 to-teal-600", category: "dev", desc: "Yaz, çalıştır, önizle — JS ve HTML sandbox.", w: 940, h: 600, dock: true },
  { id: "forge", name: "Uygulama Fabrikası", icon: "⚗", color: "from-fuchsia-500 to-pink-600", category: "ai", desc: "Tek cümle ile uygulama üret ve kur.", w: 820, h: 600, desktop: true, dock: true },
  { id: "image", name: "Görüntü Stüdyosu", icon: "✦", color: "from-sky-500 to-blue-600", category: "media", desc: "Prompt'tan görsel üret, galeriye kaydet.", w: 860, h: 600, dock: true },
  { id: "store", name: "Mağaza", icon: "🛍", color: "from-amber-400 to-orange-600", category: "net", desc: "İmzalı eklenti kataloğu: incele, kur, güven.", w: 900, h: 640, desktop: true, dock: true },
  { id: "extensions", name: "Eklentiler", icon: "🧩", color: "from-emerald-500 to-cyan-600", category: "net", desc: "Tarayıcı eklentisi kur: .bext, kurallar, aç/kapat.", w: 880, h: 640, desktop: true, dock: true },
  { id: "browser", name: "Babel Web", icon: "◍", color: "from-cyan-500 to-sky-600", category: "net", desc: "Gömülü tarayıcı + okuma modu.", w: 960, h: 620, dock: true },
  { id: "writer", name: "Yazar", icon: "✎", color: "from-rose-400 to-red-500", category: "ai", desc: "Zeka destekli doküman ve metin editörü.", w: 880, h: 600, dock: true },
  { id: "weather", name: "Hava Durumu", icon: "⛅", color: "from-lime-400 to-emerald-500", category: "net", desc: "Open-Meteo ücretsiz API, anahtar yok.", w: 720, h: 540, dock: true },
  { id: "solitaire", name: "Solitaire", icon: "🃏", color: "from-emerald-500 to-green-700", category: "games", desc: "Klasik klondike kağıt oyunu.", w: 880, h: 660, dock: true },
  { id: "g2048", name: "2048", icon: "🔢", color: "from-amber-300 to-orange-500", category: "games", desc: "Kaydır, birleştir, 2048’i yap.", w: 660, h: 780, dock: true },
  { id: "minesweeper", name: "Mayın Tarlası", icon: "💣", color: "from-rose-500 to-red-700", category: "games", desc: "Mayınlardan kaç, tüm güvenli kareleri aç.", w: 560, h: 640, dock: true },
  { id: "arcade", name: "WASM Arcade", icon: "🕹", color: "from-indigo-400 to-violet-600", category: "games", desc: "Breakout — mantık WebAssembly’de.", w: 640, h: 560 },
  { id: "media", name: "Medya", icon: "🎬", color: "from-rose-500 to-purple-600", category: "media", desc: "Resim görüntüleyici + ses/video oynatıcı.", w: 880, h: 600, dock: true },
  { id: "calculator", name: "Hesap Makinesi", icon: "🧮", color: "from-teal-400 to-cyan-600", category: "tools", desc: "Dört işlem, yüzde ve işaret — klavye destekli.", w: 340, h: 500, desktop: true },
  { id: "calendar", name: "Takvim", icon: "📅", color: "from-red-400 to-rose-600", category: "tools", desc: "Ay, hafta ve yıl görünümü; klavye gezinmeli.", w: 460, h: 540, desktop: true },
  { id: "clock", name: "Saat", icon: "🕐", color: "from-indigo-400 to-blue-600", category: "tools", desc: "Yerel saat, dünya saatleri, geri sayım ve kronometre.", w: 420, h: 560, desktop: true },
  { id: "monitor", name: "Görev Yöneticisi", icon: "▤", color: "from-slate-500 to-zinc-700", category: "system", desc: "Süreçler, kaynaklar, çekirdek günlüğü.", w: 880, h: 580 },
  { id: "iso", name: "ISO Stüdyosu", icon: "⌸", color: "from-indigo-500 to-purple-700", category: "system", desc: "Gerçek ISO derleme kiti + CI + kurulum paketi.", w: 940, h: 620, desktop: true, dock: true },
  { id: "verify", name: "Test Merkezi", icon: "✔", color: "from-green-500 to-emerald-600", category: "system", desc: "Her bileşenin gerçekten çalıştığını kanıtla.", w: 800, h: 600, dock: true },
  { id: "docs", name: "El Kitabı", icon: "📘", color: "from-blue-500 to-indigo-600", category: "system", desc: "Mimari, kurulum, GitHub Pages, diller, ücretsiz API'ler.", w: 920, h: 640 },
  { id: "settings", name: "Ayarlar", icon: "⚙", color: "from-zinc-400 to-slate-600", category: "system", desc: "Windows tarzı ayar merkezi: görünüm, uygulamalar, AI ve sistem tercihleri.", w: 1120, h: 760 },
  { id: "control", name: "Denetim Masası", icon: "🗔", color: "from-sky-500 to-indigo-600", category: "system", desc: "Programlar ve Özellikler, Sistem, Görünüm, Ağ — klasik panel.", w: 900, h: 640, desktop: true },
];

export const appMeta = (id: string): AppDefinition => APPS.find((a) => a.id === id) ?? { id, name: id, icon: "▣", color: "from-slate-500 to-slate-700", category: "system", desc: "" };

/** Değer "url(" ile başlıyorsa görsel, değilse CSS gradyanıdır. */
export const ENGINES = { machine, hypercore };
export const EXTRA_ENGINES = { infinityEngine, prismEngine, pulseEngine };
export type EngineId = keyof typeof ENGINES | keyof typeof EXTRA_ENGINES;
export function isExtraEngine(key: string): key is keyof typeof EXTRA_ENGINES { return Object.prototype.hasOwnProperty.call(EXTRA_ENGINES, key); }
export const PLANET_SCENES = { aetherPlanet, nexusPlanet, singularityPlanet };
export type PlanetSceneId = keyof typeof PLANET_SCENES;
export function isPlanetScene(key: string): key is PlanetSceneId { return Object.prototype.hasOwnProperty.call(PLANET_SCENES, key); }
export const BRAND_SCENES = { horizon2027, constellation2027, gateway2027, ...PLANET_SCENES };
export type BrandSceneId = keyof typeof BRAND_SCENES;
export const LIVE_SCENES = { ...ENGINES, ...BRAND_SCENES, ...EXTRA_ENGINES };
export type LiveSceneId = keyof typeof LIVE_SCENES;
export function isBrandScene(key: string): key is BrandSceneId { return Object.prototype.hasOwnProperty.call(BRAND_SCENES, key); }

export function isEngine(key: string): key is LiveSceneId {
  return Object.prototype.hasOwnProperty.call(LIVE_SCENES, key);
}

export const WALLPAPERS: Record<string, string> = {
  aetherPlanet: `url(${aetherPlanet})`,
  nexusPlanet: `url(${nexusPlanet})`,
  singularityPlanet: `url(${singularityPlanet})`,
  infinityEngine: `url(${infinityEngine})`,
  prismEngine: `url(${prismEngine})`,
  pulseEngine: `url(${pulseEngine})`,
  horizon2027: `url(${horizon2027})`,
  constellation2027: `url(${constellation2027})`,
  gateway2027: `url(${gateway2027})`,
  machine: `url(${machine})`,
  hypercore: `url(${hypercore})`,
  babel: `url(${wallNight})`,
  ember: `url(${wallEmber})`,
  nebula: "linear-gradient(140deg,#0a0620 0%,#150a3a 35%,#06203a 70%,#03111a 100%)",
  forest: "linear-gradient(140deg,#04140f 0%,#0b2e24 40%,#0a1a2e 75%,#050a10 100%)",
  mono: "linear-gradient(140deg,#0a0a0c 0%,#15161a 50%,#08090b 100%)",
};

export function wallpaperStyle(value: string): CSSProperties {
  if (value.startsWith("url(")) {
    return { backgroundImage: value, backgroundSize: "cover", backgroundPosition: "center" };
  }
  return { background: value };
}
