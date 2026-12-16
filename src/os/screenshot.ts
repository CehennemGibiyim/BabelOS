import { useOS } from "./store";
import { tt } from "./i18n";

/* Ekran görüntüsü — tarayıcı ekran paylaşımı API'si ile gerçek ekran
 * yakalama. Kullanıcı tarayıcı onay dialogunu görür; iptal veya destek
 * gelmezse null döner (sessiz). Çıktı PNG data URL'idir. */

export async function captureScreen(): Promise<string | null> {
  try {
    if (!navigator.mediaDevices?.getDisplayMedia) return null;
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    // İlk karenin gelmesi için kısa bekleme.
    await new Promise((r) => window.setTimeout(r, 150));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || window.screen.width;
    canvas.height = video.videoHeight || window.screen.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    ctx.drawImage(video, 0, 0);
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    return canvas.toDataURL("image/png");
  } catch {
    // Kullanıcı iptal etti (NotAllowedError) veya desteklenmiyor.
    return null;
  }
}

/** Yakalanan PNG'yi sanal diske kaydeder. Dönen yol bildirim içindir. */
export function screenshotPath(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `/home/babel/Ekran Görüntüleri/ekran-${stamp}.png`;
}

/** Ekran görüntüsü al → sanal diske kaydet → bildir. Ortak giriş noktası
 *  (PrintScreen kısayolu ve Denetim Masası butonu aynı yolu kullanır). */
export async function takeScreenshot(): Promise<boolean> {
  const os = useOS.getState();
  const locale = os.settings.locale;
  const data = await captureScreen();
  if (!data) {
    os.notify(tt(locale, "shot.fail"), "", "📷", "warn");
    return false;
  }
  const dir = "/home/babel/Ekran Görüntüleri";
  os.makeDir(dir);
  const path = screenshotPath();
  if (!os.writePath(path, data)) {
    os.notify(tt(locale, "shot.saveFail"), "", "📷", "err");
    return false;
  }
  os.notify(tt(locale, "shot.saved"), path, "📷", "ok");
  return true;
}
