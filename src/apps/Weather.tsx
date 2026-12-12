import { useState } from "react";
import { useOS } from "../os/store";
import { Btn, Panel } from "../ui/kit";

interface Geo {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

const CODES: Record<number, { t: string; i: string }> = {
  0: { t: "açık", i: "☀️" },
  1: { t: "az bulutlu", i: "🌤" },
  2: { t: "parçalı bulutlu", i: "⛅" },
  3: { t: "kapalı", i: "☁️" },
  45: { t: "sisli", i: "🌫" },
  48: { t: "kırağılı sis", i: "🌫" },
  51: { t: "hafif çiseleme", i: "🌦" },
  61: { t: "hafif yağmur", i: "🌧" },
  63: { t: "yağmur", i: "🌧" },
  65: { t: "şiddetli yağmur", i: "⛈" },
  71: { t: "hafif kar", i: "🌨" },
  75: { t: "kar", i: "❄️" },
  80: { t: "sağanak", i: "🌦" },
  95: { t: "gök gürültülü", i: "⛈" },
};

export function Weather() {
  const { notify } = useOS();
  const [city, setCity] = useState("İstanbul");
  const [geo, setGeo] = useState<Geo | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = async (q: string) => {
    setBusy(true);
    setErr("");
    try {
      const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=tr&format=json`);
      const gj = (await g.json()) as { results?: Geo[] };
      if (!gj.results?.length) {
        setErr(`"${q}" için yer bulunamadı.`);
        setBusy(false);
        return;
      }
      const place = gj.results[0];
      setGeo(place);
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&hourly=temperature_2m&forecast_days=6&timezone=auto`,
      );
      setData((await r.json()) as Record<string, unknown>);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "ağ hatası");
      notify("Hava Durumu", "Open-Meteo'ya ulaşılamadı", "⛅", "err");
    } finally {
      setBusy(false);
    }
  };

  const cur = (data?.current ?? {}) as Record<string, number>;
  const daily = (data?.daily ?? {}) as Record<string, (number | string)[]>;
  const code = CODES[cur.weather_code ?? 0] ?? { t: "—", i: "🌡" };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-white/[0.07] px-4 py-3">
        <h2 className="text-[15px] font-semibold text-white/90">⛅ Hava Durumu</h2>
        <p className="text-[12px] text-white/45">Open-Meteo — API anahtarı istemeyen, tamamen ücretsiz servis. BabelOS'ta ücretli servis yoktur.</p>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex gap-2">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void load(city)}
            className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13.5px]"
            placeholder="Şehir ara..."
          />
          <Btn variant="primary" onClick={() => void load(city)} disabled={busy}>
            {busy ? "◌" : "Getir"}
          </Btn>
        </div>

        {err && <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-[12.5px] text-red-200">{err}</div>}

        {geo && data && (
          <>
            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-sky-500/15 to-violet-500/10 p-4">
              <div className="text-5xl">{code.i}</div>
              <div>
                <div className="text-4xl font-light tabular-nums text-white/90">{cur.temperature_2m}°</div>
                <div className="text-[13px] text-white/60">
                  {geo.name}, {geo.country} · {code.t}
                </div>
                <div className="text-[11.5px] text-white/40">
                  hissedilen {cur.apparent_temperature}° · nem %{cur.relative_humidity_2m} · rüzgâr {cur.wind_speed_10m} km/s
                </div>
              </div>
              <div className="ml-auto text-right font-mono text-[10.5px] text-white/35">
                {geo.latitude.toFixed(3)}, {geo.longitude.toFixed(3)}
                <br />
                open-meteo.com
              </div>
            </div>

            <Panel title="6 günlük tahmin">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {daily.time?.slice(0, 6).map((raw, i: number) => {
                  const d = String(raw);
                  const c = CODES[daily.weather_code?.[i] as number] ?? { t: "—", i: "🌡" };
                  return (
                    <div key={d} className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 text-center">
                      <div className="text-[11px] text-white/40">{new Date(d).toLocaleDateString("tr-TR", { weekday: "short" })}</div>
                      <div className="my-1 text-2xl">{c.i}</div>
                      <div className="text-[12px] tabular-nums text-white/80">{daily.temperature_2m_max?.[i]}°</div>
                      <div className="text-[10.5px] tabular-nums text-white/35">{daily.temperature_2m_min?.[i]}°</div>
                    </div>
                  );
                })}
              </div>
            </Panel>
          </>
        )}

        {!data && !busy && !err && (
          <Panel title="Nasıl çalışır">
            <div className="text-[12px] leading-relaxed text-white/50">
              BabelOS harici ücretli API'lere bağımlı değildir. Konum için Open-Meteo geocoding, veri için ücretsiz forecast uç noktası kullanılır — hiçbir anahtar gerekmez.
              Terminal'den de deneyebilirsin: <code className="rounded bg-white/10 px-1.5 py-0.5">curl https://api.open-meteo.com/v1/forecast?latitude=41.0&amp;longitude=29.0&amp;current=temperature_2m</code>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
