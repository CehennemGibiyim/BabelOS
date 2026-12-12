import type { FSNode } from "./types";

const KEY = "babelos.fs.v1";

export function dir(name: string, children: Record<string, FSNode> = {}): FSNode {
  return { name, type: "dir", children, modified: Date.now() };
}
export function file(name: string, content = ""): FSNode {
  return { name, type: "file", content, modified: Date.now() };
}

export function normalize(path: string, cwd = "/"): string {
  const abs = path.startsWith("/") ? path : join(cwd, path);
  const parts: string[] = [];
  for (const seg of abs.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return "/" + parts.join("/");
}

export function join(a: string, b: string): string {
  if (!a || a === "/") return "/" + b.replace(/^\//, "");
  return a.replace(/\/$/, "") + "/" + b.replace(/^\//, "");
}

export function parentOf(path: string): string {
  const p = normalize(path);
  const idx = p.lastIndexOf("/");
  return idx <= 0 ? "/" : p.slice(0, idx);
}

export function baseName(path: string): string {
  const p = normalize(path);
  return p === "/" ? "/" : p.slice(p.lastIndexOf("/") + 1);
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/** Varsayılan disk görüntüsü — ilk açılışta oluşturulur. */
export function seedDisk(): FSNode {
  return dir("/", {
    home: dir("home", {
      "babel": dir("babel", {
        Belgeler: dir("Belgeler", {
          "hosgeldin.md": file(
            "hosgeldin.md",
            `# BabelOS'e hoş geldin

Bu sistem **tek bir fikir** üzerine kurulu: yazılım kurmaya, ortam ayarlamaya
ve araç aramaya gerek yok. İş yapmak istediğin her şey bir **istek cümlesi**
olarak ifade edilir, geri kalanını Çekirdek (babeld) halleder.

- Windows'ta: Excel kur → dosya aç → formül yaz
- BabelOS'ta: \`ai "bu tabloyu kategorilere göre grupla ve özetle"\`

Bu dosyayı **Terminal** ya da **Dosyalar** uygulamasından düzenleyebilirsin.
`,
          ),
        }),
        Projeler: dir("Projeler", {
          "merhaba.js": file(
            "merhaba.js",
            `// BabelOS Kod Stüdyosu'nda "Çalıştır" ile gerçekten koşar
const sistem = ["çekirdek", "babeld", "kabuk", "pencere yöneticisi"];
console.log("BabelOS bileşenleri:", sistem.join(", "));
console.log("Toplam:", sistem.length, "modül hazır.");

for (let i = 1; i <= 3; i++) {
  console.log(\`çekirdek tik \${i} → ok\`);
}
`,
          ),
          "panel.html": file(
            "panel.html",
            `<h2>Canlı Panel</h2>
<p>Bu HTML, BabelOS sandbox'ında gerçekten çalışıyor.</p>
<button onclick="document.body.style.background='linear-gradient(90deg,#7c5cff,#00e5c0)'">Temayı değiştir</button>
`,
          ),
        }),
        ".babel": dir(".babel", {
          "config.json": file("config.json", '{\n  "kernel": "babel-0.9.2-lts",\n  "session": "babel-shell-wayland",\n  "ai": { "provider": "auto", "local": "ollama" }\n}\n'),
        }),
      }),
    }),
    etc: dir("etc", {
      "os-release": file(
        "os-release",
        `NAME="BabelOS"\nID=babel\nVERSION="0.9.2 (Nebula)"\nPRETTY_NAME="BabelOS 0.9.2 — Nebula"\nHOME_URL="https://github.com/"\n`,
      ),
      "babeld.conf": file("babeld.conf", `# babeld — yapay zeka daemon\nsocket = /run/babeld.sock\nhttp = 127.0.0.1:1777\nproviders = ollama,puter,openai-compatible\nfallback = local-nucleus\nautostart = true\n`),
    }),
    usr: dir("usr", { bin: dir("bin"), share: dir("share") }),
    var: dir("var", { log: dir("log", { "babeld.log": file("babeld.log", "[ok] babeld başlatıldı\n[ok] socket bağlandı: /run/babeld.sock\n") }) }),
    apps: dir("apps", {}),
  });
}

export function loadDisk(): FSNode {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as FSNode;
  } catch {
    /* bozuk disk → yeniden oluştur */
  }
  return seedDisk();
}

export function saveDisk(root: FSNode) {
  try {
    localStorage.setItem(KEY, JSON.stringify(root));
  } catch {
    /* kota dolu */
  }
}

export function resetDisk(): FSNode {
  localStorage.removeItem(KEY);
  const root = seedDisk();
  saveDisk(root);
  return root;
}

/** Yol üzerindeki düğümü bulur. */
export function getNode(root: FSNode, path: string): FSNode | null {
  const p = normalize(path);
  if (p === "/") return root;
  let cur: FSNode = root;
  for (const seg of p.split("/").filter(Boolean)) {
    if (cur.type !== "dir" || !cur.children || !cur.children[seg]) return null;
    cur = cur.children[seg];
  }
  return cur;
}

function clone(root: FSNode): FSNode {
  return JSON.parse(JSON.stringify(root));
}

export function writeFile(root: FSNode, path: string, content: string): { root: FSNode; ok: boolean; error?: string } {
  const next = clone(root);
  const parent = getNode(next, parentOf(path));
  if (!parent || parent.type !== "dir") return { root, ok: false, error: "böyle bir dizin yok" };
  parent.children = parent.children || {};
  const name = baseName(path);
  const existing = parent.children[name];
  if (existing && existing.type === "dir") return { root, ok: false, error: "hedef bir dizin" };
  parent.children[name] = { name, type: "file", content, modified: Date.now() };
  return { root: next, ok: true };
}

export function mkdir(root: FSNode, path: string): { root: FSNode; ok: boolean; error?: string } {
  const next = clone(root);
  const parts = normalize(path).split("/").filter(Boolean);
  let cur: FSNode = next;
  for (const seg of parts) {
    if (!cur.children) cur.children = {};
    if (!cur.children[seg]) cur.children[seg] = dir(seg);
    else if (cur.children[seg].type === "file") return { root, ok: false, error: "aynı adda dosya var" };
    cur = cur.children[seg];
  }
  return { root: next, ok: true };
}

export function remove(root: FSNode, path: string): { root: FSNode; ok: boolean; error?: string } {
  const next = clone(root);
  const parent = getNode(next, parentOf(path));
  const name = baseName(path);
  if (!parent || parent.type !== "dir" || !parent.children || !parent.children[name])
    return { root, ok: false, error: "böyle bir yol yok" };
  delete parent.children[name];
  return { root: next, ok: true };
}

export function rename(root: FSNode, path: string, newName: string): { root: FSNode; ok: boolean; error?: string } {
  const next = clone(root);
  const parent = getNode(next, parentOf(path));
  const name = baseName(path);
  if (!parent || parent.type !== "dir" || !parent.children || !parent.children[name])
    return { root, ok: false, error: "böyle bir yol yok" };
  const node = parent.children[name];
  delete parent.children[name];
  node.name = newName;
  node.modified = Date.now();
  parent.children[newName] = node;
  return { root: next, ok: true };
}

export function listDir(root: FSNode, path: string): FSNode[] {
  const n = getNode(root, path);
  if (!n || n.type !== "dir" || !n.children) return [];
  return Object.values(n.children).sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function diskUsage(root: FSNode): { files: number; dirs: number; bytes: number } {
  let files = 0,
    dirs = 0,
    bytes = 0;
  const walk = (n: FSNode) => {
    if (n.type === "file") {
      files++;
      bytes += (n.content || "").length;
    } else {
      dirs++;
      Object.values(n.children || {}).forEach(walk);
    }
  };
  Object.values(root.children || {}).forEach(walk);
  return { files, dirs: dirs - 1, bytes };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
