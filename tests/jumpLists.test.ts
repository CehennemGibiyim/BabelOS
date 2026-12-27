import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seedDisk } from "../src/os/fs.ts";
import { en, STRINGS } from "../src/os/i18nDict.ts";
import {
  aggregateRecentItems,
  BROWSER_HOME_URL,
  CODE_SAMPLE_PATH,
  jumpListFor,
  MAX_START_RECENT_ITEMS,
  WRITER_NEW_DOC_PATH,
} from "../src/os/jumpLists.ts";

const APPS_WITH_JUMPS = ["files", "terminal", "browser", "code", "writer", "docs", "monitor", "control", "settings"];

describe("jumpListFor: Dosyalar", () => {
  it("standart yerleri props.path ile açar", () => {
    const items = jumpListFor("files");
    assert.deepEqual(items.map(i => i.id), ["files:docs", "files:projects", "files:images"]);
    assert.equal(items[0].props?.path, "/home/babel/Belgeler");
    assert.equal(items[1].props?.path, "/home/babel/Projeler");
    assert.equal(items[2].props?.path, "/home/babel/Gorseller");
    assert.ok(items.every(i => i.appId === "files" && i.labelKey));
  });

  it("sık kullanılan klasörleri dinamik öge olarak ekler", () => {
    const items = jumpListFor("files", { fs: seedDisk(), favoriteFolders: ["/usr/share"] });
    const fav = items.find(i => i.id === "files:fav:/usr/share");
    assert.equal(fav?.label, "share");
    assert.equal(fav?.props?.path, "/usr/share");
    assert.equal(fav?.labelKey, undefined);
  });

  it("standart yerle çakışan favoriyi tekilleştirir; dosya/kayıp favoriyi eler", () => {
    const items = jumpListFor("files", {
      fs: seedDisk(),
      favoriteFolders: ["/home/babel/Belgeler", "/home/babel/Belgeler/hosgeldin.md", "/yok/klasor"],
    });
    assert.deepEqual(items.map(i => i.id), ["files:docs", "files:projects", "files:images"]);
  });

  it("fs verilmezse favoriler çözülmez (yalnız standart yerler)", () => {
    const items = jumpListFor("files", { favoriteFolders: ["/usr/share"] });
    assert.equal(items.length, 3);
  });
});

describe("jumpListFor: diğer uygulamalar", () => {
  it("terminal yeni pencere ögesi props'lu (yeni pencere garantisi)", () => {
    const [item] = jumpListFor("terminal");
    assert.equal(item.appId, "terminal");
    assert.ok(item.props && typeof item.props === "object");
  });

  it("tarayıcı ana sayfa + yeni pencere", () => {
    const items = jumpListFor("browser");
    assert.equal(items[0].props?.url, BROWSER_HOME_URL);
    assert.ok(items[1].props);
    assert.equal(BROWSER_HOME_URL, "https://tr.wikipedia.org/wiki/Yapay_zek%C3%A2");
  });

  it("kod örnek dosyayı çalıştırma kipinde açar", () => {
    const [item] = jumpListFor("code");
    assert.equal(item.props?.path, CODE_SAMPLE_PATH);
    assert.equal(item.props?.mode, "run");
    assert.equal(CODE_SAMPLE_PATH, "/home/babel/Projeler/merhaba.js");
  });

  it("yazar yeni belge yolunu açar", () => {
    const [item] = jumpListFor("writer");
    assert.equal(item.props?.path, WRITER_NEW_DOC_PATH);
  });

  it("el kitabı tur ögesi; görev yöneticisi başlangıç paneli ögesi", () => {
    assert.equal(jumpListFor("docs")[0].props?.tour, true);
    const [mon] = jumpListFor("monitor");
    assert.equal(mon.props?.panel, "startup");
    assert.equal(mon.labelKey, "mon.startup");
  });

  it("denetim masası ve ayarlar sekme ögeleri taşır", () => {
    const control = jumpListFor("control");
    assert.deepEqual(control.map(i => i.props?.tab), ["network", "bt", "ses", "appearance", "devices"]);
    assert.ok(control.every(i => i.appId === "control"));
    const settings = jumpListFor("settings");
    assert.deepEqual(settings.map(i => i.props?.tab), ["gorunum", "kullanici", "uygulamalar", "update"]);
    assert.ok(settings.every(i => i.appId === "settings"));
  });

  it("bilinmeyen ve özel uygulamalarda liste boş", () => {
    assert.deepEqual(jumpListFor("custom:abc"), []);
    assert.deepEqual(jumpListFor("yok-boyle-uygulama"), []);
    assert.deepEqual(jumpListFor("weather"), []);
  });

  it("her listede kimlikler tekil", () => {
    for (const app of APPS_WITH_JUMPS) {
      const ids = jumpListFor(app, { fs: seedDisk(), favoriteFolders: ["/usr/share"] }).map(i => i.id);
      assert.equal(new Set(ids).size, ids.length, app);
    }
  });
});

describe("jumpListFor: i18n anahtarları", () => {
  it("tüm labelKey'ler TR ve EN sözlüklerinde var", () => {
    for (const app of APPS_WITH_JUMPS) {
      for (const item of jumpListFor(app, { fs: seedDisk(), favoriteFolders: ["/usr/share"] })) {
        if (!item.labelKey) continue;
        assert.ok(STRINGS[item.labelKey], `${app}: ${item.labelKey} TR'de yok`);
        assert.ok(en[item.labelKey], `${app}: ${item.labelKey} EN'de yok`);
      }
    }
    assert.ok(STRINGS["jump.title"] && en["jump.title"]);
    assert.ok(STRINGS["jump.recent"] && en["jump.recent"]);
  });
});

describe("jumpListFor: son kullanılanlar", () => {
  it("görev ögeleri tasks bölümünde işaretli", () => {
    assert.ok(jumpListFor("terminal").every(i => i.section === "tasks"));
    assert.ok(jumpListFor("files", { fs: seedDisk() }).every(i => i.section === "tasks"));
  });

  it("Dosyalar: var olan dizinler recent bölümüne gelir; yer/favori çakışması, dosya ve kayıp elenir", () => {
    const items = jumpListFor("files", {
      fs: seedDisk(),
      favoriteFolders: ["/var/log"],
      recentFiles: {
        files: ["/apps", "/home/babel/Belgeler", "/var/log", "/home/babel/Belgeler/hosgeldin.md", "/yok/klasor"],
      },
    });
    const recent = items.filter(i => i.section === "recent");
    assert.deepEqual(recent.map(i => i.id), ["files:recent:/apps"]);
    assert.equal(recent[0].label, "apps");
    assert.equal(recent[0].props?.path, "/apps");
    // Standart yer ve favori görev ögesi olarak kalır.
    assert.ok(items.some(i => i.id === "files:docs" && i.section === "tasks"));
    assert.ok(items.some(i => i.id === "files:fav:/var/log" && i.section === "tasks"));
  });

  it("Kod: var olan dosyalar recent olur; dizin elenir; kip taşınmaz", () => {
    const items = jumpListFor("code", {
      fs: seedDisk(),
      recentFiles: { code: ["/home/babel/Projeler/merhaba.js", "/home/babel/Belgeler/hosgeldin.md", "/home/babel/Projeler"] },
    });
    const recent = items.filter(i => i.section === "recent");
    assert.deepEqual(recent.map(i => i.label), ["merhaba.js", "hosgeldin.md"]);
    assert.equal(recent[0].props?.path, "/home/babel/Projeler/merhaba.js");
    assert.equal(recent[0].props?.mode, undefined);
  });

  it("Yazar: belgeler recent olur", () => {
    const items = jumpListFor("writer", {
      fs: seedDisk(),
      recentFiles: { writer: ["/home/babel/Belgeler/hosgeldin.md"] },
    });
    const recent = items.filter(i => i.section === "recent");
    assert.equal(recent.length, 1);
    assert.equal(recent[0].label, "hosgeldin.md");
  });

  it("Tarayıcı: adresler recent olur; ana sayfa ve http dışı elenir; uzun etiket kırpılır", () => {
    const longUrl = `https://example.com/${"a".repeat(60)}`;
    const items = jumpListFor("browser", {
      recentFiles: { browser: ["https://example.com/a", BROWSER_HOME_URL, "ftp://x.ornek", `  ${longUrl}  `] },
    });
    const recent = items.filter(i => i.section === "recent");
    assert.deepEqual(recent.map(i => i.props?.url), ["https://example.com/a", longUrl]);
    assert.equal(recent[1].label?.length, 48);
    assert.ok(recent[1].label?.endsWith("…"));
  });

  it("recent bağlamı yoksa yalnız görevler döner", () => {
    assert.ok(jumpListFor("code", { fs: seedDisk() }).every(i => i.section === "tasks"));
    assert.ok(jumpListFor("browser").every(i => i.section === "tasks"));
  });

  it("recent'lerle bile kimlikler tekil", () => {
    const ctx = {
      fs: seedDisk(),
      favoriteFolders: ["/usr/share"],
      recentFiles: {
        files: ["/apps", "/usr/share"],
        code: ["/home/babel/Projeler/merhaba.js"],
        writer: ["/home/babel/Belgeler/hosgeldin.md"],
        browser: ["https://example.com"],
      },
    };
    for (const app of APPS_WITH_JUMPS) {
      const ids = jumpListFor(app, ctx).map(i => i.id);
      assert.equal(new Set(ids).size, ids.length, app);
    }
  });
});

describe("aggregateRecentItems (Başlat son kullanılanlar)", () => {
  const ctx = {
    fs: seedDisk(),
    recentFiles: {
      files: ["/apps", "/usr/share"],
      code: ["/home/babel/Projeler/merhaba.js", "/home/babel/Belgeler/hosgeldin.md"],
      writer: ["/home/babel/Belgeler/hosgeldin.md"],
      browser: ["https://example.com/en-yeni", "https://example.com/ikinci"],
    },
  };

  it("uygulama içi MRU sırasını katmanlar: her uygulamanın yenisi önce", () => {
    const items = aggregateRecentItems(ctx);
    assert.deepEqual(items.map(i => i.id), [
      "files:recent:/apps",
      "code:recent:/home/babel/Projeler/merhaba.js",
      // writer'ın yenisi aynı turda geldiği için hosgeldin.md burada;
      // code'daki aynı hedef (rank 1) tekilleştirme ile elenir.
      "writer:recent:/home/babel/Belgeler/hosgeldin.md",
      "browser:recent:https://example.com/en-yeni",
      "files:recent:/usr/share",
      "browser:recent:https://example.com/ikinci",
    ]);
  });

  it("aynı hedefi tekilleştirir (writer + code aynı dosya)", () => {
    const items = aggregateRecentItems(ctx);
    const paths = items.map(i => String(i.props?.path ?? i.props?.url));
    assert.equal(new Set(paths).size, paths.length);
    assert.ok(items.every(i => i.section === "recent"));
  });

  it("sınıra uyar ve sınır parametresini onurlandırır", () => {
    assert.ok(aggregateRecentItems(ctx).length <= MAX_START_RECENT_ITEMS);
    assert.equal(aggregateRecentItems(ctx, 2).length, 2);
    assert.deepEqual(aggregateRecentItems(ctx, 2).map(i => i.appId), ["files", "code"]);
  });

  it("bağlam boşsa boş döner; geçersiz kayıtlar elenir", () => {
    assert.deepEqual(aggregateRecentItems({}), []);
    assert.deepEqual(aggregateRecentItems({ fs: seedDisk(), recentFiles: { files: ["/yok"] } }), []);
  });
});
