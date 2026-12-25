/**
 * Pencere küçük resmi: pencere DOM'unun statik klonu.
 *
 * Klon, genel bakış kartında ölçeklenerek gösterilir. Kopyalanan
 * kimlikler çakışmayı önlemek için silinir; iframe/webview/video/
 * canvas gibi canlı ya da ağır öğeler başlıklı yer tutucuyla
 * değişir. Konum/boyut/görünürlük stilleri kaynak pencereninkilerle
 * ezilmez — klon, sarmalayıcısının (wrap) alanını tam doldurur.
 */

/** Küçük resim ölçeği: çip genişliğinin pencerenin doğal genişliğine oranı. */
export function thumbnailScale(chipWidthPx: number, naturalWidth: number): number {
  if (!(chipWidthPx > 0) || !(naturalWidth > 0)) return 0;
  return chipWidthPx / naturalWidth;
}

/** Kaynak pencere düğümünden etkileşimsiz bir klon üretir. */
export function prepareWindowClone(source: HTMLElement, title: string): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.removeAttribute("id");
  clone.removeAttribute("inert");
  clone.removeAttribute("data-window-id");
  clone.removeAttribute("data-app-id");
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone.querySelectorAll("iframe, webview, video, canvas").forEach((el) => {
    const placeholder = document.createElement("div");
    placeholder.className = "ws-thumb-ph";
    placeholder.textContent = title;
    el.replaceWith(placeholder);
  });
  clone.style.left = "0px";
  clone.style.top = "0px";
  clone.style.width = "100%";
  clone.style.height = "100%";
  clone.style.display = "flex";
  clone.style.zIndex = "auto";
  clone.style.animation = "none";
  clone.style.transition = "none";
  clone.style.opacity = "1";
  clone.style.transform = "none";
  clone.style.pointerEvents = "none";
  return clone;
}
