import { useState } from "react";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { useT } from "../os/i18n";
import { Markdown } from "../ui/kit";

const SECTIONS: { id: string; t: string; mdKey: string }[] = [
  {
    id: "tanis",
    t: "docs.sec.tanis",
    mdKey: "docs.md.tanis",
  },
  {
    id: "mimari",
    t: "docs.sec.mimari",
    mdKey: "docs.md.mimari",
  },
  {
    id: "zeka",
    t: "docs.sec.zeka",
    mdKey: "docs.md.zeka",
  },
  {
    id: "pages",
    t: "docs.sec.pages",
    mdKey: "docs.md.pages",
  },
  {
    id: "iso",
    t: "docs.sec.iso",
    mdKey: "docs.md.iso",
  },
  {
    id: "test",
    t: "docs.sec.test",
    mdKey: "docs.md.test",
  },
  {
    id: "sss",
    t: "docs.sec.sss",
    mdKey: "docs.md.sss",
  },
];

export function Docs({ win }: { win: WindowState }) {
  const t = useT();
  const [sec, setSec] = useState<string>(win.props?.tour ? "tanis" : SECTIONS[0].id);
  const { openApp } = useOS();
  const section = SECTIONS.find((s) => s.id === sec) ?? SECTIONS[0];
  const tour = Boolean(win.props?.tour);

  const next = (id: string) => {
    setSec(id);
    if (id === "test") openApp("verify");
    if (id === "iso") openApp("iso");
    if (id === "zeka") openApp("settings", { tab: "ai" });
  };

  return (
    <div className="flex h-full">
      <div className="hidden w-56 shrink-0 flex-col gap-1 border-r border-white/[0.07] bg-black/25 p-3 sm:flex">
        <div className="mb-2 text-[10px] uppercase tracking-widest text-white/30">{t("docs.sidebar")}</div>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSec(s.id)}
            className={`rounded-lg px-2.5 py-2 text-left text-[12.5px] transition ${sec === s.id ? "bg-violet-500/25 text-white" : "text-white/55 hover:bg-white/[0.07]"}`}
          >
            {t(s.t)}
          </button>
        ))}
        <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-[11px] text-white/40">
          <div className="mb-1 text-white/60">{t("docs.quick")}</div>
          <button onClick={() => next("test")} className="block w-full text-left hover:text-white/80">{t("docs.quick.test")}</button>
          <button onClick={() => next("iso")} className="block w-full text-left hover:text-white/80">{t("docs.quick.iso")}</button>
          <button onClick={() => next("zeka")} className="block w-full text-left hover:text-white/80">{t("docs.quick.ai")}</button>
        </div>
      </div>
      <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
        {tour && (
          <div className="mb-5 rounded-xl border border-violet-400/30 bg-violet-500/10 p-3.5">
            <div className="mb-1 text-[13px] font-semibold text-white/90">{t("docs.tour.t")}</div>
            <div className="text-[12px] leading-relaxed text-white/55">{t("docs.tour.b")}</div>
          </div>
        )}
        <Markdown text={t(section.mdKey)} />
        <div className="mt-8 flex justify-between border-t border-white/[0.08] pt-4 text-[11.5px] text-white/35">
          <span>BabelOS 0.11.0 — Nebula · MIT</span>
          <span>{SECTIONS.findIndex((s) => s.id === sec) + 1} / {SECTIONS.length}</span>
        </div>
      </div>
    </div>
  );
}
