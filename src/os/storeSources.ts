/* Harici mağaza kaynakları — Microsoft Store / Google Play / Chrome Web Store.
   Katalog aynaları çevrimdışı önbellektir; canlı iframe çoğu mağazanın çerçeve
   (X-Frame-Options / frame-ancestors) politikası nedeniyle engellenebilir — her
   zaman "yeni sekmede aç" sunulur. `web` alanı olan uygulamalar BabelOS'ta
   tarayıcı penceresinde çalıştırılabilir (PWA/web karşılığı). */

export type ExternalSourceId = "ms" | "play" | "cws";

export interface MirrorApp {
  name: string;
  desc: string;
  /** Mağaza sayfası (yeni sekmede açılır). */
  page: string;
  /** Web/PWA karşılığı — BabelOS'ta çalıştırılır. */
  web?: string;
}

export interface ExternalSource {
  id: ExternalSourceId;
  home: string;
  apps: MirrorApp[];
}

export const EXTERNAL_SOURCES: Record<ExternalSourceId, ExternalSource> = {
  ms: {
    id: "ms",
    home: "https://apps.microsoft.com/",
    apps: [
      { name: "WhatsApp", desc: "Mesajlaşma ve arama", page: "https://apps.microsoft.com/detail/9NKS4GK7RJXN", web: "https://web.whatsapp.com/" },
      { name: "Spotify", desc: "Müzik ve podcast", page: "https://apps.microsoft.com/detail/9NCBD5H2S757", web: "https://open.spotify.com/" },
      { name: "Netflix", desc: "Video akışı", page: "https://apps.microsoft.com/detail/9WZDNCRFJ3H2", web: "https://www.netflix.com/" },
      { name: "Discord", desc: "Topluluk ve sesli sohbet", page: "https://apps.microsoft.com/detail/9PLLW4R5J2QG", web: "https://discord.com/app" },
      { name: "Microsoft Teams", desc: "Toplantı ve iş birliği", page: "https://apps.microsoft.com/detail/9WZDNCRFJ0HL", web: "https://teams.microsoft.com/" },
      { name: "Notion", desc: "Notlar ve veritabanı", page: "https://apps.microsoft.com/detail/9NZ2Q1H0C2V0", web: "https://www.notion.so/" },
      { name: "Telegram Desktop", desc: "Hızlı mesajlaşma", page: "https://apps.microsoft.com/detail/9NT1R1C6HH6V", web: "https://web.telegram.org/" },
      { name: "Clipchamp", desc: "Video düzenleyici", page: "https://apps.microsoft.com/detail/9P1W4SHM1Z9N" },
    ],
  },
  play: {
    id: "play",
    home: "https://play.google.com/store/apps/",
    apps: [
      { name: "WhatsApp", desc: "Mesajlaşma", page: "https://play.google.com/store/apps/details?id=com.whatsapp", web: "https://web.whatsapp.com/" },
      { name: "Instagram", desc: "Fotoğraf ve hikâyeler", page: "https://play.google.com/store/apps/details?id=com.instagram.android", web: "https://www.instagram.com/" },
      { name: "Telegram", desc: "Bulut tabanlı mesajlaşma", page: "https://play.google.com/store/apps/details?id=org.telegram.messenger", web: "https://web.telegram.org/" },
      { name: "YouTube", desc: "Video platformu", page: "https://play.google.com/store/apps/details?id=com.google.android.youtube", web: "https://www.youtube.com/" },
      { name: "Spotify", desc: "Müzik akışı", page: "https://play.google.com/store/apps/details?id=com.spotify.music", web: "https://open.spotify.com/" },
      { name: "Netflix", desc: "Video akışı", page: "https://play.google.com/store/apps/details?id=com.netflix.mediaclient", web: "https://www.netflix.com/" },
      { name: "Discord", desc: "Topluluk sohbeti", page: "https://play.google.com/store/apps/details?id=com.discord", web: "https://discord.com/app" },
      { name: "Google Maps", desc: "Harita ve navigasyon", page: "https://play.google.com/store/apps/details?id=com.google.android.apps.maps", web: "https://maps.google.com/" },
    ],
  },
  cws: {
    id: "cws",
    home: "https://chromewebstore.google.com/",
    apps: [
      { name: "uBlock Origin", desc: "İçerik engelleyici", page: "https://chromewebstore.google.com/detail/ublock-origin/cjpalhdlnbpafiamejdnhcphjbkeiagm" },
      { name: "Dark Reader", desc: "Koyu okuma modu", page: "https://chromewebstore.google.com/detail/dark-reader/eimadpbcbknmbdooaiagfmoemaaofghe" },
      { name: "Grammarly", desc: "Yazım denetimi", page: "https://chromewebstore.google.com/detail/grammarly-grammar-checker/kbfnbcaeplbcioakkpcpgfkfankppdh", web: "https://www.grammarly.com/" },
      { name: "Loom", desc: "Ekran kaydı", page: "https://chromewebstore.google.com/detail/loom-for-chrome/coonecfnfkchpaghiphiipjgfpddhpf", web: "https://www.loom.com/" },
      { name: "Wappalyzer", desc: "Teknoloji tespiti", page: "https://chromewebstore.google.com/detail/wappalyzer/gppngmhokbngccgemaobebkmdcfjkodo" },
      { name: "ColorZilla", desc: "Renk seçici", page: "https://chromewebstore.google.com/detail/colorzilla/bhlhnicpbhfpbdmkodbjhffajffncbln" },
      { name: "Honey", desc: "İndirim kuponu", page: "https://chromewebstore.google.com/detail/honey/jneajpjnbklnhmfcokgfclnkfjmmpofe", web: "https://www.joinhoney.com/" },
      { name: "Wikipedia Arama", desc: "Arama çubuğu kısayolu", page: "https://chromewebstore.google.com/detail/wikipedia-search/lakjbmokmfnjnkdhgompjliiopfmbafo" },
    ],
  },
};

export const SOURCE_IDS: ExternalSourceId[] = ["ms", "play", "cws"];
