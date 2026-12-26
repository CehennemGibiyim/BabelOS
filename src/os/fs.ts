import type { FSNode } from "./types";

export const DISK_KEY = "babelos.fs.v1";
export const MAX_DISK_BACKUP_BYTES = 32 * 1024 * 1024;
const KEY = DISK_KEY;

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
          "ornek.pdf": file("ornek.pdf", "data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUiA1IDAgUl0gL0NvdW50IDIgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNyAwIFIgPj4gPj4gPj4KZW5kb2JqCjQgMCBvYmoKPDwgL0xlbmd0aCAxNTkgPj4Kc3RyZWFtCkJUIC9GMSAyNiBUZiA3MiA3NTAgVGQgKEJhYmVsT1Mgb3JuZWsgUERGKSBUaiBFVApCVCAvRjEgMTQgVGYgNzIgNzEwIFRkIChCdSBkb3N5YSBzYXlmYSBzYXlmYSBvbml6bGVtZSBvcm5lZ2lkaXIuKSBUaiBFVApCVCAvRjEgMTQgVGYgNzIgNjgwIFRkIChTYXlmYSAxKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvQ29udGVudHMgNiAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAvRjEgNyAwIFIgPj4gPj4gPj4KZW5kb2JqCjYgMCBvYmoKPDwgL0xlbmd0aCAxMTYgPj4Kc3RyZWFtCkJUIC9GMSAyNiBUZiA3MiA3NTAgVGQgKElraW5jaSBzYXlmYSkgVGogRVQKQlQgL0YxIDE0IFRmIDcyIDcxMCBUZCAoS2F5ZGlyYXJhayBzYXlmYWxhciBhcmFzaSBnZXplYmlsaXJzaW5pei4pIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNyAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlwZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA4CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMjEgMDAwMDAgbiAKMDAwMDAwMDI0NyAwMDAwMCBuIAowMDAwMDAwNDU3IDAwMDAwIG4gCjAwMDAwMDA1ODMgMDAwMDAgbiAKMDAwMDAwMDc1MCAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDggL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjgyMAolJUVPRgo="),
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
          "config.json": file("config.json", '{\n  "kernel": "babel-0.12.1-lts",\n  "session": "babel-shell-wayland",\n  "ai": { "provider": "auto", "local": "ollama" }\n}\n'),
        }),
      }),
    }),
    etc: dir("etc", {
      "os-release": file(
        "os-release",
        `NAME="BabelOS"\nID=babel\nVERSION="0.12.1 (Nebula)"\nPRETTY_NAME="BabelOS 0.12.1 — Nebula"\nHOME_URL="https://github.com/"\n`,
      ),
      "babeld.conf": file("babeld.conf", `# Sanal diskteki örnek dosya; gerçek babeld ayarlarını komut satırından alır.\nhttp = 127.0.0.1:1777\nproviders = ollama,puter,openai-compatible\nfallback = local-nucleus\nautostart = true\n`),
    }),
    usr: dir("usr", { bin: dir("bin"), share: dir("share") }),
    var: dir("var", { log: dir("log", { "babeld.log": file("babeld.log", "[bilgi] Sanal diskteki örnek günlük. ISO'da gerçek günlük: journalctl --user -u babeld\n") }) }),
    apps: dir("apps", {}),
  });
}

export function saveDisk(root: FSNode): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(root));
    return true;
  } catch {
    return false;
  }
}

/** Detect stale snapshots before writes. localStorage has no atomic CAS: truly
 * simultaneous writes from different processes can still race. */
export function createDiskSession(storage: Pick<Storage, "getItem" | "setItem">) {
  let snapshot: string | null | undefined;
  let state: "ready" | "damaged" | "unavailable" = "ready";
  let root: FSNode;
  try { snapshot = storage.getItem(KEY); } catch { snapshot = undefined; }
  if (snapshot === undefined) {
    state = "unavailable";
    root = seedDisk();
  } else if (snapshot === null) {
    root = seedDisk();
  } else {
    try { root = parseDiskBackup(snapshot, Infinity); }
    catch { state = "damaged"; root = seedDisk(); }
  }
  function save(nextRoot: FSNode, recover: boolean): "ok" | "conflict" | "unavailable" | "damaged" | "invalid" {
    if (snapshot === undefined) return "unavailable";
    try {
      if (storage.getItem(KEY) !== snapshot) return "conflict";
      if (state === "damaged" && !recover) return "damaged";
      let next: string;
      try {
        next = JSON.stringify(nextRoot);
        // Every committed disk must pass the same structural checks used at startup.
        // Backup file size is a separate limit; localStorage quotas vary by browser.
        parseDiskBackup(next, Infinity);
      } catch { return "invalid"; }
      // Serialization and validation can take time for a large tree. Another
      // tab may have written since the first check; recheck just before commit.
      // This is still not atomic with setItem and cannot eliminate all races.
      if (storage.getItem(KEY) !== snapshot) return "conflict";
      storage.setItem(KEY, next);
      snapshot = next;
      state = "ready";
      return "ok";
    } catch { return "unavailable"; }
  }
  return {
    initial: { root, state, raw: state === "damaged" ? snapshot as string : null },
    changed(): boolean {
      if (snapshot === undefined) return false;
      try { return storage.getItem(KEY) !== snapshot; } catch { return false; }
    },
    save: (root: FSNode) => save(root, false),
    restore: (root: FSNode) => save(root, true),
  };
}

export function resetDisk(): FSNode | null {
  const root = seedDisk();
  return saveDisk(root) ? root : null;
}

const reservedNames = new Set(["__proto__", "prototype", "constructor", ".", ".."]);
function validName(name: string): boolean {
  return name.length > 0 && name.length <= 255 && !reservedNames.has(name) && !/[\/\\\0]/.test(name);
}
function validPath(path: string): boolean {
  return normalize(path).split("/").filter(Boolean).every(validName);
}
const owns = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/** Validate untrusted JSON before replacing the current disk. */
export function parseDiskBackup(raw: string, maxBytes = MAX_DISK_BACKUP_BYTES): FSNode {
  // File.size and exports use UTF-8 bytes, not JavaScript UTF-16 code units.
  if (Number.isFinite(maxBytes) && (raw.length > maxBytes || new TextEncoder().encode(raw).byteLength > maxBytes)) {
    throw new Error("Yedek izin verilen boyut sınırını aşıyor.");
  }
  let root: unknown;
  try { root = JSON.parse(raw); } catch { throw new Error("Yedek geçerli JSON değil."); }
  const stack: Array<{ node: unknown; name: string; depth: number }> = [{ node: root, name: "/", depth: 0 }];
  let count = 0;
  while (stack.length) {
    const { node, name, depth } = stack.pop()!;
    if (++count > 10000 || depth > 64 || !node || typeof node !== "object" || Array.isArray(node)) throw new Error("Yedek yapısı geçersiz veya çok büyük.");
    const n = node as Record<string, unknown>;
    if (n.name !== name || typeof n.modified !== "number" || !Number.isFinite(n.modified)) throw new Error("Yedek düğümü geçersiz.");
    if (n.type === "file") {
      if (name === "/" || typeof n.content !== "string" || n.children !== undefined) throw new Error("Yedek dosyası geçersiz.");
    } else if (n.type === "dir") {
      if (!n.children || typeof n.children !== "object" || Array.isArray(n.children) || n.content !== undefined) throw new Error("Yedek dizini geçersiz.");
      for (const [childName, child] of Object.entries(n.children)) {
        if (!validName(childName)) throw new Error("Yedekte geçersiz bir ad var.");
        stack.push({ node: child, name: childName, depth: depth + 1 });
      }
    } else throw new Error("Yedekte bilinmeyen düğüm türü var.");
  }
  return root as FSNode;
}

/** Yol üzerindeki düğümü bulur. */
export function getNode(root: FSNode, path: string): FSNode | null {
  const p = normalize(path);
  if (p === "/") return root;
  let cur: FSNode = root;
  for (const seg of p.split("/").filter(Boolean)) {
    if (cur.type !== "dir" || !cur.children || !owns(cur.children, seg)) return null;
    cur = cur.children[seg];
  }
  return cur;
}

function clone(root: FSNode): FSNode {
  return JSON.parse(JSON.stringify(root));
}

export function writeFile(root: FSNode, path: string, content: string): { root: FSNode; ok: boolean; error?: string } {
  if (!validPath(path) || normalize(path) === "/") return { root, ok: false, error: "geçersiz yol" };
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
  if (!validPath(path)) return { root, ok: false, error: "geçersiz yol" };
  const next = clone(root);
  const parts = normalize(path).split("/").filter(Boolean);
  let cur: FSNode = next;
  for (const seg of parts) {
    if (!cur.children) cur.children = {};
    if (!owns(cur.children, seg)) cur.children[seg] = dir(seg);
    else if (cur.children[seg].type === "file") return { root, ok: false, error: "aynı adda dosya var" };
    cur = cur.children[seg];
  }
  return { root: next, ok: true };
}

export function remove(root: FSNode, path: string): { root: FSNode; ok: boolean; error?: string } {
  if (!validPath(path) || normalize(path) === "/") return { root, ok: false, error: "geçersiz yol" };
  const next = clone(root);
  const parent = getNode(next, parentOf(path));
  const name = baseName(path);
  if (!parent || parent.type !== "dir" || !parent.children || !owns(parent.children, name))
    return { root, ok: false, error: "böyle bir yol yok" };
  delete parent.children[name];
  return { root: next, ok: true };
}

export function rename(root: FSNode, path: string, newName: string): { root: FSNode; ok: boolean; error?: string } {
  if (!validPath(path) || normalize(path) === "/" || !validName(newName)) return { root, ok: false, error: "geçersiz ad" };
  const next = clone(root);
  const parent = getNode(next, parentOf(path));
  const name = baseName(path);
  if (!parent || parent.type !== "dir" || !parent.children || !owns(parent.children, name))
    return { root, ok: false, error: "böyle bir yol yok" };
  if (name === newName) return { root, ok: true };
  if (owns(parent.children, newName)) return { root, ok: false, error: "hedef zaten var" };
  const node = parent.children[name];
  delete parent.children[name];
  node.name = newName;
  node.modified = Date.now();
  parent.children[newName] = node;
  return { root: next, ok: true };
}

/** Çöp geri yükleme: `node`'u `destDir` altına yerleştirir (ad çakışması
 *  çağırıcıda çözülmüştür). Dizini de recursive taşır. */
export function insertAt(root: FSNode, destDir: string, node: FSNode): { root: FSNode; ok: boolean; error?: string } {
  if (!validPath(destDir) || !validName(node.name)) return { root, ok: false, error: "geçersiz yol" };
  const next = clone(root);
  const dir = getNode(next, destDir);
  if (!dir || dir.type !== "dir" || !dir.children) return { root, ok: false, error: "hedef klasör yok" };
  if (owns(dir.children, node.name)) return { root, ok: false, error: "hedef zaten var" };
  dir.children[node.name] = clone(node);
  dir.modified = Date.now();
  return { root: next, ok: true };
}

/** Kopyalama: `srcPath` düğümünü `destDir` altına yerleştirir; çakışmada
 *  Windows gibi "ad - kopya" üretir. Dizini de recursive kopyalar. */
export function copyInto(root: FSNode, srcPath: string, destDir: string): { root: FSNode; ok: boolean; error?: string } {
  if (!validPath(srcPath) || !validPath(destDir) || normalize(srcPath) === "/")
    return { root, ok: false, error: "geçersiz yol" };
  // Aynı klasöre kopyala serbesttir (çakışma "kopya" adıyla çözülür);
  // yalnız kendisine veya kendi altına kopya/t taşıma engellenir.
  if (normalize(destDir) === normalize(srcPath) || normalize(destDir).startsWith(normalize(srcPath) + "/"))
    return { root, ok: false, error: "bir öğeyi kendisine veya altına kopyalayamazsın" };
  const dest0 = getNode(root, destDir);
  if (!dest0 || dest0.type !== "dir" || !dest0.children) return { root, ok: false, error: "hedef klasör yok" };
  const src0 = getNode(root, srcPath);
  if (!src0) return { root, ok: false, error: "böyle bir yol yok" };
  const next = clone(root);
  const dest = getNode(next, destDir);
  const src = getNode(next, srcPath);
  if (!dest || dest.type !== "dir" || !dest.children || !src) return { root, ok: false, error: "hedef klasör yok" };
  let name = src.name;
  if (owns(dest.children, name)) {
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    let i = 1;
    while (owns(dest.children, `${stem} - kopya${i > 1 ? ` ${i}` : ""}${ext}`)) i++;
    name = `${stem} - kopya${i > 1 ? ` ${i}` : ""}${ext}`;
  }
  const copied = clone(src);
  copied.name = name;
  copied.modified = Date.now();
  dest.children[name] = copied;
  return { root: next, ok: true };
}

/** Taşıma: kopyala + kaynak sil (aynı atomik kök üzerinde). */
export function moveInto(root: FSNode, srcPath: string, destDir: string): { root: FSNode; ok: boolean; error?: string } {
  // Zaten hedefteyse değişiklik yok (kopyala+sil, adı "ad - kopya" yapardı).
  if (validPath(srcPath) && getNode(root, srcPath) && parentOf(srcPath) === normalize(destDir)) return { root, ok: true };
  const copied = copyInto(root, srcPath, destDir);
  if (!copied.ok) return copied;
  const removed = remove(copied.root, srcPath);
  if (!removed.ok) return { root, ok: false, error: removed.error };
  return removed;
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
  return { files, dirs, bytes };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
