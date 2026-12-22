import { APPS, appMeta, WALLPAPERS } from "./appmeta";
import { chatOnce, askJSON, providerLabel } from "./ai";
import { buildDiagnosticPrompt, collectDiagnostics, formatDiagnosticsSummary } from "./diagnostics";
import { diskUsage, formatBytes, getNode, listDir, normalize, parentOf, baseName } from "./fs";
import { forgeApp } from "./forge";
import { runJS, extractCode } from "./sandbox";
import { useCustom } from "./custom";
import { useOS } from "./store";

export type LineKind = "in" | "out" | "err" | "ok" | "ai" | "dim";

export interface ShellCtx {
  cwd: string;
  setCwd: (p: string) => void;
  print: (text: string, kind?: LineKind) => void;
  clear: () => void;
  setBusy: (v: boolean) => void;
}

const history: string[] = [];

const COMMANDS = [
  "help", "clear", "pwd", "ls", "cd", "cat", "write", "mkdir", "touch", "rm", "mv", "edit",
  "open", "apps", "ps", "kill", "top", "run", "node", "ai", "diagnose", "forge", "img", "pkg", "curl",
  "theme", "notify", "date", "whoami", "uname", "uptime", "df", "free", "neofetch", "history",
  "sudo", "reboot", "verify", "iso", "docs", "echo", "installed",
];

export const HELP = `BabelOS kabuk — babel-shell 0.12.0

DOSYA SİSTEMİ (gerçek, kalıcı)
  ls [yol]           listele            cd <yol>         dizin değiştir
  pwd                konum              cat <dosya>      içeriği yazdır
  write <dosya> <...>  dosyaya yaz      mkdir <yol>      klasör oluştur
  touch <dosya>      boş dosya          rm <yol>         sil
  mv <yol> <ad>      yeniden adlandır   edit <dosya>     Kod Stüdyosu'nda aç

YÜRÜTME (sandbox)
  run <dosya.js|html>  dosyayı gerçekten çalıştır
  node <js kodu>       anında JavaScript çalıştır

YAPAY ZEKA
  ai <istek>           zekaya sor (bulut yoksa Nucleus devreye girer)
  diagnose [soru]    sistem tanılaması yap + AI'a sor (salt-okunur)
  forge <istek>        tek cümle ile uygulama üret ve kur
  img <istek>          görsel üret
  pkg install <ad>     paketi zeka ile derleyip kur
  doğal dil            komut bilmiyorsan yaz: "masaüstünde klasör oluştur"

SİSTEM
  ps / kill <pid> / top / df / free / uptime / neofetch / uname
  open <uygulama> / apps / installed / theme <ad> / notify <mesaj>
  curl <url> / history / verify / iso / docs / reboot`;

function neofetchArt(): string[] {
  return [
    "      ▄▄▄▄▄▄      ",
    "   ▄█████████▄    ",
    "  ███ ▀▀▀▀▀ ███   ",
    " ███  ▄▄▄▄▄  ███  ",
    " ███ ███████ ███  ",
    "  ███ ▀▀▀▀▀ ███   ",
    "   ▀█████████▀    ",
    "      ▀▀▀▀▀▀      ",
  ];
}

async function aiAnswer(
  prompt: string,
  ctx: ShellCtx,
  system = "Sen BabelOS işletim sisteminin kabuk asistanısın. Kısa, net, Türkçe yanıt ver. Gerekirse küçük kod örnekleri ver.",
) {
  const os = useOS.getState();
  ctx.setBusy(true);
  try {
    const res = await chatOnce(os.settings.ai, [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ]);
    ctx.print(`◆ ${providerLabel(res.provider)} · ${res.model} · ${res.ms} ms`, "dim");
    ctx.print(res.text.replace(/```[a-z]*\n?/g, "").replace(/```/g, "").trim(), "ai");
    os.addLog("ai", `kabuk sorusu yanıtlandı (${res.provider})`);
  } finally {
    ctx.setBusy(false);
  }
}

/** Doğal dil → komut. Model komut bulamazsa düz metin yanıtlar. */
async function naturalLanguage(input: string, ctx: ShellCtx) {
  const os = useOS.getState();
  const cwdList = listDir(os.fs, ctx.cwd)
    .slice(0, 14)
    .map((n) => `${n.type === "dir" ? "d/" : "f "}${n.name}`)
    .join(", ");

  ctx.setBusy(true);
  ctx.print("◆ doğal dil çözümleniyor...", "dim");
  try {
    const plan = await askJSON<{ command: string; args: string[]; explain: string }>(
      os.settings.ai,
      `Sen BabelOS kabuğunun yönlendiricisisin. Kullanıcının isteğini TEK bir kabuk komutuna çevir.
Kullanılabilir komutlar: ${COMMANDS.join(", ")}.
Kurallar: geçerli bir komut yaz, yoksa command="" yap ve explain içinde Türkçe yanıt ver.
JSON şeması: {"command":"...","args":["..."],"explain":"..."} Sadece JSON döndür.`,
      `Bulunduğun dizin: ${ctx.cwd}\nİçindekiler: ${cwdList}\nİstek: ${input}`,
    );
    if (plan?.command && COMMANDS.includes(plan.command)) {
      ctx.print(`◆ karar: ${plan.command} ${plan.args.join(" ")}`, "dim");
      if (plan.explain) ctx.print(plan.explain, "ai");
      await exec([plan.command, ...plan.args].join(" "), ctx);
      return;
    }
    if (plan?.explain) {
      ctx.print(plan.explain, "ai");
      return;
    }
    await aiAnswer(input, ctx);
  } finally {
    ctx.setBusy(false);
  }
}

export async function exec(raw: string, ctx: ShellCtx): Promise<void> {
  const input = raw.trim();
  if (!input) return;
  ctx.print(`babel ${ctx.cwd} ❯ ${input}`, "in");
  history.push(input);

  const os = useOS.getState();
  const [cmd, ...args] = input.split(/\s+/);
  const rest = input.slice(cmd.length).trim();

  switch (cmd) {
    case "help":
      ctx.print(HELP, "out");
      return;

    case "clear":
      ctx.clear();
      return;

    case "pwd":
      ctx.print(ctx.cwd, "out");
      return;

    case "ls": {
      const target = normalize(args[0] ?? ".", ctx.cwd);
      const items = listDir(os.fs, target);
      if (!items.length) {
        ctx.print(target === "/" ? "/" : "(boş)", "dim");
        return;
      }
      for (const it of items) {
        const size = it.type === "dir" ? "<dizin>" : `${formatBytes((it.content || "").length)}`;
        ctx.print(`  ${it.type === "dir" ? "▸" : "·"} ${it.name.padEnd(26)} ${size}`, it.type === "dir" ? "ok" : "out");
      }
      return;
    }

    case "cd": {
      const target = normalize(args[0] ?? "/", ctx.cwd);
      const node = getNode(os.fs, target);
      if (!node) return ctx.print(`cd: böyle bir dizin yok: ${target}`, "err");
      if (node.type !== "dir") return ctx.print("cd: hedef bir dosya", "err");
      ctx.setCwd(target);
      return;
    }

    case "cat": {
      if (!args[0]) return ctx.print("cat: dosya adı gerekli", "err");
      const node = getNode(os.fs, normalize(args[0], ctx.cwd));
      if (!node || node.type === "dir") return ctx.print("cat: dosya bulunamadı", "err");
      ctx.print(node.content ?? "", "out");
      return;
    }

    case "echo":
      ctx.print(rest.replace(/^["']|["']$/g, ""), "out");
      return;

    case "write": {
      const path = normalize(args[0] ?? "", ctx.cwd);
      if (!path || path === "/") return ctx.print("write: dosya yolu gerekli", "err");
      const text = rest.slice((args[0] ?? "").length).trim().replace(/^["']|["']$/g, "");
      if (os.writePath(path, text)) ctx.print(`✓ yazıldı: ${path} (${text.length} karakter)`, "ok");
      else ctx.print(`write: kaydedilemedi: ${path}`, "err");
      return;
    }

    case "touch": {
      const path = normalize(args[0] ?? "", ctx.cwd);
      if (!path) return ctx.print("touch: yol gerekli", "err");
      if (os.writePath(path, "")) ctx.print(`✓ ${baseName(path)}`, "ok");
      else ctx.print("touch: başarısız", "err");
      return;
    }

    case "mkdir": {
      const path = normalize(args[0] ?? "", ctx.cwd);
      if (!path) return ctx.print("mkdir: yol gerekli", "err");
      if (os.makeDir(path)) ctx.print(`✓ dizin: ${path}`, "ok");
      else ctx.print("mkdir: başarısız", "err");
      return;
    }

    case "rm": {
      const path = normalize(args[0] ?? "", ctx.cwd);
      if (!path || path === "/") return ctx.print("rm: geçersiz yol", "err");
      if (os.deletePath(path)) ctx.print(`✓ silindi: ${path}`, "ok");
      else ctx.print("rm: silinemedi", "err");
      return;
    }

    case "mv": {
      const path = normalize(args[0] ?? "", ctx.cwd);
      const name = args[1] ?? "";
      if (!path || !name) return ctx.print("mv: <yol> <yeni-ad>", "err");
      if (os.renamePath(path, name)) ctx.print(`✓ ${path} → ${name}`, "ok");
      else ctx.print("mv: başarısız", "err");
      return;
    }

    case "edit": {
      if (!args[0]) return ctx.print("edit: dosya yolu gerekli", "err");
      const path = normalize(args[0], ctx.cwd);
      if (!getNode(os.fs, path) && !os.writePath(path, "")) return ctx.print(`edit: dosya oluşturulamadı: ${path}`, "err");
      os.openApp("code", { path });
      ctx.print(`◆ Kod Stüdyosu açıldı: ${path}`, "ok");
      return;
    }

    case "run": {
      if (!args[0]) return ctx.print("run: dosya yolu gerekli", "err");
      const path = normalize(args[0], ctx.cwd);
      const node = getNode(os.fs, path);
      if (!node || node.type !== "file") return ctx.print("run: dosya yok", "err");
      if (path.endsWith(".html") || path.endsWith(".htm")) {
        os.openApp("code", { path, mode: "preview" });
        ctx.print(`◆ önizleme açıldı: ${path}`, "ok");
        return;
      }
      ctx.setBusy(true);
      ctx.print(`◆ sandbox başlatılıyor (${path})...`, "dim");
      const res = await runJS(node.content ?? "");
      for (const line of res.output) ctx.print(`  ${line.level === "error" ? "✖" : line.level === "warn" ? "!" : "›"} ${line.text}`, line.level === "error" ? "err" : line.level === "warn" ? "dim" : "out");
      ctx.print(res.ok ? `✓ yürütme tamamlandı · ${res.ms} ms · ${res.output.length} çıktı` : `✖ yürütme hata ile bitti · ${res.ms} ms`, res.ok ? "ok" : "err");
      ctx.setBusy(false);
      return;
    }

    case "node":
    case "js": {
      if (!rest) return ctx.print("node: çalıştırılacak kod yok", "err");
      ctx.setBusy(true);
      const res = await runJS(rest);
      for (const line of res.output) ctx.print(`  › ${line.text}`, line.level === "error" ? "err" : "out");
      ctx.print(res.ok ? `✓ ${res.ms} ms` : `✖ ${res.error ?? "hata"}`, res.ok ? "ok" : "err");
      ctx.setBusy(false);
      return;
    }

    case "ai":
    case "ask": {
      if (!rest) return ctx.print("ai: istek gerekli — örn. ai \"bana bir regex yaz\"", "err");
      await aiAnswer(rest, ctx);
      return;
    }

    case "diagnose": {
      ctx.setBusy(true);
      ctx.print("◆ sistem tanılanıyor (salt-okunur ölçüm)...", "dim");
      try {
        const { local, remote } = await collectDiagnostics();
        for (const line of formatDiagnosticsSummary(local, remote)) ctx.print(line, "out");
        const question = rest || "Bu tanılama verisine bakarak olası sorunları ve adım adım çözüm yollarını yaz.";
        await aiAnswer(
          buildDiagnosticPrompt(question, local, remote),
          ctx,
          "Sen BabelOS sistem yöneticisisin. Tanılama verisine dayan; olmayan bilgiyi uydurma. Kısa, net, Türkçe yanıt ver; komutları kod bloğu içinde yaz.",
        );
      } catch (e) {
        ctx.print(`✖ tanılama hatası: ${e instanceof Error ? e.message : String(e)}`, "err");
      } finally {
        ctx.setBusy(false);
      }
      return;
    }

    case "forge": {
      if (!rest) return ctx.print("forge: uygulama isteği gerekli", "err");
      ctx.setBusy(true);
      ctx.print("◆ uygulama fabrikası çalışıyor...", "dim");
      try {
        const res = await forgeApp(rest, os.settings.ai);
        ctx.print(`✓ "${res.name}" üretildi ve kuruldu · ${res.provider} · ${res.ms} ms`, "ok");
        ctx.print(res.diskSaved ? `  dosya: /apps/${res.id}.html · boyut: ${formatBytes(res.html.length)}` : "  ⚠ Uygulama kuruldu ancak sanal diske kaynak kaydedilemedi.", res.diskSaved ? "dim" : "err");
        os.openApp(`custom:${res.id}`);
      } catch (e) {
        ctx.print(`✖ fabrika hatası: ${e instanceof Error ? e.message : String(e)}`, "err");
      } finally {
        ctx.setBusy(false);
      }
      return;
    }

    case "img": {
      if (!rest) return ctx.print("img: istek gerekli", "err");
      os.openApp("image", { prompt: rest });
      ctx.print("◆ Görüntü Stüdyosu açıldı", "ok");
      return;
    }

    case "pkg": {
      const sub = args[0];
      if (sub !== "install") return ctx.print("pkg: kullanım → pkg install <ad>", "err");
      const name = args[1];
      if (!name) return ctx.print("pkg: paket adı gerekli", "err");
      ctx.setBusy(true);
      ctx.print(`◆ ${name} için derleme planı üretiliyor...`, "dim");
      try {
        const res = await forgeApp(`${name} adlı araç/sahne uygulaması`, os.settings.ai);
        ctx.print(`✓ ${name} kuruldu → "${res.name}" (${res.provider})`, "ok");
        os.notify(`${name} kuruldu`, res.diskSaved ? "Uygulama Fabrikası ile derlendi" : "Uygulama kuruldu ancak kaynak sanal diske kaydedilemedi.", "⌸", res.diskSaved ? "ok" : "warn");
        os.openApp(`custom:${res.id}`);
      } catch (e) {
        ctx.print(`✖ paket hatası: ${e instanceof Error ? e.message : String(e)}`, "err");
      } finally {
        ctx.setBusy(false);
      }
      return;
    }

    case "installed": {
      const apps = useCustom.getState().apps;
      if (!apps.length) return ctx.print("(kurulu fabrika uygulaması yok — forge ile üret)", "dim");
      for (const a of apps) ctx.print(`  ⌸ ${a.name.padEnd(22)} ${a.provider} · ${formatBytes(a.html.length)}`, "out");
      return;
    }

    case "open": {
      const id = args[0];
      if (!id) return ctx.print("open: uygulama kimliği gerekli", "err");
      if (id.startsWith("custom:")) {
        os.openApp(id);
        return;
      }
      if (!APPS.some((a) => a.id === id)) return ctx.print(`open: bilinmeyen uygulama "${id}" — apps ile listele`, "err");
      os.openApp(id);
      ctx.print(`◆ ${appMeta(id).name} açıldı`, "ok");
      return;
    }

    case "apps": {
      for (const a of APPS) ctx.print(`  ${a.icon} ${a.id.padEnd(12)} ${a.name.padEnd(20)} ${a.desc}`, "out");
      return;
    }

    case "ps": {
      ctx.print("  PID  TÜR     CPU    RAM     AD", "dim");
      for (const p of os.processes) ctx.print(`  ${String(p.pid).padEnd(4)} ${p.kind.padEnd(7)} ${p.cpu.toFixed(1)}%  ${String(p.mem).padEnd(6)}M  ${p.title}`, "out");
      return;
    }

    case "kill": {
      const pid = Number(args[0]);
      if (!pid) return ctx.print("kill: pid gerekli", "err");
      if (pid < 100) return ctx.print("kill: sistem süreçleri korunur", "err");
      os.kill(pid);
      ctx.print(`✓ süreç ${pid} sonlandırıldı`, "ok");
      return;
    }

    case "top":
      os.openApp("monitor");
      ctx.print("◆ Görev Yöneticisi açıldı", "ok");
      return;

    case "df": {
      const u = diskUsage(os.fs);
      ctx.print(`Dosya sistemi  Boyut   Kullanım`, "dim");
      ctx.print(`vfs:///        ∞       ${formatBytes(u.bytes)} · ${u.files} dosya · ${u.dirs} klasör`, "out");
      ctx.print(`localStorage   ~5 MB   ${formatBytes(JSON.stringify(os.fs).length)}`, "dim");
      return;
    }

    case "free": {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      if (mem) ctx.print(`Yığın: ${formatBytes(mem.usedJSHeapSize)} / ${formatBytes(mem.jsHeapSizeLimit)}`, "out");
      else ctx.print("Tarayıcı bellek API'si desteklemiyor — tahmini süreç RAM'i için top", "dim");
      return;
    }

    case "uptime": {
      const s = Math.round((Date.now() - useOS.getState().processes[0].startedAt) / 1000);
      ctx.print(`çalışma süresi: ${Math.floor(s / 60)} dk ${s % 60} sn · pencere: ${os.windows.length}`, "out");
      return;
    }

    case "uname":
      ctx.print("BabelOS 0.12.0 (Nebula) babel-kernel x86_64 · web/wasm", "out");
      return;

    case "whoami":
      ctx.print(os.settings.user, "out");
      return;

    case "date":
      ctx.print(new Date().toLocaleString("tr-TR"), "out");
      return;

    case "theme": {
      const w = args[0];
      if (!w || !Object.keys(WALLPAPERS).includes(w)) return ctx.print(`theme: ${Object.keys(WALLPAPERS).join(" | ")}`, "dim");
      os.patchSettings({ wallpaper: w });
      ctx.print(`✓ duvar kağıdı: ${w}`, "ok");
      return;
    }

    case "notify":
      os.notify(rest || "Bildirim", "Terminal tarafından gönderildi", "❯_", "info");
      ctx.print("✓ bildirim gönderildi", "ok");
      return;

    case "curl": {
      const url = args[0];
      if (!url) return ctx.print("curl: url gerekli", "err");
      ctx.setBusy(true);
      try {
        let res: Response;
        try {
          res = await fetch(url);
        } catch {
          res = await fetch(`https://r.jina.ai/${url}`);
        }
        const text = await res.text();
        ctx.print(`HTTP ${res.status} · ${formatBytes(text.length)}`, res.ok ? "ok" : "err");
        ctx.print(text.slice(0, 1800), "out");
      } catch (e) {
        ctx.print(`curl: ${e instanceof Error ? e.message : String(e)}`, "err");
      } finally {
        ctx.setBusy(false);
      }
      return;
    }

    case "history":
      history.slice(-20).forEach((h, i) => ctx.print(`  ${String(i + 1).padStart(3)}  ${h}`, "out"));
      return;

    case "neofetch": {
      const art = neofetchArt();
      const info = [
        `${os.settings.user}@babelos`,
        "-------------------",
        "OS: BabelOS 0.12.0 Nebula",
        "Kernel: babel-kernel (web)",
        "Shell: babel-shell 0.12.0",
        `WM: babel-compositor`,
        `AI: ${providerLabel(os.settings.ai.provider)}`,
        `Uygulama: ${APPS.length + useCustom.getState().apps.length}`,
        `Disk: ${formatBytes(diskUsage(os.fs).bytes)}`,
      ];
      for (let i = 0; i < Math.max(art.length, info.length); i++) ctx.print(`${(art[i] ?? "                 ").padEnd(20)} ${info[i] ?? ""}`, i < 2 ? "ok" : "out");
      return;
    }

    case "sudo":
      ctx.print("babeld: ayrıcalık yoktur — her şey zaten senin yetkinde çalışır 🜁", "ai");
      return;

    case "reboot":
      ctx.print("◆ sistem yeniden başlatılıyor...", "ok");
      useOS.setState({ windows: [], processes: useOS.getState().processes.filter((p) => p.pid < 100) });
      useOS.getState().setPower("restart");
      useOS.getState().setPhase("off");
      return;

    case "verify":
      os.openApp("verify");
      return;
    case "iso":
      os.openApp("iso");
      return;
    case "docs":
      os.openApp("docs");
      return;

    default: {
      const forgeFile = getNode(os.fs, normalize(cmd, ctx.cwd));
      if (forgeFile && forgeFile.type === "file") return exec(`run ${cmd}`, ctx);
      if (/\s/.test(input) || /[^a-z0-9_.\-/]/i.test(input)) {
        await naturalLanguage(input, ctx);
        return;
      }
      ctx.print(`${cmd}: komut bulunamadı — "help" yaz`, "err");
      return;
    }
  }
}

export function commandExists(c: string) {
  return COMMANDS.includes(c);
}

export function getHistory() {
  return history;
}

export function parentPath(p: string) {
  return parentOf(p);
}

export function aiToCommand(_q: string) {
  return extractCode;
}
