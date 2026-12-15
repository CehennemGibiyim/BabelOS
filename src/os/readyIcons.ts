/**
 * Hazır içerik ikonları — özgün, uygulamaya özgü SVG seti.
 *
 * Her ikon 128×128 viewBox üzerinde kendi karo rengini, formunu ve
 * konseptini taşır (kural: iki ikon birbirine benzemeyecek).
 * `icon` alanı bu SVG'lerin data-URI'si olarak hazır panellere ve
 * kurulan uygulamaların masaüstü kısayollarına gider; emoji gelen
 * paket ikonları Glyph/AppIcon'da olduğu gibi korunur.
 */

const svg = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${body}</svg>`)}`;

/** Uygulama ikonları (Ayarlar → Hazır uygulamalar). */
export const READY_APP_ICONS: Record<string, string> = {
  // Yapılacaklar — mavi karo, iki görev satırı: biri tikli, biri boş.
  "yapilacaklar": svg(`
    <defs><linearGradient id="y" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#1e40af"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#y)"/>
    <rect x="24" y="34" width="80" height="26" rx="8" fill="#fff" opacity=".95"/>
    <rect x="24" y="68" width="80" height="26" rx="8" fill="#fff" opacity=".55"/>
    <path d="M32 47l6 6 12-13" stroke="#2563eb" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M34 76h40" stroke="#93c5fd" stroke-width="6" stroke-linecap="round"/>`),

  // Odak Sayacı — turuncu karo, pasta/halka geri sayım dilimi.
  "odak-sayaci": svg(`
    <defs><linearGradient id="o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f97316"/><stop offset="1" stop-color="#c2410c"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#o)"/>
    <circle cx="64" cy="66" r="34" fill="none" stroke="#fff" stroke-width="10" opacity=".35"/>
    <path d="M64 32a34 34 0 0 1 29.4 51L64 66Z" fill="#fff"/>
    <rect x="58" y="16" width="12" height="12" rx="3" fill="#fff"/>
    <circle cx="64" cy="66" r="7" fill="#fff"/>`),

  // Hesap Makinesi — koyu yeşil karo, ekran şeridi + tuş ızgarası.
  "hesap-makinesi": svg(`
    <defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10b981"/><stop offset="1" stop-color="#065f46"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#h)"/>
    <rect x="28" y="26" width="72" height="22" rx="6" fill="#022c22"/>
    <rect x="60" y="32" width="34" height="10" rx="4" fill="#6ee7b7"/>
    <g fill="#fff">
      <rect x="28" y="58" width="18" height="14" rx="5"/><rect x="55" y="58" width="18" height="14" rx="5"/><rect x="82" y="58" width="18" height="14" rx="5"/>
      <rect x="28" y="80" width="18" height="14" rx="5"/><rect x="55" y="80" width="18" height="14" rx="5"/>
      <rect x="82" y="80" width="18" height="14" rx="5" opacity=".55"/>
      <rect x="28" y="102" width="45" height="10" rx="5" opacity=".75"/>
      <rect x="82" y="102" width="18" height="10" rx="5" opacity=".55"/>
    </g>`),

  // Çizim Tahtası — pembe karo, beyaz tuval + renkli fırça vuruşları.
  "cizim-tahtasi": svg(`
    <defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ec4899"/><stop offset="1" stop-color="#9d174d"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#c)"/>
    <rect x="24" y="30" width="80" height="60" rx="10" fill="#fff"/>
    <path d="M34 74c10-22 22 6 32-12s18 2 28-14" stroke="#f43f5e" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M34 56c8-8 16 4 24-4" stroke="#3b82f6" stroke-width="7" fill="none" stroke-linecap="round"/>
    <circle cx="88" cy="44" r="7" fill="#facc15"/>
    <path d="M62 98l14-16 8 8-14 16-11 3z" fill="#1e293b"/>
    <path d="M76 82l8 8" stroke="#f8fafc" stroke-width="3"/>`),

  // Not Defteri — amber karo, spiral ciltli beyaz sayfa + çizgiler.
  "not-defteri": svg(`
    <defs><linearGradient id="n" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#n)"/>
    <rect x="36" y="24" width="66" height="80" rx="8" fill="#fff"/>
    <g stroke="#93c5fd" stroke-width="5" stroke-linecap="round">
      <path d="M48 44h42"/><path d="M48 60h42"/><path d="M48 76h30"/>
    </g>
    <g stroke="#78350f" stroke-width="6" stroke-linecap="round" fill="none">
      <path d="M40 32h-12"/><path d="M40 52h-12"/><path d="M40 72h-12"/><path d="M40 92h-12"/>
    </g>
    <path d="M84 84l10 10" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>
    <path d="M94 84l-10 10" stroke="#ef4444" stroke-width="7" stroke-linecap="round"/>`),
};

/** Eklenti ikonları (Eklentiler → Hazır eklentiler). */
export const READY_EXT_ICONS: Record<string, string> = {
  // Temiz Oku — camgöbeği karo, metin satırları + büyüteç.
  "temiz-oku": svg(`
    <defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06b6d4"/><stop offset="1" stop-color="#0e7490"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#t)"/>
    <g stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".9">
      <path d="M26 40h50"/><path d="M26 58h38"/><path d="M26 76h44"/><path d="M26 94h30"/>
    </g>
    <circle cx="86" cy="82" r="20" fill="none" stroke="#fef08a" stroke-width="8"/>
    <path d="M100 96l14 14" stroke="#fef08a" stroke-width="9" stroke-linecap="round"/>`),

  // Koyu Mod — gece lacivert karo, hilal + yıldızlar.
  "koyu-mod": svg(`
    <defs><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#312e81"/><stop offset="1" stop-color="#0f172a"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#k)"/>
    <path d="M78 96a38 38 0 0 1-8-75 44 44 0 1 0 8 75z" fill="#fde68a"/>
    <g fill="#fff">
      <path d="M96 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>
      <path d="M30 88l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".85"/>
    </g>`),

  // Video Odak — mor karo, oynatma çerçevesi + odak köşeleri.
  "video-odak": svg(`
    <defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#5b21b6"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#v)"/>
    <g stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round">
      <path d="M28 44V34a6 6 0 0 1 6-6h12"/><path d="M82 28h12a6 6 0 0 1 6 6v10"/>
      <path d="M100 84v10a6 6 0 0 1-6 6H82"/><path d="M46 100H34a6 6 0 0 1-6-6V84"/>
    </g>
    <rect x="42" y="46" width="44" height="36" rx="8" fill="#fff" opacity=".95"/>
    <path d="M58 56l14 8-14 8z" fill="#7c3aed"/>`),

  // Zamanlayıcı — mercan karo, kronometre (taç + ibre).
  "zamanlayici": svg(`
    <defs><linearGradient id="z" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f43f5e"/><stop offset="1" stop-color="#9f1239"/></linearGradient></defs>
    <rect width="128" height="128" rx="28" fill="url(#z)"/>
    <rect x="54" y="14" width="20" height="12" rx="4" fill="#fff"/>
    <rect x="88" y="26" width="16" height="10" rx="4" fill="#fff" transform="rotate(38 88 26)"/>
    <circle cx="64" cy="72" r="38" fill="#fff" opacity=".95"/>
    <circle cx="64" cy="72" r="30" fill="none" stroke="#ffe4e6" stroke-width="4"/>
    <path d="M64 50v22l16 10" stroke="#9f1239" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="64" cy="72" r="6" fill="#9f1239"/>`),
};

/** Hazır içerik id'sinin data-URI ikonunu alır (uygulama → eklenti sırasıyla). */
export function readyIcon(id: string): string | undefined {
  return READY_APP_ICONS[id] ?? READY_EXT_ICONS[id];
}
