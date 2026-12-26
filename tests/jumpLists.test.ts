import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seedDisk } from "../src/os/fs.ts";
import { en, STRINGS } from "../src/os/i18nDict.ts";
import {
  BROWSER_HOME_URL,
  CODE_SAMPLE_PATH,
  jumpListFor,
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
  });
});
