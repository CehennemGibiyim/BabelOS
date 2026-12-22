import { expect, test } from "@playwright/test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import { pathToFileURL } from "node:url";
import { buildKit } from "../src/os/buildkit";

/* ISO zinciri uçtan uca: derlenmiş kabuk (file://) + kitteki gerçek babeld.
   Belirteç başlatıcıdan URL parçasıyla gelir; web sayfaları ve belirteçsiz
   kabuk reddedilir. 127.0.0.1:1777 meşgulse atlanır (mevcut daemon'a dokunma). */

const python = ["python3", "python"].find((c) => spawnSync(c, ["--version"]).status === 0);

function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });
}

test.describe("ISO kabuğu ↔ babeld", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "ISO kabuğu Chromium ile çalışır");
  test.describe.configure({ mode: "serial" });

  const tmp = mkdtempSync(join(tmpdir(), "babeld-e2e-"));
  const tokenFile = join(tmp, "babeld.token");
  const shell = pathToFileURL(join(process.cwd(), "dist", "index.html")).href;
  let daemon: ChildProcess | undefined;

  test.beforeAll(async () => {
    test.skip(!python || process.platform === "win32" || !(await portFree(1777)), "python3 veya boş 1777 portu yok");
    const script = buildKit().find((f) => f.path === "babeld/babeld.py")!.content;
    writeFileSync(join(tmp, "babeld.py"), script);
    daemon = spawn(python!, [join(tmp, "babeld.py"), "--http", "127.0.0.1:1777", "--root", tmp, "--token-file", tokenFile], {
      stdio: ["ignore", "pipe", "inherit"],
    });
    await new Promise<void>((resolve, reject) => {
      daemon!.stdout!.on("data", (d) => String(d).includes("oturum belirteci") && resolve());
      daemon!.once("exit", (code) => reject(new Error(`babeld çıktı: ${code}`)));
    });
  });

  test.afterAll(() => {
    daemon?.kill();
    rmSync(tmp, { recursive: true, force: true });
  });

  // Taze file:// profili artık açılış akışından (OOBE dahil) başlıyor; bu testler
  // kurulmuş masaüstü kabuğunu sınar, o yüzden tamamlanmış kurulum tohumu bırakılır.
  test.beforeEach(async ({ page }) => {
    await page.goto(shell);
    await page.evaluate(() => localStorage.setItem("babelos.settings.v1", JSON.stringify({ onboardingCompleted: true })));
    await page.goto("about:blank");
  });

  test("başlatıcı belirteciyle kabuk babeld'den gerçek veri alır ve belirteç adresten silinir", async ({ page }) => {
    const token = readFileSync(tokenFile, "utf8");
    await page.goto(`${shell}#babeld-token=${token}`);
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    const wine = page.waitForResponse((r) => r.url() === "http://127.0.0.1:1777/api/runtime/wine");
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav .cp-nav-item", { hasText: "Uyumluluk" }).click();
    expect((await wine).status()).toBe(200);
    await expect(page.locator("[data-wine-runtime-status]")).not.toContainText("yalnız BabelOS", { timeout: 10_000 });
  });

  test("belirteçsiz kabuk ve web sayfası babeld'e erişemez", async ({ page, request }) => {
    await page.goto(shell);
    const wine = page.waitForResponse((r) => r.url() === "http://127.0.0.1:1777/api/runtime/wine");
    await page.getByTitle("Denetim Masası").click();
    await page.locator(".cp-nav .cp-nav-item", { hasText: "Uyumluluk" }).click();
    expect((await wine).status()).toBe(401);

    const fromWeb = await request.post("http://127.0.0.1:1777/v1/chat", {
      headers: { origin: "https://evil.example", "x-babel-token": readFileSync(tokenFile, "utf8") },
      data: { messages: [{ role: "user", content: "listele" }] },
    });
    expect(fromWeb.status()).toBe(403);
    expect(fromWeb.headers()["access-control-allow-origin"]).toBeUndefined();
  });
});
