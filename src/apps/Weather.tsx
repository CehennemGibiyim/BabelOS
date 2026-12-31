import { useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { Btn, Panel } from "../ui/kit";
import { convertTemp, formatTemp, hourLabel, nextHours, tempFraction, type TempUnit } from "../os/weatherHourly";

interface Geo {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
}

const CODES: Record<number, { t: string; i: string }> = {
  0: { t: "wx.cond.0", i: "☀️" },
  1: { t: "wx.cond.1", i: "🌤" },
  2: { t: "wx.cond.2", i: "⛅" },
  3: { t: "wx.cond.3", i: "☁️" },
  45: { t: "wx.cond.45", i: "🌫" },
  48: { t: "wx.cond.48", i: "🌫" },
  51: { t: "wx.cond.51", i: "🌦" },
  61: { t: "wx.cond.61", i: "🌧" },
  63: { t: "wx.cond.63", i: "🌧" },
  65: { t: "wx.cond.65", i: "⛈" },
  71: { t: "wx.cond.71", i: "🌨" },
  75: { t: "wx.cond.75", i: "❄️" },
  80: { t: "wx.cond.80", i: "🌦" },
  95: { t: "wx.cond.95", i: "⛈" },
};

export function Weather() {
  const t = useT();
  const { notify, settings } = useOS();
  const [city, setCity] = useState("İstanbul");
  const [geo, setGeo] = useState<Geo | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [unit, setUnit] = useState<TempUnit>("C");

  const load = async (q: string) => {
    setBusy(true);
    setErr("");
    try {
      const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=tr&format=json`);
      const gj = (await g.json()) as { results?: Geo[] };
      if (!gj.results?.length) {
        setErr(t("wx.notFound", { q }));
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
      setErr(e instanceof Error ? e.message : t("wx.netError"));
      notify(t("app.weather"), t("wx.unreachable"), "⛅", "err");
    } finally {
      setBusy(false);
    }
  };

  const cur = (data?.current ?? {}) as Record<string, number>;
  const daily = (data?.daily ?? {}) as Record<string, (number | string)[]>;
  const hourly = (data?.hourly ?? {}) as Record<string, (number | string)[]>;
  const hours = nextHours(hourly.time ?? [], hourly.temperature_2m ?? [], new Date());
  const hourLo = hours.length ? Math.min(...hours.map((h) => h.temp)) : 0;
  const hourHi = hours.length ? Math.max(...hours.map((h) => h.temp)) : 1;
  const code = CODES[cur.weather_code ?? 0] ?? { t: "—", i: "🌡" };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex shrink-0 items-start gap-3 border-b border-white/[0.07] px-4 py-3">
        <div>
          <h2 className="text-[15px] font-semibold text-white/90">⛅ {t("app.weather")}</h2>
          <p className="text-[12px] text-white/45">{t("wx.about")}</p>
        </div>
        <div className="ms-auto flex shrink-0 gap-1" role="group" aria-label={t("wx.unit")}>
          {(["C", "F"] as const).map((u) => (
            <button
              key={u}
              onClick={() => setUnit(u)}
              aria-pressed={unit === u}
              data-testid={`wx-unit-${u.toLowerCase()}`}
              className={`rounded-lg px-2.5 py-1 text-[12px] ${unit === u ? "bg-sky-500/30 font-semibold text-white" : "bg-white/[0.07] text-white/50 hover:bg-white/[0.12]"}`}
            >
              °{u}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex gap-2">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void load(city)}
            className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-[13.5px]"
            placeholder={t("wx.search.ph")}
          />
          <Btn variant="primary" onClick={() => void load(city)} disabled={busy}>
            {busy ? "◌" : t("wx.fetch")}
          </Btn>
        </div>

        {err && <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-[12.5px] text-red-200">{err}</div>}

        {geo && data && (
          <>
            <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-gradient-to-br from-sky-500/15 to-violet-500/10 p-4">
              <div className="text-5xl">{code.i}</div>
              <div>
                <div className="text-4xl font-light tabular-nums text-white/90" data-testid="wx-current">
                  {cur.temperature_2m != null ? formatTemp(cur.temperature_2m, unit) : "—"}
                </div>
                <div className="text-[13px] text-white/60">
                  {geo.name}, {geo.country} · {code.t.startsWith("wx.cond.") ? t(code.t) : code.t}
                </div>
                <div className="text-[11.5px] text-white/40">
                  {t("wx.feels", {
                    temp: cur.apparent_temperature != null ? Math.round(convertTemp(cur.apparent_temperature, unit)) : "—",
                    hum: cur.relative_humidity_2m,
                    wind: cur.wind_speed_10m,
                  })}
                </div>
              </div>
              <div className="ml-auto text-right font-mono text-[10.5px] text-white/35">
                {geo.latitude.toFixed(3)}, {geo.longitude.toFixed(3)}
                <br />
                open-meteo.com
              </div>
            </div>

            <Panel title={t("wx.forecast")}>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {daily.time?.slice(0, 6).map((raw, i: number) => {
                  const d = String(raw);
                  const c = CODES[daily.weather_code?.[i] as number] ?? { t: "—", i: "🌡" };
                  return (
                    <div key={d} className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 text-center">
                      <div className="text-[11px] text-white/40">{new Date(d).toLocaleDateString(settings.locale, { weekday: "short" })}</div>
                      <div className="my-1 text-2xl">{c.i}</div>
                      <div className="text-[12px] tabular-nums text-white/80">{formatTemp(Number(daily.temperature_2m_max?.[i] ?? 0), unit)}</div>
                      <div className="text-[10.5px] tabular-nums text-white/35">{formatTemp(Number(daily.temperature_2m_min?.[i] ?? 0), unit)}</div>
                    </div>
                  );
                })}
              </div>
            </Panel>

            {hours.length > 0 && (
              <Panel title={t("wx.hourly")}>
                <div data-hourly className="flex gap-1.5 overflow-x-auto pb-1">
                  {hours.map((h) => (
                    <div key={h.time} data-hour={h.time} className="flex w-11 shrink-0 flex-col items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] px-1 py-2">
                      <span className="text-[10px] text-white/40">{hourLabel(h.hour)}</span>
                      <span className="flex h-10 items-end">
                        <span className="w-2 rounded-sm bg-gradient-to-t from-sky-400/60 to-amber-300/80" style={{ height: `${4 + tempFraction(h.temp, hourLo, hourHi) * 32}px` }} />
                      </span>
                      <span className="text-[11px] tabular-nums text-white/80">{formatTemp(h.temp, unit)}</span>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
          </>
        )}

        {!data && !busy && !err && (
          <Panel title={t("how.panel")}>
            <div className="text-[12px] leading-relaxed text-white/50">
              {t("wx.how.text")} <code className="rounded bg-white/10 px-1.5 py-0.5">curl https://api.open-meteo.com/v1/forecast?latitude=41.0&amp;longitude=29.0&amp;current=temperature_2m</code>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
