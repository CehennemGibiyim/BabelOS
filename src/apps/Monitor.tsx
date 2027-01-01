import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import { Bar, Panel } from "../ui/kit";
import { BABELD_API, apiBase } from "../os/babeld";
import { DEFAULT_PROC_SORT, fetchHostProcesses, nextProcSort, rssLabel, sortProcesses, terminateHostProcess, type HostProcess, type ProcSort, type ProcSortKey } from "../os/processes";
import { perfSeriesPath, perfStats, pushPerfSample, type PerfSample } from "../os/perfHistory";
import { fetchStartupEntries, setStartupEnabled, type StartupEntry } from "../os/startup";
import { settingsTextMatches } from "../os/settingsSearch";
import type { WindowState } from "../os/types";

export function Monitor({ win }: { win?: WindowState }) {
  const t = useT();
  const { processes, log, kill, openApp, settings, notify } = useOS();
  const [tick, setTick] = useState(0);
  const [hist, setHist] = useState<number[]>([]);
  // Süreç araması: kabuk + ana bilgisayar tablolarını aynı sorguyla süzer.
  const [procQuery, setProcQuery] = useState("");
  // Sütun sıralaması: kabuk + ana bilgisayar tabloları aynı durumu paylaşır.
  const [procSort, setProcSort] = useState<ProcSort>(DEFAULT_PROC_SORT);

  /* Dock atlama listesinden "Başlangıç uygulamaları" ile açıldıysa
     paneli görünüme kaydır (bir kez). */
  const panelGoal = win?.props?.panel === "startup" ? "startup" : null;
  const winId = win?.id;
  useEffect(() => {
    if (!panelGoal || !winId) return;
    const el = document.querySelector<HTMLElement>(`[data-window-id="${CSS.escape(winId)}"] [data-${panelGoal}]`);
    el?.scrollIntoView({ block: "start" });
  }, [panelGoal, winId]);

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

  // Ana bilgisayar süreçleri (babeld): yalnız yerel kabukta; web demosunda dürüst not gösterilir.
  const [hostProcs, setHostProcs] = useState<HostProcess[] | null>(null);
  const [hostTotal, setHostTotal] = useState(0);
  const [hostError, setHostError] = useState<string | null>(null);
  const [hostBusy, setHostBusy] = useState<number | null>(null);
  const hostBusyRef = useRef(false);

  // Başlangıç uygulamaları (babeld autostart kayıtları): yalnız yerel kabukta.
  const [startupEntries, setStartupEntries] = useState<StartupEntry[] | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [startupBusy, setStartupBusy] = useState<string | null>(null);

  const loadStartup = useCallback(async () => {
    const res = await fetchStartupEntries();
    if (res.available) {
      setStartupEntries(res.entries);
      setStartupError(null);
    } else {
      setStartupError(res.error ?? "unavailable");
    }
  }, []);

  useEffect(() => {
    if (!local) return;
    void loadStartup();
  }, [local, loadStartup]);

  const toggleStartup = async (entry: StartupEntry) => {
    setStartupBusy(entry.id);
    setStartupError(null);
    const result = await setStartupEnabled(entry.id, !entry.enabled);
    setStartupBusy(null);
    if (!result.ok) {
      setStartupError(result.error || t("mon.startupToggleFailed"));
    } else {
      void loadStartup();
    }
  };

  // Performans geçmişi örnekleri: yerel kabukta babeld sistem toplamları, web demosunda örnek seri.
  const [perf, setPerf] = useState<PerfSample[]>([]);

  const loadHost = useCallback(async () => {
    if (hostBusyRef.current) return;
    const res = await fetchHostProcesses();
    if (hostBusyRef.current) return;
    if (res.available) {
      setHostProcs(res.processes);
      setHostTotal(res.total);
      setHostError(null);
      const sys = res.system;
      if (sys && (sys.cpuPercent !== null || sys.memPercent !== null)) {
        setPerf(prev => pushPerfSample(prev, { at: Date.now(), cpu: sys.cpuPercent, mem: sys.memPercent }));
      }
    } else {
      setHostError(res.error ?? "unavailable");
    }
  }, []);

  useEffect(() => {
    if (!local) return;
    void loadHost();
    const id = setInterval(() => void loadHost(), 3000);
    return () => clearInterval(id);
  }, [local, loadHost]);

  const endHostProcess = async (proc: HostProcess) => {
    if (hostBusyRef.current) return;
    if (!confirm(t("mon.hostKillConfirm", { name: proc.name, pid: String(proc.pid) }))) return;
    hostBusyRef.current = true;
    setHostBusy(proc.pid);
    setHostError(null);
    try {
      const result = await terminateHostProcess(proc.pid);
      if (!result.ok) {
        setHostError(result.error || t("mon.hostKillFailed"));
      } else {
        notify(t("mon.hostKilling"), `${proc.name} (${proc.pid})`, "⛔", "warn");
      }
    } finally {
      hostBusyRef.current = false;
      setHostBusy(null);
      void loadHost();
    }
  };

  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  const memPct = mem ? (mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100 : 42;

  // Web demosunda örnek serisi CPU tikiyle beslenir (panelde rozetle işaretlenir).
  useEffect(() => {
    if (local) return;
    setPerf(prev => pushPerfSample(prev, { at: Date.now(), cpu: load, mem: memPct }));
    // memPct her render'da yeniden hesaplanır; örnek anı `load` değişimidir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, local]);

  const cpuPath = perfSeriesPath(perf, "cpu", 600, 150);
  const memPath = perfSeriesPath(perf, "mem", 600, 150);
  const stats = perfStats(perf);
  const filteredProcesses = processes.filter((p) =>
    settingsTextMatches(`${p.title} ${p.kind} ${p.pid}`, procQuery),
  );
  const filteredHostProcs = hostProcs
    ? hostProcs.filter((proc) => settingsTextMatches(`${proc.name} ${proc.user} ${proc.pid}`, procQuery))
    : null;
  const sortedProcesses = sortProcesses(filteredProcesses, procSort, (p, k) =>
    k === "pid" ? p.pid : k === "name" ? p.title : k === "cpu" ? p.cpu : p.mem,
  );
  const sortedHostProcs = filteredHostProcs
    ? sortProcesses(filteredHostProcs, procSort, (p, k) =>
        k === "pid" ? p.pid : k === "name" ? p.name : k === "cpu" ? p.cpuPercent : p.rssKb,
      )
    : null;
  // Sıralanabilir sütun başlığı: tıklama yönü çevirir/değiştirir, aktif sütun okla işaretli.
  const sortTh = (key: ProcSortKey, label: string, testId: string, align: "left" | "right" = "left") => (
    <th
      className={`p-2 font-medium ${align === "right" ? "text-right" : "text-left"}`}
      aria-sort={procSort.key === key ? (procSort.dir === 1 ? "ascending" : "descending") : undefined}
    >
      <button
        type="button"
        data-testid={testId}
        aria-label={t("mon.sortBy", { col: label })}
        onClick={() => setProcSort((s) => nextProcSort(s, key))}
        className={`inline-flex items-center gap-1 hover:text-white ${align === "right" ? "flex-row-reverse" : ""}`}
      >
        {label}
        {procSort.key === key && (
          <span aria-hidden="true" className="text-[8px]">{procSort.dir === 1 ? "▲" : "▼"}</span>
        )}
      </button>
    </th>
  );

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

      <div className="px-4 pb-3">
        <Panel
          title={t("mon.perf")}
          right={!local ? <span className="text-[10px] text-white/35">{t("mon.perfDemo")}</span> : undefined}
        >
          <div data-perf-chart data-perf-points={perf.length}>
            {perf.length ? (
              <>
                <svg viewBox="0 0 600 150" preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label={t("mon.perf")}>
                  {[25, 50, 75].map(p => (
                    <line key={p} x1={0} x2={600} y1={150 - (p / 100) * 150} y2={150 - (p / 100) * 150} stroke="#ffffff" strokeOpacity={0.07} strokeWidth={1} />
                  ))}
                  {memPath.area && <path d={memPath.area} fill="rgba(45,212,191,0.14)" />}
                  {cpuPath.area && <path d={cpuPath.area} fill="rgba(167,139,250,0.16)" />}
                  {memPath.line && <path d={memPath.line} fill="none" stroke="#2dd4bf" strokeWidth={1.6} />}
                  {cpuPath.line && <path d={cpuPath.line} fill="none" stroke="#a78bfa" strokeWidth={1.6} />}
                </svg>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/55">
                  {stats.cpuNow !== null && (
                    <span><span className="text-violet-300">CPU</span> %{stats.cpuNow.toFixed(0)} · {t("mon.perfAvg")} %{stats.cpuAvg?.toFixed(0)} · {t("mon.perfMax")} %{stats.cpuMax?.toFixed(0)}</span>
                  )}
                  {stats.memNow !== null && (
                    <span><span className="text-teal-300">{t("mon.mem")}</span> %{stats.memNow.toFixed(0)} · {t("mon.perfAvg")} %{stats.memAvg?.toFixed(0)} · {t("mon.perfMax")} %{stats.memMax?.toFixed(0)}</span>
                  )}
                </div>
              </>
            ) : (
              <p role="status" className="py-6 text-center text-[12px] text-white/45">{t("mon.perfWaiting")}</p>
            )}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 px-4 pb-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title={t("mon.procTable", { count: filteredProcesses.length })}>
          <div className="mb-2">
            <input data-proc-search type="search" value={procQuery} onChange={(e) => setProcQuery(e.target.value)}
              placeholder={t("mon.procSearch")} aria-label={t("mon.procSearch")}
              className="w-full rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[12px] text-white/85 placeholder:text-white/35 focus:border-white/25 focus:outline-none" />
          </div>
          <div className="overflow-hidden rounded-xl border border-white/[0.08]">
            <table className="w-full text-[12px]">
              <thead className="bg-white/[0.05] text-white/45">
                <tr>
                  {sortTh("pid", "PID", "proc-sort-pid")}
                  {sortTh("name", t("mon.th.process"), "proc-sort-name")}
                  <th className="p-2 text-left font-medium">{t("mon.th.kind")}</th>
                  {sortTh("cpu", "CPU", "proc-sort-cpu", "right")}
                  {sortTh("mem", "RAM", "proc-sort-mem", "right")}
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {sortedProcesses.map((p) => (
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
                {filteredProcesses.length === 0 && (
                  <tr className="border-t border-white/[0.06]">
                    <td colSpan={6} className="p-2 text-center text-white/45">{t("mon.procNoMatch")}</td>
                  </tr>
                )}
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

      <div className="px-4 pb-4" data-host-processes>
        <Panel title={t("mon.hostProc")}>
          {!local ? (
            <p role="status" className="text-[12px] text-white/55">
              {t("mon.hostWebDemo")}
            </p>
          ) : hostProcs === null && !hostError ? (
            <p className="text-[12px] text-white/50">{t("mon.hostLoading")}</p>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11.5px] text-white/55">{hostProcs ? t("mon.hostProcTotal", { count: hostTotal }) : ""}</p>
                <button onClick={() => void loadHost()} className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
                  {t("mon.hostRefresh")}
                </button>
              </div>
              {hostError && (
                <p role="alert" className="mb-2 text-[12px] text-amber-200">
                  {t("mon.hostUnavailable", { error: hostError })}
                </p>
              )}
              {filteredHostProcs && (filteredHostProcs.length ? (
                <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                  <table className="w-full text-[12px]">
                    <thead className="bg-white/[0.05] text-white/45">
                      <tr>
                        {sortTh("pid", "PID", "host-proc-sort-pid")}
                        {sortTh("name", t("mon.th.process"), "host-proc-sort-name")}
                        <th className="p-2 text-left font-medium">{t("mon.th.user")}</th>
                        {sortTh("cpu", "CPU", "host-proc-sort-cpu", "right")}
                        {sortTh("mem", "RAM", "host-proc-sort-mem", "right")}
                        <th className="p-2 text-left font-medium">{t("mon.th.state")}</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {(sortedHostProcs ?? filteredHostProcs).map((proc) => (
                        <tr key={proc.pid} className="border-t border-white/[0.06] text-white/70 hover:bg-white/[0.04]">
                          <td className="p-2 font-mono text-white/45">{proc.pid}</td>
                          <td className="p-2">
                            <span className="block max-w-[220px] truncate" title={proc.name}>{proc.name}</span>
                          </td>
                          <td className="p-2 text-white/40">{proc.user || "—"}</td>
                          <td className="p-2 text-right tabular-nums">{proc.cpuPercent.toFixed(1)}%</td>
                          <td className="p-2 text-right tabular-nums" title={`${proc.memPercent.toFixed(2)}%`}>{rssLabel(proc.rssKb)}</td>
                          <td className="p-2 font-mono text-white/45">{proc.state}</td>
                          <td className="p-2 text-right">
                            <button
                              disabled={hostBusy === proc.pid}
                              onClick={() => void endHostProcess(proc)}
                              className="rounded bg-red-500/15 px-2 py-0.5 text-[10.5px] text-red-300 hover:bg-red-500/35 disabled:opacity-40"
                            >
                              {t("mon.hostEnd")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-3 text-[12px] text-white/50">{procQuery.trim() ? t("mon.procNoMatch") : t("mon.hostEmpty")}</p>
              ))}
            </>
          )}
        </Panel>
      </div>

      <div className="px-4 pb-4" data-startup>
        <Panel title={t("mon.startup")}>
          {!local ? (
            <p role="status" className="text-[12px] text-white/55">{t("mon.startupWebDemo")}</p>
          ) : startupEntries === null && !startupError ? (
            <p className="text-[12px] text-white/50">{t("mon.startupLoading")}</p>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11.5px] text-white/55">{startupEntries ? t("mon.startupCount", { count: startupEntries.length }) : ""}</p>
                <button onClick={() => void loadStartup()} className="rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11px] text-white/70 hover:bg-white/15">
                  {t("mon.hostRefresh")}
                </button>
              </div>
              {startupError && (
                <p role="alert" className="mb-2 text-[12px] text-amber-200">
                  {t("mon.startupLoadFailed", { error: startupError })}
                </p>
              )}
              {startupEntries && (startupEntries.length ? (
                <div className="overflow-hidden rounded-xl border border-white/[0.08]">
                  <table className="w-full text-[12px]">
                    <thead className="bg-white/[0.05] text-white/45">
                      <tr>
                        <th className="p-2 text-left font-medium">{t("mon.th.process")}</th>
                        <th className="p-2 text-left font-medium">{t("mon.startupState")}</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {startupEntries.map(entry => (
                        <tr key={entry.id} className="border-t border-white/[0.06] text-white/70 hover:bg-white/[0.04]">
                          <td className="p-2">
                            <span className="block max-w-[320px] truncate" title={entry.exec || entry.id}>{entry.name}</span>
                            {entry.exec && <span className="block max-w-[320px] truncate font-mono text-[10px] text-white/35" title={entry.exec}>{entry.exec}</span>}
                          </td>
                          <td className="p-2">
                            <span className={`rounded px-1.5 py-0.5 text-[10px] ${entry.enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-white/[0.07] text-white/45"}`}>
                              {entry.enabled ? t("mon.startupOn") : t("mon.startupOff")}
                            </span>
                          </td>
                          <td className="p-2 text-right">
                            <button
                              disabled={startupBusy === entry.id}
                              onClick={() => void toggleStartup(entry)}
                              className="rounded bg-white/[0.07] px-2 py-0.5 text-[10.5px] text-white/70 hover:bg-white/15 disabled:opacity-40"
                            >
                              {entry.enabled ? t("mon.startupDisable") : t("mon.startupEnable")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-3 text-[12px] text-white/50">{t("mon.startupEmpty")}</p>
              ))}
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
