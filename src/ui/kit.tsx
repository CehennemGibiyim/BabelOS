import { useState, type ReactNode } from "react";
import { useT } from "../os/i18n";

/* ----------------------------- Markdown ----------------------------- */

function inline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|_[^_]+_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyPrefix}-i${i++}`;
    if (tok.startsWith("**")) nodes.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) nodes.push(<code key={k}>{tok.slice(1, -1)}</code>);
    else if (tok.startsWith("[")) {
      const mm = tok.match(/\[([^\]]+)\]\(([^)]+)\)/);
      nodes.push(
        <a key={k} href={mm?.[2]} target="_blank" rel="noreferrer">
          {mm?.[1]}
        </a>,
      );
    } else nodes.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function Markdown({ text }: { text: string }) {
  const t = useT();
  const lines = text.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const k = () => `md-${key++}`;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      out.push(
        <pre key={k()}>
          <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-widest text-white/35">
            <span>{lang || t("md.code")}</span>
          </div>
          <code>{buf.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    if (/^#{1,4}\s/.test(line)) {
      const level = line.match(/^#+/)![0].length;
      const content = line.replace(/^#+\s/, "");
      const Tag = (level <= 1 ? "h1" : level === 2 ? "h2" : "h3") as "h1" | "h2" | "h3";
      out.push(<Tag key={k()}>{inline(content, k())}</Tag>);
      i++;
      continue;
    }

    if (line.startsWith("|") && lines[i + 1]?.includes("---")) {
      const rows: string[][] = [];
      const header = line.split("|").slice(1, -1).map((c) => c.trim());
      i += 2;
      while (i < lines.length && lines[i].startsWith("|")) {
        rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
        i++;
      }
      out.push(
        <table key={k()}>
          <thead>
            <tr>{header.map((h, hi) => <th key={hi}>{inline(h, k())}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>{r.map((c, ci) => <td key={ci}>{inline(c, k())}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }

    if (/^\s*[-*]\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s/, ""));
      out.push(
        <ul key={k()}>
          {items.map((it, ii) => (
            <li key={ii}>{inline(it, k())}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s/, ""));
      out.push(
        <ol key={k()}>
          {items.map((it, ii) => (
            <li key={ii}>{inline(it, k())}</li>
          ))}
        </ol>,
      );
      continue;
    }

    if (line.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(<blockquote key={k()}>{inline(buf.join(" "), k())}</blockquote>);
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\||\s*[-*]\s|\s*\d+\.\s|>)/.test(lines[i])) buf.push(lines[i++]);
    out.push(<p key={k()}>{inline(buf.join(" "), k())}</p>);
  }

  return <div className="md">{out}</div>;
}

/* ----------------------------- Primitifler ----------------------------- */

type BtnProps = {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "danger" | "subtle";
  size?: "sm" | "md";
  disabled?: boolean;
  title?: string;
  className?: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children" | "onClick" | "className" | "disabled" | "title">;

export function Btn({
  children,
  onClick,
  variant = "ghost",
  size = "md",
  disabled,
  title,
  className = "",
  ...rest
}: BtnProps) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all active:scale-[.97] disabled:opacity-40 disabled:pointer-events-none";
  const sizes = size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm";
  const variants = {
    primary: "bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-900/40 hover:brightness-110",
    ghost: "bg-white/[0.06] text-slate-200 hover:bg-white/[0.12] border border-white/10",
    subtle: "text-slate-300 hover:bg-white/[0.07]",
    danger: "bg-red-500/15 text-red-300 border border-red-500/25 hover:bg-red-500/25",
  }[variant];
  return (
    <button className={`${base} ${sizes} ${variants} ${className}`} onClick={onClick} disabled={disabled} title={title} type="button" {...rest}>
      {children}
    </button>
  );
}

export function Panel({ children, className = "", title, right }: { children: ReactNode; className?: string; title?: string; right?: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-white/[0.035] p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          {title && <h3 className="text-[13px] font-semibold tracking-wide text-white/85">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function Field({ label, value, onChange, placeholder, type = "text", mono }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; mono?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-white/45">{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-sm text-slate-100 placeholder-white/25 transition focus:border-violet-400/60 focus:bg-black/50 ${mono ? "font-mono text-xs" : ""}`}
      />
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${value === o.value ? "bg-gradient-to-br from-violet-500/90 to-indigo-600/90 text-white shadow" : "text-white/55 hover:text-white/85"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/25 border-t-violet-300 ${className}`} />
  );
}

export function Copy({ text, label }: { text: string; label?: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <Btn
      size="sm"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1400);
          },
          () => {},
        );
      }}
    >
      {done ? t("ui.copied") : `⧉ ${label ?? t("ui.copy")}`}
    </Btn>
  );
}

export function Bar({ value, tone = "violet" }: { value: number; tone?: "violet" | "cyan" | "rose" | "amber" }) {
  const colors = {
    violet: "from-violet-500 to-indigo-500",
    cyan: "from-teal-400 to-sky-500",
    rose: "from-rose-500 to-pink-500",
    amber: "from-amber-400 to-orange-500",
  }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div className={`h-full rounded-full bg-gradient-to-r ${colors} transition-all duration-500`} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
  );
}

/**
 * Uygulama/eklenti ikonu: `icon` alanı data-URI görsel ise `<img>`,
 * değilse (emoji / paket ikonu) olduğu gibi metin olarak gösterilir.
 * Tek render noktası — panellerde iki durumu ayırmak için kullanılır.
 */
export function Glyph({ icon, className = "" }: { icon: string; className?: string }) {
  return icon.startsWith("data:image/") ? (
    <img src={icon} alt="" aria-hidden="true" draggable={false} className={`block object-cover ${className}`} />
  ) : (
    <span aria-hidden="true" className={`grid place-items-center ${className}`}>{icon}</span>
  );
}
