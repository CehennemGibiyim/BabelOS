export type Phase = "bios" | "lang" | "setup" | "boot" | "login" | "desktop" | "sleep" | "off";

export type PowerMode = "restart" | "shutdown";

export interface FSNode {
  name: string;
  type: "dir" | "file";
  children?: Record<string, FSNode>;
  content?: string;
  modified: number;
}

/** Çöp kutusu kaydı: silinen öğe + orijinal konumu. */
export interface TrashItem {
  id: string;
  node: FSNode;
  origin: string;
  at: number;
}

/** Geri yükleme noktası — fs anlık görüntüsü (Kurtarma). */
export interface FsSnapshot {
  id: string;
  at: number;
  label: string;
  fs: FSNode;
}

export interface ProcessInfo {
  pid: number;
  appId: string;
  title: string;
  icon: string;
  startedAt: number;
  cpu: number;
  mem: number;
  kind: "system" | "user" | "ai";
}

export interface WindowState {
  id: string;
  pid: number;
  appId: string;
  title: string;
  icon: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  /** Çalışma alanı no (1..settings.workspaces); yoksa 1. */
  workspace?: number;
  props?: Record<string, unknown>;
}

export type ProviderId = "auto" | "puter" | "ollama" | "openai" | "local";

export interface AISettings {
  provider: ProviderId;
  /** Strict offline mode: only loopback Ollama or the embedded Nucleus fallback. */
  localOnly?: boolean;
  puterModel: string;
  ollamaUrl: string;
  ollamaModel: string;
  openaiModel: string;
  baseUrl: string;
  apiKey: string;
  temperature: number;
  tts: boolean;
}

export interface Settings {
  user: string;
  /** İlk açılış sihirbazı tamamlandı/atlandı mı; eski kurulumlarda yüklemede true'ya yükseltilir. */
  onboardingCompleted?: boolean;
  /** Son açılan uygulamalar (MRU, en yeni başta); Başlat menüsünde gösterilir. */
  recentApps?: string[];
  /** Uygulama başına son kullanılan yollar/adresler (dock atlama listeleri). */
  recentFiles?: Record<string, string[]>;
  /** Tarayıcı yer işaretleri (en yeni üstte). */
  bookmarks?: string[];
  /** Hesap Makinesi işlem geçmişi (en yeni başta, en fazla 20 kayıt). */
  calcHistory?: { expr: string; result: string }[];
  calcMemory?: number;
  /** Başlat "Sabitlenenler" uygulama kimlikleri (custom: önekiyle); tanımsızsa varsayılan liste. */
  startPinnedApps?: string[];
  /** Babel barı sabit uygulama kimlikleri; tanımsızsa varsayılan liste. */
  dockPinnedApps?: string[];
  /** Çekirdek'ten masaüstüne sürüklenerek eklenen masaüstü simge kimlikleri. */
  desktopExtraShortcuts?: string[];
  /** Dosyalar kenar çubuğundaki sık kullanılan klasör yolları (mutlak, sanal disk). */
  favoriteFolders?: string[];
  /** Çalışma alanı özel adları (dizin n-1 → n. masaüstünün adı); boşsa varsayılan etiket. */
  workspaceNames?: string[];
  wallpaper: string;
  /** Slayt gösterisi aralığı (dakika; 0 = kapalı). */
  wallpaperRotateMin: number;
  accent: string;
  effects: boolean;
  motionSpeed: number;
  showIcons: boolean;
  showClock: boolean;
  /** Dünya saatlerinde gösterilen şehir kimlikleri (WORLD_CITIES sırasıyla). */
  worldClockCities?: string[];
  /** Sessiz saatler: bildirim geçmişini korur, açılır bildirimleri susturur. */
  quietNotifications?: boolean;
  /** Zamanlanmış sessiz saatler etkin mi (aşağıdaki aralığa göre). */
  quietHoursEnabled?: boolean;
  /** Sessiz aralığın başlangıcı (gün içi dakika, 0–1439). */
  quietStartMin?: number;
  /** Sessiz aralığın bitişi (gün içi dakika, 0–1439). */
  quietEndMin?: number;
  /** Saat biçimi: true = 24 saat, false = 12 saat (AM/PM). */
  clock24: boolean;
  /** Arayüz ölçeği (erişilebilirlik — büyük metin): 0.8–1.5. */
  uiScale: number;
  /** Masaüstü kısayol simgesi boyutu (Denetim Masası → Ekran). */
  iconSize?: "small" | "medium" | "large";
  /** Otomatik ikon yerleşimi kapalıysa elle sıralanan masaüstü kısayolları. */
  autoArrangeIcons?: boolean;
  desktopIconOrder?: string[];
  desktopSort?: "default" | "name";
  startMenuPosition?: "left" | "center" | "right";
  /** Windows-style taskbar icon alignment. */
  dockAlignment?: "left" | "center";
  dockAutoHide?: boolean;
  /** Per-app visual overrides, using only bundled BabelOS icon assets. */
  appIconOverrides?: Record<string, string>;
  /** Per-desktop-shortcut display names; empty entries fall back to localized defaults. */
  desktopShortcutNames?: Record<string, string>;
  /** Shortcuts hidden from the desktop without uninstalling their apps. */
  hiddenDesktopShortcuts?: string[];
  /** Tema: koyu (varsayılan), aydınlık veya sistem tercihi. */
  theme: "dark" | "light" | "system";
  /** Ekran parlaklığı 0.4–1 (hızlı ayarlar). */
  brightness: number;
  /** Aktif çalışma alanı sayısı (1–4). */
  workspaces: number;
  locale: string;
  /** XKB klavye düzeni (ör. tr, us, de) — dil değişince otomatik güncellenir. */
  kbLayout: string;
  ai: AISettings;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  icon: string;
  tone: "info" | "ok" | "warn" | "err";
  at: number;
  /** Bildirim merkezi açıldığında okundu işaretlenir (rozet sayısı). */
  read?: boolean;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
  at?: number;
  model?: string;
  provider?: string;
  ms?: number;
}

export interface AppDefinition {
  id: string;
  name: string;
  icon: string;
  color: string;
  category: "ai" | "dev" | "system" | "media" | "net" | "tools" | "games";
  desc: string;
  w?: number;
  h?: number;
  desktop?: boolean;
  dock?: boolean;
}
