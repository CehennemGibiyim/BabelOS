import { useCallback, useRef, useState, type ReactNode } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { useT } from "../os/i18n";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { AppIcon } from "./AppIcon";

type Dir = "n" | "s" | "w" | "e" | "nw" | "ne" | "sw" | "se";

export function WindowFrame({ win, children, active, hidden }: { win: WindowState; children: ReactNode; active: boolean; hidden?: boolean }) {
  const { focusWindow, closeWindow, minimizeWindow, toggleMaximize, setBounds } = useOS();
  const t = useT();
  const title = win.appId.startsWith("custom:") ? win.title : t(`app.${win.appId}`);
  const [winMenu, setWinMenu] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const resize = useRef<{ dir: Dir; x: number; y: number; w: number; h: number; ox: number; oy: number } | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (win.maximized || e.button !== 0 || (e.target as Element).closest("button")) return;
      drag.current = { dx: e.clientX - win.x, dy: e.clientY - win.y, sx: e.clientX, sy: e.clientY, moved: false };
      const move = (ev: PointerEvent) => {
        if (!drag.current) return;
        if (Math.abs(ev.clientX - drag.current.sx) + Math.abs(ev.clientY - drag.current.sy) > 4) drag.current.moved = true;
        setBounds(win.id, {
          x: Math.max(-20, Math.min(window.innerWidth - 120, ev.clientX - drag.current.dx)),
          y: Math.max(48, Math.min(window.innerHeight - 112, ev.clientY - drag.current.dy)),
        });
      };
      const up = (ev: PointerEvent) => {
        const wasDragging = drag.current?.moved === true;
        drag.current = null;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        if (!wasDragging) return;
        const desktop = document.querySelector<HTMLElement>(".desktop");
        const dock = desktop?.querySelector<HTMLElement>(".dock");
        if (!desktop || !dock || desktop.clientWidth < 800) return;
        const rect = desktop.getBoundingClientRect();
        const localX = ev.clientX - rect.left;
        const localY = ev.clientY - rect.top;
        const top = Number.parseFloat(getComputedStyle(desktop).getPropertyValue("--bar-h")) || 48;
        const rawDockTop = dock.getBoundingClientRect().top - rect.top;
        const dockTop = Math.min(rect.height - 12, rawDockTop);
        const half = Math.floor((rect.width - 20) / 2);
        const height = Math.max(260, Math.floor(dockTop - top - 18));
        const halfHeight = Math.floor(height / 2);
        const left = localX <= 12;
        const right = localX >= rect.width - 12;
        const topEdge = localY <= top + 12;
        const bottomEdge = localY >= rect.height - 12;
        if ((left || right) && (topEdge || bottomEdge)) {
          setBounds(win.id, {
            x: left ? 6 : half + 14,
            y: topEdge ? top + 8 : top + 8 + halfHeight,
            w: half,
            h: topEdge ? halfHeight : height - halfHeight,
          });
        } else if (left) {
          setBounds(win.id, { x: 6, y: top + 8, w: half, h: height });
        } else if (right) {
          setBounds(win.id, { x: half + 14, y: top + 8, w: half, h: height });
        } else if (topEdge && !win.maximized) {
          toggleMaximize(win.id);
        }
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [win, setBounds, toggleMaximize],
  );

  const onResizeDown = (dir: Dir) => (e: React.PointerEvent) => {
    e.stopPropagation();
    focusWindow(win.id);
    resize.current = { dir, x: e.clientX, y: e.clientY, w: win.w, h: win.h, ox: win.x, oy: win.y };
    const move = (ev: PointerEvent) => {
      const r = resize.current;
      if (!r) return;
      const dx = ev.clientX - r.x;
      const dy = ev.clientY - r.y;
      const min = 380;
      let w = r.w;
      let h = r.h;
      let x = r.ox;
      let y = r.oy;
      if (r.dir.includes("e")) w = Math.max(min, r.w + dx);
      if (r.dir.includes("s")) h = Math.max(260, r.h + dy);
      if (r.dir.includes("w")) {
        w = Math.max(min, r.w - dx);
        x = r.ox + (r.w - w);
      }
      if (r.dir.includes("n")) {
        h = Math.max(260, r.h - dy);
        y = r.oy + (r.h - h);
      }
      setBounds(win.id, { w, h, x: Math.max(-20, x), y: Math.max(48, y) });
    };
    const up = () => {
      resize.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const style = win.maximized
    ? { left: 10, top: "calc(var(--bar-h) + 8px)", width: "calc(100% - 20px)", height: "calc(100% - var(--bar-h) - var(--dock-space) - 14px)", zIndex: win.z }
    : {
        left: `min(${win.x}px, max(6px, 100% - ${win.w + 6}px))`,
        top: `min(${win.y}px, max(var(--bar-h) + 4px, 100% - var(--dock-space) - ${win.h + 4}px))`,
        width: win.w,
        height: win.h,
        zIndex: win.z,
      };

  return (
    <div
      className={`os-window anim-win absolute flex flex-col overflow-hidden rounded-2xl ${active ? "win-shadow ring-1 ring-white/12" : "shadow-2xl shadow-black/60 ring-1 ring-white/10"} ${win.minimized ? "pointer-events-none scale-95 opacity-0" : "pointer-events-auto"} transition-[opacity,scale] duration-150`}
      inert={win.minimized || hidden} role="dialog" aria-label={title}
      style={{ ...style, ...(hidden ? { display: "none" } : {}), backdropFilter: "blur(28px)", background: "rgba(10,13,25,.92)" }}
      onPointerDown={() => { if (!active) focusWindow(win.id); }}
    >
      {/* başlık çubuğu */}
      <div
        className="window-titlebar flex h-11 shrink-0 cursor-grab items-center gap-2 border-b border-white/[0.07] px-3 active:cursor-grabbing"
        style={{ background: "linear-gradient(180deg,rgba(255,255,255,.055),transparent)" }}
        onPointerDown={onPointerDown}
        onDoubleClick={e => { if (!(e.target as Element).closest("button")) toggleMaximize(win.id); }}
        onContextMenu={e => {
          if ((e.target as Element).closest("button")) return;
          e.preventDefault();
          setWinMenu({ x: Math.max(8, Math.min(e.clientX, window.innerWidth - 248)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 190)) });
        }}
      >
        <AppIcon id={win.appId} className="size-6" />
        <div className={`min-w-0 truncate text-[13px] font-medium ${active ? "text-white/90" : "text-white/60"}`}>{title}</div>
        <div className="window-buttons ms-auto flex shrink-0 items-center gap-1.5">
          <button onClick={() => minimizeWindow(win.id)} title={t("menu.minimize")}>
            <Minus />
          </button>
          <button onClick={() => toggleMaximize(win.id)} title={t(win.maximized ? "menu.restore" : "menu.maximize")}>
            {win.maximized ? <Copy /> : <Square />}
          </button>
          <button onClick={() => closeWindow(win.id)} title={t("menu.close")}>
            <X />
          </button>
        </div>
      </div>

      {/* sağ tık sistem menüsü — başlık çubuğu */}
      {winMenu && (
        <div className="menu-dismiss" style={{ position: "fixed" }} onClick={() => setWinMenu(null)}
          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setWinMenu(null); }}>
          <div className="tray-popup context-popup" style={{ left: winMenu.x, top: winMenu.y }} onClick={e => e.stopPropagation()} role="menu" aria-label={title} data-window-menu>
            <button className="menu-option" role="menuitem" onClick={() => { setWinMenu(null); minimizeWindow(win.id); }}><Minus />{t("menu.minimize")}</button>
            <button className="menu-option" role="menuitem" onClick={() => { setWinMenu(null); toggleMaximize(win.id); }}>{win.maximized ? <Copy /> : <Square />}{t(win.maximized ? "menu.restore" : "menu.maximize")}</button>
            <hr />
            <button className="menu-option" role="menuitem" onClick={() => { setWinMenu(null); closeWindow(win.id); }}><X />{t("menu.close")}</button>
          </div>
        </div>
      )}

      {/* içerik */}
      <div className="relative min-h-0 flex-1 overflow-hidden">{children}</div>

      {/* boyutlandırma tutamaçları */}
      {!win.maximized && (
        <>
          <div className="handle handle-n" onPointerDown={onResizeDown("n")} />
          <div className="handle handle-s" onPointerDown={onResizeDown("s")} />
          <div className="handle handle-w" onPointerDown={onResizeDown("w")} />
          <div className="handle handle-e" onPointerDown={onResizeDown("e")} />
          <div className="handle handle-nw" onPointerDown={onResizeDown("nw")} />
          <div className="handle handle-ne" onPointerDown={onResizeDown("ne")} />
          <div className="handle handle-sw" onPointerDown={onResizeDown("sw")} />
          <div className="handle handle-se" onPointerDown={onResizeDown("se")} />
        </>
      )}
    </div>
  );
}
