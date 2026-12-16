/* Yazılım güncelleme kontrolü — GitHub Releases latest sürümü ile yerel
 * sürümü karşılaştırır. Çevrimdışı/hata durumunda sessizce null döner
 * (güncelleme zorunlu değildir; kullanıcı Ayarlar → Güncelleme'den tekrar
 * deneyebilir). */

export interface UpdateInfo {
  version: string;
  url: string;
  publishedAt?: string;
}

/** Semver benzeri karşılaştırma: a > b → 1, eşit → 0, a < b → -1.
 *  "v" öneki ve eksik parçalar tolere edilir; sayısal olmayan parçalar 0 sayılır. */
export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

const RELEASES_API = "https://api.github.com/repos/CehennemGibiyim/BabelOS/releases/latest";

/** Yerel `current` sürümünden yeni bir yayın varsa bilgi döner; yoksa null. */
export async function checkUpdate(current: string): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
      // Tarayıcı önbelleği güncelleme kontrolünü bayatlatmasın.
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { tag_name?: string; html_url?: string; published_at?: string };
    const version = (data.tag_name ?? "").replace(/^v/i, "");
    if (!version || compareSemver(version, current) <= 0) return null;
    return {
      version,
      url: data.html_url ?? "https://github.com/CehennemGibiyim/BabelOS/releases",
      publishedAt: data.published_at,
    };
  } catch {
    // Çevrimdışı ya da API engeli — güncelleme kontrolü sessizce düşer.
    return null;
  }
}
