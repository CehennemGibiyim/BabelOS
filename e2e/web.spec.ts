import { test, expect, type Page } from "@playwright/test";

async function openSettingsSection(page: Page, section: "AI" | "Depolama") {
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await settings.getByRole("button", { name: /Kişiselleştirme/ }).click();
  const labels = { AI: /yapay zeka/i, Depolama: /depolama/i };
  await settings.getByRole("button", { name: labels[section] }).click();
}

async function openSettingsApps(page: Page) {
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await settings.getByRole("button", { name: /^Uygulamalar / }).click();
}

test("desktop, scene controls and persistence work in the repository subpath", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();
  await expect(page.locator(".engine-machine canvas")).toBeVisible();
  await page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" }).click();
  await page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" }).click();
  await expect(page.locator(".engine-horizon2027 canvas")).toBeVisible();
  await page.reload();
  await expect(page.locator(".engine-horizon2027 canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("local inference is routed to Ollama and streamed response is shown", async ({ page }) => {
  // Network responses are mocked: this validates the browser integration, not an installed model.
  await page.route("http://localhost:11434/api/tags", route => route.fulfill({ json: { models: [] }, headers: { "access-control-allow-origin": "*" } }));
  await page.route("http://localhost:11434/api/chat", async route => {
    expect(route.request().postDataJSON().model).toBe("llama3.2");
    await route.fulfill({ status: 200, contentType: "application/x-ndjson", headers: { "access-control-allow-origin": "*" }, body: '{"message":{"content":"Yerel model test yanıtı"},"done":true}\n' });
  });
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "AI");
  await page.getByRole("button", { name: /Ollama \(sunucu\)/ }).click();
  await page.getByRole("button", { name: /Bağlantıyı test et/ }).click();
  await expect(page.getByText("Yerel model test yanıtı")).toBeVisible();
});

test("local AI failure is visible instead of a false success", async ({ page }) => {
  await page.route("http://localhost:11434/api/tags", route => route.abort());
  await page.route("http://localhost:11434/api/chat", route => route.fulfill({ status: 404, body: "model not found", headers: { "access-control-allow-origin": "*" } }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "AI");
  await page.getByRole("button", { name: /Ollama \(sunucu\)/ }).click();
  await page.getByRole("button", { name: /Bağlantıyı test et/ }).click();
  await expect(page.locator("pre").filter({ hasText: "Ollama HTTP 404" })).toBeVisible();
});

test("disk backup can be restored and invalid backups do not replace it", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "Depolama");
  const input = page.getByLabel("Yedeği geri yükle");
  const backup = { name: "/", type: "dir", modified: 1, children: { note: { name: "note", type: "file", content: "yedek içeriği", modified: 1 } } };
  page.once("dialog", dialog => dialog.accept());
  await input.setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText("Yedek geri yüklendi")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.note.content)).toBe("yedek içeriği");
  await input.setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("Yedek yüklenemedi")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.note.content)).toBe("yedek içeriği");
});

test("quota failure on restore leaves the old disk intact", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "Depolama");
  const before = await page.evaluate(() => localStorage.getItem("babelos.fs.v1"));
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "babelos.fs.v1") throw new DOMException("Quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  page.once("dialog", dialog => dialog.accept());
  await page.getByLabel("Yedeği geri yükle").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ name: "/", type: "dir", modified: 1, children: {} })) });
  await expect(page.getByText("Disk kaydedilemedi")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("babelos.fs.v1"))).toBe(before);
});

test("three detailed Babel scenes animate, pause and use the real logo", async ({ page }) => {
  await page.goto("./");
  const next = page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" });
  await next.click(); // hypercore
  const ids = ["horizon2027", "constellation2027", "gateway2027"];
  for (const id of ids) {
    await next.click();
    const scene = page.locator(`.engine-${id}`);
    await expect(scene.locator(".brand-core img")).toBeVisible();
    await expect(scene.locator(":scope > img")).toHaveJSProperty("complete", true);
    await expect.poll(() => scene.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(0);
    const before = await scene.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    await expect.poll(() => scene.locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL()), { timeout: 5000 }).not.toBe(before);
  }
  await page.getByRole("button", { name: "Hareketi duraklat" }).click();
  await expect(page.locator(".wallpaper")).toHaveAttribute("data-motion", "off");
  const canvas = page.locator(".engine-gateway2027 canvas");
  const paused = await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await page.waitForTimeout(250);
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL())).toBe(paused);
});

test("planetary processors animate, keep the logo clear of the globe, and pause", async ({ page }) => {
  await page.goto("./");
  const next = page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" });
  for (let i = 0; i < 4; i++) await next.click();
  for (const id of ["aetherPlanet", "nexusPlanet", "singularityPlanet"]) {
    await next.click();
    const scene = page.locator(`.engine-${id}`);
    await expect(scene.locator(".planet-mark img")).toBeVisible();
    const canvas = scene.locator("canvas");
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(0);
    const before = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()), { timeout: 5000 }).not.toBe(before);
  }
  await page.getByRole("button", { name: "Hareketi duraklat" }).click();
  const canvas = page.locator(".engine-singularityPlanet canvas");
  const paused = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await page.waitForTimeout(250);
  expect(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL())).toBe(paused);
});

test("reduced-motion preference starts new planetary scene paused", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const next = page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" });
  for (let i = 0; i < 5; i++) await next.click();
  await expect(page.locator(".engine-aetherPlanet canvas")).toBeVisible();
  await expect(page.locator(".wallpaper")).toHaveAttribute("data-motion", "off");
});

test("new high-detail engines use animated machine rings and the BabelOS mark", async ({ page }) => {
  await page.goto("./");
  const next = page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" });
  for (let i = 0; i < 7; i++) await next.click();
  for (const id of ["infinityEngine", "prismEngine", "pulseEngine"]) {
    await next.click();
    const scene = page.locator(`.engine-${id}`);
    await expect(scene.locator(".engine-mark img")).toBeVisible();
    const canvas = scene.locator("canvas");
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(0);
    const before = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
    await expect.poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL()), { timeout: 10000 }).not.toBe(before);
  }
  await page.getByRole("button", { name: "Hareketi duraklat" }).click();
  const canvas = page.locator(".engine-pulseEngine canvas");
  const paused = await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await page.waitForTimeout(250);
  expect(await canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL())).toBe(paused);
});

test("a stale tab cannot overwrite disk changes from another tab", async ({ page, context }) => {
  await page.goto("./");
  const other = await context.newPage();
  await other.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "Depolama");
  const backup = { name: "/", type: "dir", modified: 1, children: { first: { name: "first", type: "file", content: "koru", modified: 1 } } };
  page.once("dialog", dialog => dialog.accept());
  await page.getByLabel("Yedeği geri yükle").setInputFiles({ name: "one.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText("Yedek geri yüklendi")).toBeVisible();
  await expect(other.getByRole("alert").filter({ hasText: "Disk başka bir sekmede değişti" })).toBeVisible();
  await other.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(other, "Depolama");
  other.once("dialog", dialog => dialog.accept());
  const otherBackup = { name: "/", type: "dir", modified: 1, children: {} };
  await other.getByLabel("Yedeği geri yükle").setInputFiles({ name: "two.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(otherBackup)) });
  await expect(other.getByText("Disk başka sekmede değişti", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.first.content)).toBe("koru");
  await other.reload();
  await expect(other.locator(".disk-conflict")).toHaveCount(0);
  await other.close();
});


test("JavaScript runner blocks network connections while ordinary code runs", async ({ page }) => {
  let reachedNetwork = false;
  await page.route("https://sandbox-network-test.invalid/**", route => {
    reachedNetwork = true;
    return route.fulfill({ status: 200, body: "unexpected" });
  });
  await page.goto("./");
  await page.locator('.dock-button[data-app="code"]').click();
  await page.locator("textarea").fill(`
    try {
      const request = new XMLHttpRequest();
      request.open('GET', 'https://sandbox-network-test.invalid/check', false);
      request.send();
      console.log('connection allowed');
    } catch (error) { console.log('connection blocked'); }
    console.log('normal execution works');
  `);
    await page.getByRole("button", { name: /Çalıştır/ }).click();
    // CSP engeli iki biçimde görünür: senkron XHR exception fırlatır (catch →
    // "connection blocked") ya da istek hiç oluşmaz (run catch'siz biter →
    // "allowed" log'u). Her iki durumda da asıl iddia ağ yığınına ulaşılmaması.
    await expect(page.getByText(/connection (blocked|allowed)/)).toBeVisible();
    await expect(page.getByText("normal execution works", { exact: false })).toBeVisible();
    expect(reachedNetwork).toBe(false);
});

test("editor and terminal allow keyboard focus to leave without trapping Tab", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="code"]').click();
  const editor = page.getByRole("textbox", { name: "Kod düzenleyici" });
  await editor.fill("abc");
  await editor.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Tab");
  await expect(editor).not.toBeFocused();
  await expect(editor).toHaveValue("abc");
  await page.getByRole("button", { name: "Girinti ekle" }).click();
  await expect(editor).toHaveValue("abc  ");
  await expect(editor).toBeFocused();
  const outline = await editor.evaluate(el => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe("none");

  await page.locator('.dock-button[data-app="terminal"]').click();
  const terminal = page.getByRole("textbox", { name: "Terminal komutu" });
  await terminal.fill("hel");
  await terminal.focus();
  await page.keyboard.press("Tab");
  const complete = page.getByRole("button", { name: "Komutu tamamla" });
  await expect(complete).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(terminal).toHaveValue("help");
  await expect(terminal).toBeFocused();
});

test("storage persistence is requested only after user action", async ({ page }) => {
  await page.addInitScript(() => {
    let requests = 0;
    Object.defineProperty(navigator, "storage", { configurable: true, value: {
      persisted: async () => false,
      persist: async () => { requests++; return true; },
      estimate: async () => ({ usage: 1024, quota: 10240 }),
    }});
    Object.defineProperty(window, "storageTestRequests", { get: () => requests });
  });
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "Depolama");
  await expect(page.getByRole("status").filter({ hasText: "tarayıcı depolamayı gerektiğinde silebilir" })).toBeVisible();
  await expect(page.getByText(/Tarayıcı tahmini:/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { storageTestRequests: number }).storageTestRequests)).toBe(0);
  await page.getByRole("button", { name: "Kalıcı depolama iste" }).click();
  await expect(page.getByRole("status").filter({ hasText: "kalıcı depolama verildi" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { storageTestRequests: number }).storageTestRequests)).toBe(1);
});

test("unreadable disk is preserved, downloadable, and restored only by explicit backup", async ({ page }) => {
  const damaged = '{"incomplete":';
  await page.addInitScript(raw => localStorage.setItem("babelos.fs.v1", raw), damaged);
  await page.goto("./");
  await expect(page.getByRole("alert").filter({ hasText: "Disk verisi okunamadı" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Ham veriyi indir" }).click();
  const saved = await download;
  const stream = await saved.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString()).toBe(damaged);
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "Depolama");
  await expect(page.getByRole("button", { name: /Diski yedekle/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Sistemi sıfırla" })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("babelos.fs.v1"))).toBe(damaged);
  const backup = { name: "/", type: "dir", modified: 1, children: { note: { name: "note", type: "file", content: "restored", modified: 1 } } };
  page.once("dialog", dialog => dialog.accept());
  await page.getByLabel("Yedeği geri yükle").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText("Yedek geri yüklendi")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Disk verisi okunamadı" })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.note.content)).toBe("restored");
});

test("launcher keeps keyboard focus inside and restores it after dismissal", async ({ page }) => {
  await page.goto("./");
  const launcherButton = page.locator(".launcher-button");
  await launcherButton.focus();
  await page.keyboard.press("Enter");
  const modal = page.getByRole("dialog", { name: "Uygulamalar" });
  const search = modal.getByRole("textbox", { name: "Ara" });
  await expect(search).toBeFocused();
  await expect(page.locator(".desktop-background").first()).toHaveAttribute("inert", "");
  await page.keyboard.press("Shift+Tab");
  const last = modal.locator("button").last();
  await expect(last).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  await search.fill("Kod");
  await page.keyboard.press("Shift+Tab");
  await expect(modal.locator("button").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(launcherButton).toBeFocused();
  await expect(page.locator(".desktop-background").first()).not.toHaveAttribute("inert", "");

  await page.keyboard.press("Control+k");
  const quick = page.getByRole("dialog", { name: "Ara" });
  await expect(quick.getByRole("textbox", { name: "Ara" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(launcherButton).toBeFocused();
});

test("excessive folder depth cannot make a saved disk unreadable", async ({ page }) => {
  await page.goto("./");
  const before = await page.evaluate(() => localStorage.getItem("babelos.fs.v1"));
  await page.locator('.dock-button[data-app="terminal"]').click();
  const terminal = page.getByRole("textbox", { name: "Terminal komutu" });
  const path = "/" + Array.from({ length: 65 }, (_, i) => `d${i}`).join("/");
  await terminal.fill(`mkdir ${path}`);
  await terminal.press("Enter");
  await expect(page.getByText("Disk sınırı aşıldı", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("babelos.fs.v1"))).toBe(before);
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "Disk verisi okunamadı" })).toHaveCount(0);
});

test("writer and terminal do not claim success when disk writes fail", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "babelos.fs.v1") throw new DOMException("Quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  const before = await page.evaluate(() => localStorage.getItem("babelos.fs.v1"));
  await page.locator('.dock-button[data-app="writer"]').click();
  const writer = page.getByRole("dialog", { name: "Yazar" });
  await writer.locator("textarea").fill("Kaybolmaması gereken metin");
  await writer.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Kaydedilemedi", { exact: true })).toBeVisible();
  await expect(page.getByText("Kaydedildi", { exact: true })).toHaveCount(0);
  await expect(writer.locator("textarea")).toHaveValue("Kaybolmaması gereken metin");
  await page.locator('.dock-button[data-app="terminal"]').click();
  const terminal = page.getByRole("textbox", { name: "Terminal komutu" });
  await terminal.fill("write /home/babel/Belgeler/deneme.txt test");
  await terminal.press("Enter");
  await expect(page.getByText("write: kaydedilemedi: /home/babel/Belgeler/deneme.txt", { exact: true })).toBeVisible();
  await expect(page.getByText(/✓ yazıldı: \/home\/babel\/Belgeler\/deneme.txt/)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("babelos.fs.v1"))).toBe(before);
});

test("image preview does not claim an unsaved image was written to disk", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="image"]').click();
  await page.getByRole("button", { name: "✦ Üret" }).click();
  await expect(page.getByText("yalnızca önizleme; sanal diske kaydedilmedi", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /diske yazıldı/ })).toHaveCount(0);
});

test("forge reports partial installation if app source cannot be saved", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "AI");
  await page.getByRole("button", { name: /Nucleus \(çevrimdışı\)/ }).click();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "babelos.fs.v1") throw new DOMException("Quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.locator('.dock-button[data-app="forge"]').click();
  await page.getByPlaceholder(/Örn: kategorili yapılacaklar/).fill("basit sayaç uygulaması");
  await page.getByRole("button", { name: /Üret ve kur/ }).click();
  await expect(page.getByText("Uygulama kısmen kuruldu", { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("status").filter({ hasText: "Kaynak dosyası sanal diske kaydedilemedi" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kaynağı aç" })).toBeDisabled();
});

test("local SVG can be explicitly saved twice without overwriting", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="image"]').click();
  await page.getByRole("button", { name: "✦ Üret" }).click();
  const save = page.getByRole("button", { name: "💾 Sanal diske kaydet" });
  await expect(save).toBeVisible();
  await save.click();
  await expect(page.getByRole("status").filter({ hasText: "sanal diske kaydedildi:" })).toBeVisible();
  await save.click();
  const children = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.home.children.babel.children.Gorseller.children);
  const names = Object.keys(children);
  expect(names).toHaveLength(2);
  expect(names.every(name => /^babel-art-.*\.svg$/.test(name))).toBe(true);
  for (const name of names) {
    expect(children[name].content).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(children[name].content).toContain("</svg>");
  }
  await page.reload();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.home.children.babel.children.Gorseller.children);
  expect(Object.keys(stored)).toEqual(names);
});

test("failed image save preserves preview and does not claim success", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="image"]').click();
  await page.getByRole("button", { name: "✦ Üret" }).click();
  const save = page.getByRole("button", { name: "💾 Sanal diske kaydet" });
  await expect(save).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "babelos.fs.v1") throw new DOMException("Quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await save.click();
  await expect(page.getByText("Görsel kaydedilemedi", { exact: true })).toBeVisible();
  await expect(page.getByText("Görsel kaydedildi", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "üretilen görsel" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "sanal diske kaydedilmedi" })).toBeVisible();
});

test("saved SVG previews as a sandboxed image and downloads without changing bytes", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="image"]').click();
  await page.getByRole("button", { name: "✦ Üret" }).click();
  await page.getByRole("button", { name: "💾 Sanal diske kaydet" }).click();
  await expect(page.getByRole("status").filter({ hasText: "sanal diske kaydedildi:" })).toBeVisible();
  const content = await page.evaluate(() => {
    const children = JSON.parse(localStorage.getItem("babelos.fs.v1")!).children.home.children.babel.children.Gorseller.children;
    const name = Object.keys(children)[0];
    return { name, svg: children[name].content as string };
  });
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "Görseller" }).click();
  const row = files.locator(".group").filter({ hasText: content.name });
  await row.getByText(content.name).click();
  const frame = files.locator('iframe[title$="SVG önizlemesi"]');
  await expect(frame).toHaveAttribute("sandbox", "");
  const image = frame.contentFrame().getByRole("img", { name: "SVG görsel önizlemesi" });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(640);
  const wait = page.waitForEvent("download");
  await row.getByRole("button", { name: `İndir: ${content.name}` }).click();
  const download = await wait;
  expect(download.suggestedFilename()).toBe(content.name);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString()).toBe(content.svg);
});

test("untrusted SVG preview does not execute script or fetch external images", async ({ page }) => {
  const malicious = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><script>parent.parent.postMessage('svg-ran','*')</script><image href="https://svg-preview-check.invalid/track" width="20" height="20"/><rect width="100" height="100" fill="blue"/></svg>`;
  let requested = false;
  await page.route("https://svg-preview-check.invalid/**", route => { requested = true; return route.abort(); });
  await page.addInitScript(svg => {
    const root = { name: "/", type: "dir", modified: 1, children: { "bad.svg": { name: "bad.svg", type: "file", modified: 1, content: svg } } };
    localStorage.setItem("babelos.fs.v1", JSON.stringify(root));
    (window as unknown as { svgRan: boolean }).svgRan = false;
    window.addEventListener("message", e => { if (e.data === "svg-ran") (window as unknown as { svgRan: boolean }).svgRan = true; });
  }, malicious);
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  await files.getByRole("button", { name: "vfs://" }).click();
  await files.getByText("bad.svg").first().click();
  const frame = files.locator('iframe[title$="SVG önizlemesi"]');
  await expect(frame).toHaveAttribute("sandbox", "");
  const image = frame.contentFrame().getByRole("img", { name: "SVG görsel önizlemesi" });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(100);
  expect(requested).toBe(false);
  expect(await page.evaluate(() => (window as unknown as { svgRan: boolean }).svgRan)).toBe(false);
});

test("HTML preview blocks external subresources while inline interactions work", async ({ page }) => {
  let requests = 0;
  await page.route("https://preview-test.invalid/**", route => { requests++; return route.abort(); });
  await page.goto("./");
  await page.locator('.dock-button[data-app="code"]').click();
  await page.getByRole("textbox", { name: "Dosya yolu" }).fill("/home/babel/Projeler/preview.html");
  await page.getByRole("textbox", { name: "Kod düzenleyici" }).fill(`<!doctype html><script>fetch('https://preview-test.invalid/fetch').catch(()=>{});</script><html><head><link rel="stylesheet" href="https://preview-test.invalid/style.css"></head><body><img src="https://preview-test.invalid/image.png"><button onclick="this.textContent='Çalıştı'">Dene</button></body></html>`);
  await page.getByRole("button", { name: "▶ Çalıştır" }).click();
  const frame = page.frameLocator('iframe[title="önizleme"]');
  await frame.getByRole("button", { name: "Dene" }).click();
  await expect(frame.getByRole("button", { name: "Çalıştı" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(requests).toBe(0);
  await expect(page.getByText(/HTML önizlemesi dış kaynakları/)).toBeVisible();
});


test("Files supports keyboard selection and opening with named actions", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="files"]').click();
  const files = page.getByRole("dialog", { name: "Dosyalar" });
  const folder = files.getByRole("button", { name: "Klasör: Belgeler" });
  await folder.focus();
  await page.keyboard.press("Enter");
  const heading = files.getByLabel("Klasör: /home/babel/Belgeler");
  await expect(heading).toBeFocused();
  await page.keyboard.press("Tab");
  const file = files.getByRole("button", { name: "Dosya: hosgeldin.md" });
  await expect(file).toBeFocused();
  await page.keyboard.press("Space");
  await expect(file).toHaveAttribute("aria-pressed", "true");
  await expect(files.locator("pre")).toContainText("BabelOS'e hoş geldin");
  await page.keyboard.press("Tab");
  await expect(files.getByRole("button", { name: "Aç: hosgeldin.md" })).toBeFocused();
  await file.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Kod düzenleyici" })).toBeVisible();
});

test("Ollama models are listed only on request and can be selected", async ({ page }) => {
  let requests = 0;
  await page.route("http://localhost:11434/api/tags", route => {
    requests++;
    return route.fulfill({ json: { models: [{ name: "small:latest" }, { name: "code:1b" }] }, headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsSection(page, "AI");
  await page.getByRole("button", { name: /Ollama \(sunucu\)/ }).click();
  await expect(page.getByText("Ollama: erişilebilir")).toBeVisible();
  const before = requests;
  await expect(page.getByLabel("Listeden model seç")).toHaveCount(0);
  await page.getByRole("button", { name: "Sunucudaki modelleri listele" }).click();
  await expect(page.getByRole("status").filter({ hasText: "2 model listelendi" })).toBeVisible();
  expect(requests).toBeGreaterThan(before);
  await page.getByLabel("Listeden model seç").selectOption("code:1b");
  await expect(page.getByLabel("Ollama model", { exact: true })).toHaveValue("code:1b");
});

test("Babel Web navigates valid addresses and offers a direct external tab", async ({ page, context }) => {
  await context.route("http://127.0.0.1:4173/test-browser-fixture", route => route.fulfill({ contentType: "text/html; charset=utf-8", body: "<h1>Test sayfası</h1>" }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="browser"]').click();
  const address = page.getByRole("textbox", { name: "Web adresi" });
  await address.fill("http://127.0.0.1:4173/test-browser-fixture");
  await page.getByRole("button", { name: "Git", exact: true }).click();
  await expect(page.locator('iframe[title="babel-web"]')).toHaveAttribute("src", "http://127.0.0.1:4173/test-browser-fixture");
  await expect(page.frameLocator('iframe[title="babel-web"]').getByRole("heading", { name: "Test sayfası" })).toBeVisible();
  const direct = page.getByRole("link", { name: /Normal tarayıcıda aç/ });
  await expect(direct).toHaveAttribute("href", "http://127.0.0.1:4173/test-browser-fixture");
  const newPage = context.waitForEvent("page");
  await direct.click();
  const opened = await newPage;
  await opened.waitForLoadState();
  expect(opened.url()).toBe("http://127.0.0.1:4173/test-browser-fixture");
  await opened.close();
  await address.fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Git", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Yalnızca HTTP" })).toBeVisible();
  await expect(direct).toHaveCount(0);
});

test("reader is opt-in and reports external service errors", async ({ page }) => {
  let readerRequests = 0;
  await page.route("https://r.jina.ai/**", route => { readerRequests++; return route.fulfill({ status: 503, body: "down" }); });
  await page.goto("./");
  await page.locator('.dock-button[data-app="browser"]').click();
  expect(readerRequests).toBe(0);
  await page.getByText("Bilgi ve gizlilik").click();
  await expect(page.getByText(/son gidilen adresin tamamını üçüncü taraf/)).toBeVisible();
  await page.getByRole("button", { name: "Metni getir (adres üçüncü tarafa gider)" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Okuma servisi yanıt vermedi" })).toBeVisible();
  expect(readerRequests).toBe(1);
});

test("YouTube video links use the embed endpoint within Babel Web", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/embed/abcdefghijk", route => route.fulfill({ contentType: "text/html; charset=utf-8", body: "<p>Video test çerçevesi</p>" }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="browser"]').click();
  await page.getByRole("textbox", { name: "Web adresi" }).fill("https://www.youtube.com/watch?v=abcdefghijk");
  await page.getByRole("button", { name: "Git", exact: true }).click();
  const frame = page.locator('iframe[title="babel-web"]');
  await expect(frame).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/abcdefghijk");
  await expect(frame.contentFrame().getByText("Video test çerçevesi")).toBeVisible();
  await expect(page.getByRole("link", { name: /Normal tarayıcıda aç/ })).toHaveAttribute("href", "https://www.youtube.com/watch?v=abcdefghijk");
});

test("desktop no longer offers or creates machine ambience", async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.AudioContext;
    Object.defineProperty(window, "AudioContext", { configurable: true, value: class extends original {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        (window as unknown as { ambienceContexts: number }).ambienceContexts++;
      }
    }});
    (window as unknown as { ambienceContexts: number }).ambienceContexts = 0;
  });
  await page.goto("./");
  await expect(page.getByRole("button", { name: "Makine sesini aç" })).toHaveCount(0);
  await page.getByRole("button", { name: "Sonraki canlı duvar kâğıdı" }).click();
  expect(await page.evaluate(() => (window as unknown as { ambienceContexts: number }).ambienceContexts)).toBe(0);
});

test("a .bapp package installs, runs and leaves a desktop shortcut", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsApps(page);
  const pkg = {
    format: "babelos.app", version: 1, id: "saha-araci", name: "Saha Aracı", icon: "🛠",
    desc: "E2E kurulum testi", shortcut: true, provider: "test",
    html: '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Saha Aracı</title></head><body><h1 id="k">Saha aracı çalışıyor</h1></body></html>',
  };
  // Install through the same file picker a user uses.
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "saha-araci.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(page.getByText("Saha Aracı kuruldu")).toBeVisible();
  await expect(page.getByText("/apps/saha-araci.html")).toBeVisible();
  await page.locator('.os-window[aria-label="Ayarlar"] .window-buttons button').nth(2).click();

  // The shortcut appears on the desktop and launching it runs the packaged app.
  const shortcut = page.locator(".desktop-shortcut", { hasText: "Saha Aracı" });
  await expect(shortcut).toBeVisible();
  await shortcut.click();
  const frame = page.frameLocator('iframe[title="Saha Aracı"]');
  await expect(frame.locator("#k")).toHaveText("Saha aracı çalışıyor");

  // Persisted installs survive a reload; uninstalling removes the shortcut.
  await page.reload();
  await expect(page.locator(".desktop-shortcut", { hasText: "Saha Aracı" })).toBeVisible();
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsApps(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Kaldır" }).first().click();
  await expect(page.locator(".desktop-shortcut", { hasText: "Saha Aracı" })).toHaveCount(0);
});

test("an invalid package is rejected with a readable reason and installs nothing", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  await openSettingsApps(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({
    name: "bozuk.bapp", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "babelos.app", version: 1, id: "x", name: "X", html: '<script src="https://evil.example/x.js"></script>' })),
  });
  await expect(page.getByText("Paket kurulamadı")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("babelos.customapps.v1"))).toBe(null);
});

test("a rule extension installs, applies CSS to the embedded page and can be disabled", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();
  await page.locator('.dock-button[data-app="extensions"]').click();
  const dialog = page.getByRole("dialog", { name: "Eklentiler" });
  await expect(dialog.getByText("Tarayıcı eklentileri")).toBeVisible();

  const ext = {
    format: "babelos.extension", version: 1, id: "e2e-temiz-oku", name: "E2E Temiz Oku", icon: "📖",
    desc: "test", kind: "rules", provider: "test",
    rules: [{
      id: "ana", label: "Ana kural",
      urls: [{ type: "domain", value: "example.com" }],
      hide: ["aside"], css: "h1 { color: rgb(255, 0, 0) !important; }",
    }],
  };
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /\.bext dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "e2e-temiz-oku.bext", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ext)) });
  await expect(dialog.getByText(/1 etkin kural/)).toBeVisible();

  // The rule test panel matches without any network request.
  await dialog.getByLabel("Test adresi").fill("https://news.example.com/a");
  await expect(dialog.getByText("E2E Temiz Oku").first()).toBeVisible();
  await expect(dialog.getByText(/aside gizlenir/)).toBeVisible();

  // Persisted after reload and switchable off.
  await page.reload();
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]"));
  expect(persisted.map((e: { id: string }) => e.id)).toContain("e2e-temiz-oku");
  await page.locator('.dock-button[data-app="extensions"]').click();
  const reloaded = page.getByRole("dialog", { name: "Eklentiler" });
  await expect(reloaded.getByText("E2E Temiz Oku").first()).toBeVisible();
  await reloaded.getByRole("checkbox", { name: "etkin" }).uncheck();
  await expect(reloaded.getByText(/0 etkin kural/)).toBeVisible();
});

test("a script extension is refused in the web demo with a readable reason", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="extensions"]').click();
  const dialog = page.getByRole("dialog", { name: "Eklentiler" });
  const ext = {
    format: "babelos.extension", version: 1, id: "e2e-betik", name: "E2E Betik", kind: "script",
    script: "document.title = 'x'", matches: ["example.com"],
    permissionNote: "yalnızca test başlığını değiştirir",
  };
  page.once("dialog", (d) => d.accept());
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /\.bext dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "e2e-betik.bext", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ext)) });
  await expect(page.getByText("Eklenti kurulamadı")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("babelos.extensions.v1"))).toBe(null);
});

test("a signed package installs as trusted and a tampered copy is refused", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const dialog = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);

  // Create a publisher key in this browser and read the public part back.
  await dialog.getByLabel("Yayıncı adı").fill("E2E Yayıncı");
  await dialog.getByRole("button", { name: /Anahtar oluştur/ }).click();
  await expect(dialog.getByText("E2E Yayıncı").first()).toBeVisible();
  const identity = await page.evaluate(() => {
    const raw = localStorage.getItem("babelos.publisher.v1");
    if (!raw) throw new Error("identity missing");
    const value = JSON.parse(raw);
    return { name: value.name, publicKey: value.publicKey, keyId: value.keyId, privateKey: value.privateKey };
  });
  expect(identity.name).toBe("E2E Yayıncı");
  expect(identity.keyId).toMatch(/^[0-9a-f]{32}$/);

  // Sign the same payload format the app uses, using the page's own WebCrypto.
  const signedPackage = await page.evaluate(async ({ identity }) => {
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
    };
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const key = await crypto.subtle.importKey("jwk", identity.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const pkg = {
      format: "babelos.app", version: 1, id: "e2e-imzali", name: "E2E İmzalı", icon: "🔏",
      desc: "imza testi", shortcut: true, provider: "test",
      html: "<!doctype html><html lang=\"tr\"><body><h1>imzalı</h1></body></html>",
    };
    const payload = new TextEncoder().encode(canonical(pkg));
    const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, payload));
    return { ...pkg, signature: {
      alg: "ecdsa-p256-sha256", publicKey: identity.publicKey, signature: b64(signature),
      signer: identity.name, signedAt: new Date().toISOString(), keyId: identity.keyId,
    } };
  }, { identity });

  // The signer key is not in the trusted list yet, so the user is asked explicitly.
  page.once("dialog", (d) => d.accept());
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "e2e-imzali.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signedPackage)) });
  await expect(dialog.getByText("E2E İmzalı").first()).toBeVisible();
  await expect(dialog.getByText(/imzalı \(E2E Yayıncı\)/)).toBeVisible();

  // Tampering after signing must be refused, not installed.
  const tampered = { ...signedPackage, id: "e2e-tahrif", name: "E2E Tahrif", html: "<!doctype html><h1>değişti</h1>" };
  const chooser2 = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser2).setFiles({ name: "e2e-tahrif.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(tampered)) });
  await expect(page.getByText("Paket reddedildi")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id))).not.toContain("e2e-tahrif");
});

test("revoking a publisher key blocks its previously signed package", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const dialog = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);

  await dialog.getByLabel("Yayıncı adı").fill("İptal Yayıncısı");
  await dialog.getByRole("button", { name: /Anahtar oluştur/ }).click();
  const identity = await page.evaluate(() => {
    const value = JSON.parse(localStorage.getItem("babelos.publisher.v1")!);
    return { name: value.name, publicKey: value.publicKey, keyId: value.keyId, privateKey: value.privateKey };
  });

  const signedPackage = await page.evaluate(async ({ identity }) => {
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
    };
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const key = await crypto.subtle.importKey("jwk", identity.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const pkg = {
      format: "babelos.app", version: 1, id: "e2e-iptal", name: "E2E İptal Paketi", icon: "▣",
      desc: "iptal testi", shortcut: false, provider: "test",
      html: '<!doctype html><html lang="tr"><body><h1>iptal</h1></body></html>',
    };
    const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(canonical(pkg))));
    return { ...pkg, signature: {
      alg: "ecdsa-p256-sha256", publicKey: identity.publicKey, signature: b64(signature),
      signer: identity.name, signedAt: new Date().toISOString(), keyId: identity.keyId,
    } };
  }, { identity });

  // Revoke the publisher key, then try to install its (still validly signed) package.
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: /Kendi anahtarımı iptal et/ }).click();
  await expect(dialog.getByText("İptal edilmiş anahtar yok.")).toHaveCount(0);
  await expect(dialog.getByText(/İptal Yayıncısı/).first()).toBeVisible();

  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "e2e-iptal.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signedPackage)) });
  await expect(page.getByText("Paket reddedildi")).toBeVisible();
  const installedIds = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id));
  expect(installedIds).not.toContain("e2e-iptal");
});

test("a signed extension installs as signed and tampering is refused", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);
  await settings.getByLabel("Yayıncı adı").fill("Eklenti Yayıncısı");
  await settings.getByRole("button", { name: /Anahtar oluştur/ }).click();
  const identity = await page.evaluate(() => {
    const value = JSON.parse(localStorage.getItem("babelos.publisher.v1")!);
    return { name: value.name, publicKey: value.publicKey, keyId: value.keyId, privateKey: value.privateKey };
  });

  const signed = await page.evaluate(async ({ identity }) => {
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
    };
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const key = await crypto.subtle.importKey("jwk", identity.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const ext = {
      format: "babelos.extension", version: 1, id: "e2e-imzali-eklenti", name: "E2E İmzalı Eklenti", icon: "🔏",
      desc: "imzalı", kind: "rules", provider: "test",
      rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }], hide: ["aside"] }],
    };
    const signature = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(canonical(ext))));
    return { ...ext, signature: {
      alg: "ecdsa-p256-sha256", publicKey: identity.publicKey, signature: b64(signature),
      signer: identity.name, signedAt: new Date().toISOString(), keyId: identity.keyId,
    } };
  }, { identity });

  // Install from the Extensions app, which owns the .bext picker.
  await page.locator('.dock-button[data-app="extensions"]').click();
  const dialog = page.getByRole("dialog", { name: "Eklentiler" });
  // Signed by an untrusted publisher: user must approve explicitly.
  page.once("dialog", (d) => d.accept());
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /\.bext dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "e2e-imzali-eklenti.bext", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signed)) });
  await expect(dialog.getByText("E2E İmzalı Eklenti").first()).toBeVisible();
  await expect(dialog.getByText(/imzalı \(Eklenti Yayıncısı\)/).first()).toBeVisible();

  // Tampering after signing must be refused by the extension gate too.
  const tampered = { ...signed, id: "e2e-eklenti-tahrif", name: "E2E Tahrif Eklenti", rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "evil.example" }] }] };
  const chooser2 = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /\.bext dosyası seç ve kur/ }).click();
  await (await chooser2).setFiles({ name: "e2e-eklenti-tahrif.bext", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(tampered)) });
  await expect(page.getByText("Eklenti reddedildi").first()).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]").map((e: { id: string }) => e.id))).not.toContain("e2e-eklenti-tahrif");
});

test("the store installs from a verified catalog and refuses a tampered one", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  await expect(dialog.getByText("Eklenti Mağazası")).toBeVisible();

  await dialog.getByRole("button", { name: /Yerleşik mağazayı aç/ }).click();
  await expect(dialog.getByText("BabelOS Örnek Mağazası", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Temiz Oku").first()).toBeVisible();
  await expect(dialog.getByText(/3 kayıt · kaynak: yerleşik/)).toBeVisible();

  // Install one entry with the store's one-click button.
  await dialog.getByRole("button", { name: "Kur", exact: true }).first().click();
  await expect(page.getByText("Temiz Oku kuruldu").first()).toBeVisible();
  // Exactly one notification: the store must not duplicate the installer's message.
  await expect(page.getByText("Temiz Oku kuruldu")).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: "Kurulu", exact: true })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]").map((e: { id: string }) => e.id))).toContain("temiz-oku");

  // An unsigned catalog is accepted (entries are re-checked individually), but its
  // entry with a bogus signature must be flagged and refused on install.
  const bogus = await page.evaluate(() => ({
    format: "babelos.catalog", version: 1, name: "İmzasız Mağaza",
    entries: [{
      id: "sahte",
      manifest: {
        format: "babelos.extension", version: 1, id: "sahte", name: "Sahte Kayıt", icon: "🧩",
        desc: "bozuk imza", kind: "rules", provider: "x",
        rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }] }],
        signature: {
          alg: "ecdsa-p256-sha256", publicKey: "B".repeat(87) + "=", signature: "A".repeat(86) + "==",
          signer: "sahte", signedAt: new Date().toISOString(), keyId: "0".repeat(32),
        },
      },
    }],
  }));
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Katalog dosyası yükle/ }).click();
  await (await chooser).setFiles({ name: "imzasiz.bcatalog", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bogus)) });
  await expect(dialog.getByText("Sahte Kayıt").first()).toBeVisible();
  await expect(dialog.getByText(/imza geçersiz/).first()).toBeVisible();

  // Installing it is refused: the entry's own signature does not verify.
  await dialog.getByRole("button", { name: "Kur", exact: true }).click();
  await expect(page.getByText("Eklenti reddedildi").first()).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]").map((e: { id: string }) => e.id))).not.toContain("sahte");

  // A catalog that carries a broken top-level signature is refused entirely.
  const tamperedCatalog = { ...bogus, name: "Tahrif Edilmiş Mağaza", signature: bogus.entries[0].manifest.signature };
  const chooser2 = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: /Katalog dosyası yükle/ }).click();
  await (await chooser2).setFiles({ name: "tahrif.bcatalog", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(tamperedCatalog)) });
  await expect(dialog.getByText(/Katalog imzası geçersiz/)).toBeVisible();
  await expect(dialog.getByText("Sahte Kayıt")).toHaveCount(0);
});

test("store fetches a catalog URL, caches it and falls back to cache when offline", async ({ page }) => {
  const manifest = {
    format: "babelos.extension", version: 1, id: "ag-eklentisi", name: "Ağ Eklentisi", icon: "🌐",
    desc: "ağdan gelen katalog", kind: "rules", provider: "test",
    rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }] }],
  };
  const catalog = { format: "babelos.catalog", version: 1, name: "Ağ Kataloğu", entries: [{ id: "ag-kaydi", manifest }] };
  const url = "https://katalog.example/liste.bcatalog";
  let online = true;
  await page.route("https://katalog.example/**", (route) => online
    ? route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(catalog), headers: { "access-control-allow-origin": "*" } })
    : route.abort());

  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  await dialog.getByLabel("Katalog adresi").fill(url);
  await dialog.getByRole("button", { name: /Katalog adresinden getir/ }).click();
  await expect(dialog.getByText("Katalog getirildi.")).toBeVisible();
  await expect(dialog.getByText("Ağ Eklentisi").first()).toBeVisible();

  // The verified text was cached and can be re-opened later, offline.
  online = false;
  await dialog.getByLabel("Katalog adresi").fill(url);
  await dialog.getByRole("button", { name: /Katalog adresinden getir/ }).click();
  await expect(dialog.getByText(/önbellekten gösteriliyor/)).toBeVisible();
  await expect(dialog.getByText("Ağ Eklentisi").first()).toBeVisible();

  // Cache survives a reload and is re-verified when opened.
  await page.reload();
  await page.locator('.dock-button[data-app="store"]').click();
  const reopened = page.getByRole("dialog", { name: "Mağaza" });
  await reopened.getByRole("button", { name: /Önbellekteki kataloğu aç/ }).click();
  await expect(reopened.getByText(/yeniden doğrulandı/)).toBeVisible();
  await expect(reopened.getByText("Ağ Eklentisi").first()).toBeVisible();
});

test("store refuses non-HTTPS and credentialed catalog addresses before any request", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  for (const [address, reason] of [
    ["http://example.com/k", /yalnızca HTTPS/],
    ["https://user:pass@example.com/k", /kullanıcı adı veya parola/],
    ["https://example.com:8443/k", /443/],
  ] as const) {
    await dialog.getByLabel("Katalog adresi").fill(address);
    await dialog.getByRole("button", { name: /Katalog adresinden getir/ }).click();
    await expect(dialog.getByText(reason)).toBeVisible();
  }
});

test("revoking a publisher key stops the extension and app installed before the revocation", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".desktop")).toBeVisible();

  // Windows are stacked: close one before using the other so clicks are never
  // intercepted by an overlapping window.
  const closeWindow = async (name: string) => {
    const dialog = page.getByRole("dialog", { name, exact: true });
    await dialog.getByRole("button", { name: "Kapat" }).click();
    await expect(dialog).toHaveCount(0);
  };
  const openSettings = async () => {
    await page.locator('.dock-button[data-app="settings"]').click();
    const settings = page.getByRole("dialog", { name: "Ayarlar", exact: true });
    await openSettingsApps(page);
    return settings;
  };
  const openExtensions = async () => {
    await page.locator('.dock-button[data-app="extensions"]').click();
    return page.getByRole("dialog", { name: "Eklentiler", exact: true });
  };

  // Create a publisher key in this browser.
  let settings = await openSettings();
  await settings.getByLabel("Yayıncı adı").fill("İptal Sonrası Yayıncı");
  await settings.getByRole("button", { name: /Anahtar oluştur/ }).click();
  const identity = await page.evaluate(() => {
    const value = JSON.parse(localStorage.getItem("babelos.publisher.v1")!);
    return { name: value.name, publicKey: value.publicKey, keyId: value.keyId, privateKey: value.privateKey };
  });
  expect(identity.keyId).toMatch(/^[0-9a-f]{32}$/);
  await closeWindow("Ayarlar");

  // Sign one extension and one app with that key, using the page's own WebCrypto.
  const signed = await page.evaluate(async ({ identity }) => {
    const canonical = (value: unknown): string => {
      if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
      if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
      const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
    };
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const key = await crypto.subtle.importKey("jwk", identity.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sign = async (body: Record<string, unknown>) => ({
      ...body,
      signature: {
        alg: "ecdsa-p256-sha256", publicKey: identity.publicKey,
        signature: b64(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(canonical(body))))),
        signer: identity.name, signedAt: new Date().toISOString(), keyId: identity.keyId,
      },
    });
    const extension = await sign({
      format: "babelos.extension", version: 1, id: "iptal-sonrasi-eklenti", name: "İptal Sonrası Eklenti", icon: "📖",
      desc: "iptal sonrası durmalı", kind: "rules", provider: "test",
      rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }], hide: ["aside"] }],
    });
    const app = await sign({
      format: "babelos.app", version: 1, id: "iptal-sonrasi-uygulama", name: "İptal Sonrası Uygulama", icon: "🛠",
      desc: "iptal sonrası açılmamalı", shortcut: true, provider: "test",
      html: '<!doctype html><html lang="tr"><body><h1 id="k">çalışıyor</h1></body></html>',
    });
    return { extension, app };
  }, { identity });

  // Install both while the key is still valid (untrusted publisher → explicit approval).
  let extensions = await openExtensions();
  page.once("dialog", (d) => d.accept());
  const extChooser = page.waitForEvent("filechooser");
  await extensions.getByRole("button", { name: /\.bext dosyası seç ve kur/ }).click();
  await (await extChooser).setFiles({ name: "iptal-sonrasi-eklenti.bext", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signed.extension)) });
  await expect(extensions.getByText("İptal Sonrası Eklenti").first()).toBeVisible();
  await closeWindow("Eklentiler");

  settings = await openSettings();
  page.once("dialog", (d) => d.accept());
  const appChooser = page.waitForEvent("filechooser");
  await settings.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await appChooser).setFiles({ name: "iptal-sonrasi-uygulama.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signed.app)) });
  await expect(page.getByText("İptal Sonrası Uygulama kuruldu")).toBeVisible();
  await closeWindow("Ayarlar");

  // Both installs remembered the signing key fingerprint: that is what makes a
  // later revocation enforceable.
  const stored = await page.evaluate(() => ({
    extensions: JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]"),
    apps: JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]"),
  }));
  expect(stored.extensions[0].signerKeyId).toBe(identity.keyId);
  expect(stored.apps[0].signerKeyId).toBe(identity.keyId);

  // The app opens before revocation: the shortcut really works.
  const shortcut = page.locator(".desktop-shortcut", { hasText: "İptal Sonrası Uygulama" });
  await shortcut.dblclick();
  await expect(page.frameLocator('iframe[title="İptal Sonrası Uygulama"]').locator("#k")).toHaveText("çalışıyor");
  await closeWindow("İptal Sonrası Uygulama");

  // Revoke the publisher key.
  settings = await openSettings();
  page.once("dialog", (d) => d.accept());
  await settings.getByRole("button", { name: /Kendi anahtarımı iptal et/ }).click();
  await expect(settings.getByText(/İptal Sonrası Yayıncı/).first()).toBeVisible();
  await closeWindow("Ayarlar");

  // The already-installed extension no longer applies its rules.
  extensions = await openExtensions();
  await expect(extensions.getByText(/1 durduruldu/)).toBeVisible();
  await expect(extensions.getByText(/yayıncı anahtarı iptal edildi — çalışmıyor/)).toBeVisible();
  await extensions.getByLabel("Test adresi").fill("https://news.example.com/a");
  await expect(extensions.getByText("Bu adres için etkin kural yok.")).toBeVisible();
  await closeWindow("Eklentiler");

  // The already-installed app refuses to open.
  await shortcut.dblclick();
  await expect(page.getByText("İptal Sonrası Uygulama açılamadı").first()).toBeVisible();
  await expect(page.locator('iframe[title="İptal Sonrası Uygulama"]')).toHaveCount(0);

  // Reinstalling the same signed file is still refused.
  settings = await openSettings();
  const again = page.waitForEvent("filechooser");
  await settings.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await again).setFiles({ name: "iptal-sonrasi-uygulama.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(signed.app)) });
  await expect(page.getByText("Paket reddedildi")).toBeVisible();
});

test("the store offers an update for a newer catalog version and keeps user state", async ({ page }) => {
  const baseManifest = {
    format: "babelos.extension", version: 1, id: "guncellenen", name: "Güncellenen Eklenti", icon: "🔄",
    desc: "sürüm 1", kind: "rules", provider: "test", packageVersion: "1.0.0",
    rules: [{ id: "ana", label: "Ana", urls: [{ type: "domain", value: "example.com" }], hide: ["aside"] }],
  };
  const newerManifest = { ...baseManifest, desc: "sürüm 2", packageVersion: "1.1.0" };
  const url = "https://surum.example/katalog.bcatalog";
  let manifest: typeof baseManifest = baseManifest;
  await page.route("https://surum.example/**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ format: "babelos.catalog", version: 1, name: "Sürüm Kataloğu", entries: [{ id: "guncellenen-kaydi", manifest }] }),
    headers: { "access-control-allow-origin": "*" },
  }));

  const openStore = async () => {
    await page.locator('.dock-button[data-app="store"]').click();
    const dialog = page.getByRole("dialog", { name: "Mağaza" });
    await dialog.getByLabel("Katalog adresi").fill(url);
    await dialog.getByRole("button", { name: /Katalog adresinden getir/ }).click();
    await expect(dialog.getByText("Güncellenen Eklenti").first()).toBeVisible();
    return dialog;
  };

  await page.goto("./");

  // v1 kurulur; katalog aynı sürümü sunuyorsa güncelleme önerilmez.
  let dialog = await openStore();
  await expect(dialog.getByText(/v1\.0\.0/).first()).toBeVisible();
  await dialog.getByRole("button", { name: "Kur", exact: true }).click();
  await expect(page.getByText("Güncellenen Eklenti kuruldu").first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Kurulu", exact: true })).toBeVisible();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]")[0]);
  expect(before.packageVersion).toBe("1.0.0");
  await dialog.getByRole("button", { name: "Kapat" }).click();
  await expect(dialog).toHaveCount(0);

  // Kullanıcı eklentiyi kapatır: güncelleme bu durumu korumak zorunda.
  await page.locator('.dock-button[data-app="extensions"]').click();
  const extensions = page.getByRole("dialog", { name: "Eklentiler" });
  await expect(extensions.getByText("Güncellenen Eklenti").first()).toBeVisible();
  await extensions.getByRole("checkbox", { name: "etkin" }).uncheck();
  await expect(extensions.getByText(/0 etkin kural/)).toBeVisible();
  await extensions.getByRole("button", { name: "Kapat" }).click();
  await expect(extensions).toHaveCount(0);

  // Katalog 1.1.0 yayınlar: kayıt yükseltilir, durum korunur.
  manifest = newerManifest;
  dialog = await openStore();
  const updateButton = dialog.getByRole("button", { name: "Güncelle", exact: true });
  await expect(updateButton).toBeVisible();
  await expect(dialog.getByText(/v1\.0\.0 → v1\.1\.0/).first()).toBeVisible();
  await updateButton.click();
  await expect(page.getByText("Güncellenen Eklenti güncellendi").first()).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Kurulu", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Güncelle", exact: true })).toHaveCount(0);

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]")[0]);
  expect(stored.packageVersion).toBe("1.1.0");
  expect(stored.desc).toBe("sürüm 2");
  expect(stored.enabled).toBe(false);
  expect(stored.installedAt).toBe(before.installedAt);
  expect(typeof stored.updatedAt).toBe("number");
  // Dock, açık ve aktif pencereye tekrar tıklanınca onu küçültür (inert);
  // bir sonraki açılış için pencereyi kapat.
  await dialog.getByRole("button", { name: "Kapat" }).click();
  await expect(dialog).toHaveCount(0);

  // Geri düşüş önerilmez: eski sürüm sunan katalog "Güncelle" göstermez.
  manifest = baseManifest;
  dialog = await openStore();
  await expect(dialog.getByRole("button", { name: "Kurulu", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Güncelle", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]")[0].packageVersion)).toBe("1.1.0");
});

test("an installed app exports a shareable .bapp without a publisher identity", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);

  // Kur: aynı dosya seçici akışı (yayıncı kimliği yok).
  const pkg = {
    format: "babelos.app", version: 1, id: "paylasilacak", name: "Paylaşılacak", icon: "📤",
    desc: "E2E paylaşım testi", shortcut: false, provider: "test",
    html: '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Paylaşılacak</title></head><body><h1 id="k">paylaşım çalışıyor</h1></body></html>',
  };
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "paylasilacak.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(page.getByText("Paylaşılacak kuruldu")).toBeVisible();

  // Paylaş: imza kimliği olmadan .bapp indir + sanal diske yaz.
  const wait = page.waitForEvent("download");
  await settings.getByRole("button", { name: /Paylaş/ }).click();
  const download = await wait;
  expect(download.suggestedFilename()).toBe("paylasilacak.bapp");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const json = JSON.parse(Buffer.concat(chunks).toString()) as { format: string; id: string; html: string };
  expect(json.format).toBe("babelos.app");
  expect(json.id).toBe("paylasilacak");
  expect(json.html).toContain("paylaşım çalışıyor");
  await expect(page.getByText("Paket indirildi")).toBeVisible();
});

test("a launched custom app runs under the injected sandbox CSP", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);
  const pkg = {
    format: "babelos.app", version: 1, id: "csp-kilidi", name: "CSP Kilidi", icon: "🔒",
    desc: "E2E CSP testi", shortcut: true, provider: "test",
    html: '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>CSP Kilidi</title></head><body><h1 id="k">csp çalışıyor</h1></body></html>',
  };
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Paket dosyası seç ve kur/ }).click();
  await (await chooser).setFiles({ name: "csp-kilidi.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(page.getByText("CSP Kilidi kuruldu")).toBeVisible();
  await settings.locator(".window-buttons button").nth(2).click();

  const shortcut = page.locator(".desktop-shortcut", { hasText: "CSP Kilidi" });
  await shortcut.click();
  const frame = page.frameLocator('iframe[title="CSP Kilidi"]');
  await expect(frame.locator("#k")).toHaveText("csp çalışıyor");

  // Lansman belgesi CSP meta'sı taşır: ağ kapalı, eval yok.
  const meta = frame.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(meta).toHaveCount(1);
  const content = await meta.getAttribute("content");
  expect(content).toContain("connect-src 'none'");
  expect(content).not.toContain("unsafe-eval");
});

test("voice conversation mode turns heard speech into a command and speaks the reply", async ({ page }) => {
  // Web Speech API'sini sahte tanıma + kayıt yapan TTS ile ikame et (mikrofon yok).
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    class FakeSR {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      lang = "";
      interimResults = false;
      continuous = false;
      start() {
        setTimeout(() => {
          this.onresult?.({ resultIndex: 0, results: [{ 0: { transcript: "3+4*2" }, isFinal: true }] });
          setTimeout(() => this.onend?.(), 20);
        }, 30);
      }
      stop() {}
    }
    // defineProperty: WebKit/Chromium'da bunlar prototype getter'dır — doğrudan atama sessizce düşer.
    const define = (key: string, value: unknown) => {
      try { Object.defineProperty(w, key, { value, configurable: true, writable: true }); }
      catch { w[key] = value; }
    };
    define("SpeechRecognition", FakeSR);
    define("webkitSpeechRecognition", FakeSR);
    w.__spoken = [] as string[];
    if (!("SpeechSynthesisUtterance" in w)) {
      define("SpeechSynthesisUtterance", class {
        text: string;
        lang = "";
        rate = 1;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(t: string) { this.text = t; }
      });
    }
    const record = (u: { text: string; onend?: (() => void) | null; onerror?: (() => void) | null }) => {
      (w.__spoken as string[]).push(u.text);
      setTimeout(() => u.onend?.(), 15);
    };
    // speechSynthesis'i tamamen değiştir: native speak() headless WebKit'te onend vermez.
    define("speechSynthesis", { speak: record, cancel() {}, pause() {}, resume() {}, speaking: false, getVoices: () => [] });
  });

  await page.goto("./");
  await page.locator('.dock-button[data-app="assistant"]').click();
  const win = page.getByRole("dialog", { name: "Babel Zeka" });
  await win.getByRole("button", { name: "🗣 konuşma" }).click();

  // Duyulan söz komut olarak gönderilir (kullanıcı baloncuğu görünür).
  await expect(win.getByText("3+4*2").first()).toBeVisible();

  // Yanıt üretilir ve seslendirilir (TTS kaydı "11" içerir).
  await expect
    .poll(async () => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.some((s) => s.includes("11"))), { timeout: 20000 })
    .toBe(true);

  // Mod kapatılır. (Açıkken düğme etiketi "● konuşma" olur.)
  await win.getByRole("button", { name: "● konuşma" }).click();
});

test("universal runner detects Windows files but blocks execution until sandbox review, and installs .bapp", async ({ page }) => {
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  await expect(dialog.getByText("Evrensel çalıştırıcı")).toBeVisible();

  // Windows PE is identified, but execution stays blocked until sandbox review.
  let chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Yönlendir ve kur", exact: true }).click();
  await (await chooser).setFiles({ name: "oyun.exe", mimeType: "application/octet-stream", buffer: Buffer.concat([Buffer.from("MZ"), Buffer.alloc(128, 0x90)]) });
  await expect(dialog.getByText("Windows uygulaması (PE/EXE)")).toBeVisible();
  await expect(dialog.getByText(/EXE\/MSI çalıştırma.*sandbox güvenlik incelemesi/)).toBeVisible();
  await expect(dialog.getByText(/wine "oyun\.exe"/)).toHaveCount(0);

  // iOS .ipa: yapısal olarak desteklenmez — dürüst ret gerekçesi görünür.
  chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Yönlendir ve kur", exact: true }).click();
  await (await chooser).setFiles({
    name: "uygulama.ipa", mimeType: "application/octet-stream",
    buffer: Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from("Payload/App.app/Info.plist")]),
  });
  await expect(dialog.getByText(/Desteklenmiyor: Apple/)).toBeVisible();

  // .bapp: tek düğme imzalı mağaza zincirine yönlenir ve kurulur.
  const pkg = {
    format: "babelos.app", version: 1, id: "evrensel-arac", name: "Evrensel Araç", icon: "🌍",
    desc: "Evrensel çalıştırıcı e2e", shortcut: false, provider: "test",
    html: '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Evrensel Araç</title></head><body><h1 id="k">evrensel çalışıyor</h1></body></html>',
  };
  chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Yönlendir ve kur", exact: true }).click();
  await (await chooser).setFiles({ name: "evrensel.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(dialog.getByText("BabelOS paketi (.bapp)")).toBeVisible();
  await expect(page.getByText("Evrensel Araç kuruldu")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id))).toContain("evrensel-arac");
});

test("universal .bapp upload blocks installation when the local scanner reports a threat", async ({ page }) => {
  await page.route("**/babelapi/runtime/clamav/scan-upload", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ state: "detected", exitCode: 1, output: "test signature" }),
  }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  const pkg = { format: "babelos.app", version: 1, id: "guard-denied", name: "Guard denied", icon: "🧪", desc: "test", shortcut: false, provider: "test", html: "<h1>should never install</h1>" };
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Yönlendir ve kur", exact: true }).click();
  await (await chooser).setFiles({ name: "blocked.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(dialog.getByText("Zararlı içerik algılandı; imzalı paket kurulumu durduruldu")).toBeVisible();
  await expect(page.getByText("Guard denied kuruldu")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id))).not.toContain("guard-denied");
});

test("universal .bapp upload blocks installation when the local scanner errors", async ({ page }) => {
  await page.route("**/babelapi/runtime/clamav/scan-upload", (route) => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ state: "error", error: "signature database unavailable" }),
  }));
  await page.goto("./");
  await page.locator('.dock-button[data-app="store"]').click();
  const dialog = page.getByRole("dialog", { name: "Mağaza" });
  const pkg = { format: "babelos.app", version: 1, id: "guard-scan-error", name: "Guard scan error", icon: "🧪", desc: "test", shortcut: false, provider: "test", html: "<h1>must not install</h1>" };
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Yönlendir ve kur", exact: true }).click();
  await (await chooser).setFiles({ name: "scan-error.bapp", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pkg)) });
  await expect(page.getByText("ClamAV taraması nedeniyle kurulum engellendi")).toBeVisible();
  await expect(page.getByText("Guard scan error kuruldu")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id))).not.toContain("guard-scan-error");
});

test("ready-made apps and extensions install from the ready panels with one click", async ({ page }) => {
  await page.goto("./");

  // Uygulamalar: Ayarlar → uygulamalar sekmesi → Hazır uygulamalar → Hesap Makinesi kur.
  await page.locator('.dock-button[data-app="settings"]').click();
  const settings = page.getByRole("dialog", { name: "Ayarlar" });
  await openSettingsApps(page);
  await expect(settings.getByText("Hazır uygulamalar")).toBeVisible();
  await settings.locator('[data-ready-app="hesap-makinesi"]').getByRole("button", { name: "Kur", exact: true }).click();
  await expect(page.getByText("Hesap Makinesi · dock'a eklendi")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.customapps.v1") || "[]").map((a: { id: string }) => a.id))).toContain("hesap-makinesi");
  // Kurulumdan sonra kart "Kurulu" durumuna geçer.
  await expect(settings.locator('[data-ready-app="hesap-makinesi"]').getByText("Kurulu")).toBeVisible();
  // Masaüstüne kısayol düşer.
  await settings.getByRole("button", { name: "Kapat" }).click();
  await expect(settings).toHaveCount(0);
  await expect(page.locator(".desktop-shortcut", { hasText: "Hesap Makinesi" })).toBeVisible();

  // Eklentiler: hazır panel → Koyu Mod kur.
  await page.locator('.dock-button[data-app="extensions"]').click();
  const ext = page.getByRole("dialog", { name: "Eklentiler" });
  await expect(ext.getByText("Hazır eklentiler")).toBeVisible();
  await ext.locator('[data-ready-ext="koyu-mod"]').getByRole("button", { name: "Kur", exact: true }).click();
  await expect(page.getByText("Koyu Mod eklentisi kuruldu")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("babelos.extensions.v1") || "[]").map((e: { id: string }) => e.id))).toContain("koyu-mod");
  await expect(ext.locator('[data-ready-ext="koyu-mod"]').getByText("Kurulu")).toBeVisible();
});
