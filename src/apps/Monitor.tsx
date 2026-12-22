import { useEffect, useMemo, useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { Bar, Panel } from "../ui/kit";
import { BABELD_API, apiBase } from "../os/babeld";

export function Monitor() {
  const t = useT();
  const { processes, log, kill, openApp, settings } = useOS();
  const [tick, setTick] = useState(0);
  const [hist, setHist] = useState<number[]>([]);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1200);
    return () => clearInterval(t);
  }, []);

  const load = useMemo(() => {
    const base = processes.length * 6.5 + (settings.ai.provider === "local" ? 8 : 22);
    return Math.min(96, base + Math.sin(tick / 3) * 9 + Math.random() * 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, processes.length, settings.ai.provider]);

  useEffect(() => {
    setHist((h) => [...h.slice(-59), load]);
  }, [load]);

  // babeld yalnız file:// kabuğunda (ISO/Electron) vardır; web demosunda yoktur.
  const local = apiBase() === BABELD_API;
  const [daemon, setDaemon] = useState<"checking" | "up" | "down">("checking");
  useEffect(() => {
    if (!local) return;
    let cancelled = false;
    fetch(BABELD_API.replace(/\/api$/, "/health"), { signal: AbortSignal.timeout(2000) })
      .then((r) => { if (!cancelled) setDaemon(r.ok ? "up" : "down"); })
      .catch(() => { if (!cancelled) setDaemon("down"); });
    return () => { cancelled = true; };
  }, [local]);

  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  const memPct = mem ? (mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100 : 42;

  return (
    <div className="h-full overflow-y-auto">
      <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-3">
        <Panel title={t("mon.cpu")}>
          <div className="mb-2 flex items-end gap-2">
            <span className="text-3xl font-light tabular-nums text-white/90">{load.toFixed(0)}</span>
            <span className="pb-1 text-white/40">%</span>
          </div>
          <div className="flex h-16 items-end gap-[2px]">
            {hist.map((v, i) => (
              <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-violet-600/40 to-teal-300/80" style={{ height: `${v}%` }} />
            ))}
          </div>
        </Panel>

        <Panel title={t("mon.mem")}>
          <div className="mb-2 flex items-end gap-2">
            <span className="text-3xl font-light tabular-nums text-white/90">{mem ? (mem.usedJSHeapSize / 1048576).toFixed(0) : Math.round(processes.length * 87)}</span>
            <span className="pb-1 text-white/40">MB</span>
          </div>
          <Bar value={memPct} tone="cyan" />
          <div className="mt-2 text-[11px] text-white/35">
            {mem ? t("mem.browser", { limit: (mem.jsHeapSizeLimit / 1048576).toFixed(0) }) : t("mon.mem.fallback")}
          </div>
        </Panel>

        <Panel title={t("mon.babeld")}>
          <div className="space-y-1.5 text-[12px] text-white/55">
            <div className="flex justify-between"><span>{t("mon.provider")}</span><b className="text-white/85">{settings.ai.provider}</b></div>
            <div className="flex justify-between"><span>model</span><b className="text-white/85">{settings.ai.puterModel || settings.ai.ollamaModel}</b></div>
            <div className="flex justify-between gap-2"><span>http</span><b className="font-mono text-white/85" data-babeld-status>{local ? `127.0.0.1:1777 · ${t(`mon.daemon.${daemon}`)}` : t("mon.daemon.web")}</b></div>
            <div className="flex justify-between"><span>fallback</span><b className="text-white/85">nucleus</b></div>
          </div>
          <div className="mt-3 flex gap-1.5">
            <button onClick={() => openApp("settings", { tab: "ai" })} className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
              {t("mon.configure")}
            </button>
            <button onClick={() => openApp("verify")} className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
              {t("mon.verify")}
            </button>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 px-4 pb-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={t("mon.procTable", { count: processes.length })}>
          <div className="overflow-hidden rounded-xl border border-white/[0.08]">
            <table className="w-full text-[12px]">
              <thead className="bg-white/[0.05] text-white/45">
                <tr>
                  <th className="p-2 text-left font-medium">PID</th>
                  <th className="p-2 text-left font-medium">{t("mon.th.process")}</th>
                  <th className="p-2 text-left font-medium">{t("mon.th.kind")}</th>
                  <th className="p-2 text-right font-medium">CPU</th>
                  <th className="p-2 text-right font-medium">RAM</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {processes.map((p) => (
                  <tr key={p.pid} className="border-t border-white/[0.06] text-white/70 hover:bg-white/[0.04]">
                    <td className="p-2 font-mono text-white/45">{p.pid}</td>
                    <td className="p-2">
                      <span className="mr-1.5">{p.icon}</span>
                      {p.title}
                    </td>
                    <td className="p-2 text-white/40">{p.kind}</td>
                    <td className="p-2 text-right tabular-nums">{(p.cpu + (tick % 3) * 0.4).toFixed(1)}%</td>
                    <td className="p-2 text-right tabular-nums">{p.mem}M</td>
                    <td className="p-2 text-right">
                      {p.pid > 100 && (
                        <button onClick={() => kill(p.pid)} className="rounded bg-red-500/15 px-2 py-0.5 text-[10.5px] text-red-300 hover:bg-red-500/35">
                          {t("mon.kill")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={t("mon.log")}>
          <div className="max-h-72 overflow-y-auto rounded-xl bg-black/40 p-2.5 font-mono text-[11px] leading-relaxed">
            {log.slice(-120).reverse().map((l, i) => (
              <div key={i} className="flex gap-2">
                <span className="text-white/25">{new Date(l.at).toLocaleTimeString(settings.locale, { hour12: false })}</span>
                <span className={l.level === "err" ? "text-red-300" : l.level === "warn" ? "text-amber-300" : l.level === "ok" ? "text-emerald-300" : l.level === "ai" ? "text-teal-200" : "text-slate-400"}>{l.msg}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
