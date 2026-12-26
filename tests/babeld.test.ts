import test, { after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import http from "node:http";
import { createHash } from "node:crypto";
import { buildKit } from "../src/os/buildkit";

/* babeld v1 testleri — şablonu çıkarır, Python 3 ile derler ve
   HTTP + WebSocket canlı uçlarını doğrular. Python yoksa atlanır. */

const py = process.platform === "win32" ? "python" : "python3";
const hasPy = spawnSync(py, ["--version"], { stdio: "ignore" }).status === 0;
const skip = !hasPy;

const tmp = mkdtempSync(join(tmpdir(), "babeld-test-"));
const scriptPath = join(tmp, "babeld.py");
const rootDir = join(tmp, "root");
const fakeBin = join(tmp, "bin");
const fakeDb = join(tmp, "clamav-db");
mkdirSync(rootDir);
mkdirSync(fakeBin);
mkdirSync(fakeDb);
writeFileSync(join(fakeDb, "main.cvd"), "test signature database");
writeFileSync(join(rootDir, "ad.txt"), "ada lokantası");
writeFileSync(join(rootDir, "infected.txt"), "harmless test fixture");
const fakeClam = join(fakeBin, "clamscan");
writeFileSync(fakeClam, "#!/bin/sh\n[ \"$1\" = --version ] && { echo 'ClamAV test stub'; exit 0; }\ncase \"$*\" in *infected.txt*) echo 'Eicar-Test-Signature FOUND'; exit 1;; esac\necho 'fake clean scan'\nexit 0\n");
chmodSync(fakeClam, 0o755);
const fakeLsblk = join(fakeBin, "lsblk");
writeFileSync(fakeLsblk, "#!/bin/sh\nprintf '%s' '{\"blockdevices\":[{\"name\":\"sda\",\"path\":\"/dev/sda\",\"type\":\"disk\",\"size\":1000000,\"model\":\"Test disk\",\"rm\":false,\"ro\":false,\"children\":[{\"name\":\"sda1\",\"path\":\"/dev/sda1\",\"type\":\"part\",\"size\":900000,\"fstype\":\"ext4\",\"label\":\"Root\",\"mountpoints\":[\"/\"],\"rm\":false,\"ro\":false}]}]}';\n");
chmodSync(fakeLsblk, 0o755);
const fakeUdisksctl = join(fakeBin, "udisksctl");
writeFileSync(fakeUdisksctl, "#!/bin/sh\ncase \"$1\" in mount) echo 'Mounted /dev/sdb1 at /run/media/test/USB.';; unmount) echo 'Unmounted /dev/sdb1.';; *) exit 2;; esac\n");
chmodSync(fakeUdisksctl, 0o755);
const fakeJournalctl = join(fakeBin, "journalctl");
const journalFixtureLines = [
  { __REALTIME_TIMESTAMP: "1700000000000000", PRIORITY: "3", _SYSTEMD_UNIT: "babeld.service", MESSAGE: "hata oluştu" },
  { __REALTIME_TIMESTAMP: "1700000100000000", PRIORITY: "4", SYSLOG_IDENTIFIER: "sshd", MESSAGE: "uyarı mesajı" },
];
writeFileSync(fakeJournalctl, "#!/bin/sh\n" + journalFixtureLines.map((row) => `printf '%s\\n' '${JSON.stringify(row)}'`).join("\n") + "\nprintf '%s\\n' 'bozuk satır'\n");
chmodSync(fakeJournalctl, 0o755);
const fakeBluetoothctl = join(fakeBin, "bluetoothctl");
writeFileSync(fakeBluetoothctl, [
  "#!/bin/sh",
  "case \"$1\" in",
  "show) echo 'Controller AA:BB:CC:DD:EE:FF (public)'; echo 'Name: test-host'; echo 'Powered: yes'; echo 'Discoverable: no'; echo 'Pairable: yes';;",
  "devices) echo 'Device 11:22:33:44:55:66 Kulaklık'; echo 'Device 77:88:99:AA:BB:CC Fare';;",
  "info) case \"$2\" in 11:22:33:44:55:66) echo 'Name: Kulaklık'; echo 'Paired: yes'; echo 'Connected: yes'; echo 'Icon: audio-headset';; *) echo 'Name: Fare'; echo 'Paired: yes'; echo 'Connected: no'; echo 'Icon: input-mouse';; esac;;",
  "power) echo \"power $2\";;",
  "connect) echo \"connected $2\";;",
  "disconnect) echo \"disconnected $2\";;",
  "*) echo unknown >&2; exit 1;;",
  "esac",
].join("\n") + "\n");
chmodSync(fakeBluetoothctl, 0o755);
const fakePactl = join(fakeBin, "pactl");
writeFileSync(fakePactl, [
  "#!/bin/sh",
  "case \"$*\" in",
  "\"info\") echo 'Server String: test'; echo 'Default Sink: alsa_output.test'; echo 'Default Source: alsa_input.test';;",
  "\"list short sinks\") echo '42 alsa_output.test module-alsa RUNNING'; echo '43 alsa_output.usb module-usb IDLE';;",
  "\"list short sources\") echo '7 alsa_input.test module-alsa RUNNING';;",
  "\"get-sink-volume \"*) echo 'Volume: front-left: 42598 / 65% / -11.32 dB';;",
  "\"get-source-volume \"*) echo 'Volume: front-left: 32768 / 50% / -18.06 dB';;",
  "\"get-sink-mute \"*) echo 'Mute: no';;",
  "\"get-source-mute \"*) echo 'Mute: yes';;",
  "\"set-sink-volume \"*) echo \"vol $*\";;",
  "\"set-source-volume \"*) echo \"vol $*\";;",
  "\"set-sink-mute \"*) echo \"mute $*\";;",
  "\"set-source-mute \"*) echo \"mute $*\";;",
  "\"set-default-sink \"*) echo \"def $*\";;",
  "\"set-default-source \"*) echo \"def $*\";;",
  "*) echo \"unknown pactl $*\" >&2; exit 1;;",
  "esac",
].join("\n") + "\n");
chmodSync(fakePactl, 0o755);
const fakeBabelosUpdate = join(fakeBin, "babelos-update");
writeFileSync(fakeBabelosUpdate, [
  "#!/bin/sh",
  "case \"$1\" in",
  "check) ts=$(date +%s); mkdir -p \"$HOME/.local/state/babelos\"; printf '{\"checkedAt\":%s,\"upgradable\":3,\"ok\":true}\\n' \"$ts\" > \"$HOME/.local/state/babelos/update-check.json\"; echo 'Upgradable packages: 3';;",
  "*) echo unknown >&2; exit 1;;",
  "esac",
].join("\n") + "\n");
chmodSync(fakeBabelosUpdate, 0o755);
const fakeSystemctl = join(fakeBin, "systemctl");
writeFileSync(fakeSystemctl, [
  "#!/bin/sh",
  "mark=\"$(dirname \"$0\")/timer-enabled\"",
  "case \"$*\" in",
  "\"is-enabled --quiet babelos-update.timer\") [ -f \"$mark\" ];;",
  "\"enable --now babelos-update.timer\") : > \"$mark\";;",
  "\"disable --now babelos-update.timer\") rm -f \"$mark\";;",
  "\"daemon-reload\") exit 0;;",
  "*) exit 1;;",
  "esac",
].join("\n") + "\n");
chmodSync(fakeSystemctl, 0o755);
writeFileSync(join(fakeBin, "timer-enabled"), "");
const fakeLspci = join(fakeBin, "lspci");
writeFileSync(fakeLspci, "#!/bin/sh\necho '00:02.0 VGA compatible controller [0300]: Intel Corporation UHD Graphics [8086:9a49]'\necho '05:00.0 Network controller [0280]: Intel Corporation Wi-Fi 6 AX201 [8086:06f0]'\n");
chmodSync(fakeLspci, 0o755);
const fakeLsusb = join(fakeBin, "lsusb");
writeFileSync(fakeLsusb, "#!/bin/sh\necho 'Bus 001 Device 002: ID 046d:c52b Logitech, Inc. USB Receiver'\n");
chmodSync(fakeLsusb, 0o755);
const kit = buildKit();
const script = kit.find((f) => f.path === "babeld/babeld.py")?.content ?? "";
writeFileSync(scriptPath, script);

after(() => rmSync(tmp, { recursive: true, force: true }));

test("babeld v1: şablon Python olarak derlenir", { skip }, () => {
  const r = spawnSync(py, ["-m", "py_compile", scriptPath], { stdio: "ignore" });
  assert.equal(r.status, 0, "py_compile başarısız");
});

test("babeld v1: birim — yol hapsi, bağlam, araçlar, döngü, ayrıştırıcı", { skip }, () => {
  const unit = String.raw`
import importlib.util, json, os, sys
spec = importlib.util.spec_from_file_location("babeld", sys.argv[1])
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)
root = sys.argv[2]
b.ROOT = os.path.realpath(root)

# UDisks işlemleri: yalnız envanterdeki partition, kullanıcı medyasını ayırma ve kök mount koruması.
b.list_block_devices = lambda: ({"source": "host", "devices": [{"path": "/dev/sdb1", "type": "part", "mountpoints": []}]}, None)
result, error = b.operate_block_device("/dev/sdb1", "mount")
assert error is None and result == {"state": "mounted", "device": "/dev/sdb1", "mountpoint": "/run/media/test/USB"}, (result, error)
b.list_block_devices = lambda: ({"source": "host", "devices": [{"path": "/dev/sdb1", "type": "part", "mountpoints": ["/run/media/test/USB"]}]}, None)
result, error = b.operate_block_device("/dev/sdb1", "unmount")
assert error is None and result["state"] == "unmounted", (result, error)
b.list_block_devices = lambda: ({"source": "host", "devices": [{"path": "/dev/sda1", "type": "part", "mountpoints": ["/"]}]}, None)
result, error = b.operate_block_device("/dev/sda1", "unmount")
assert result is None and "çıkarılabilir medya" in error, (result, error)
result, error = b.operate_block_device("/dev/sda", "mount")
assert result is None and "bölüm aygıtı" in error, (result, error)

# yol hapsi: kök dışı erişim reddedilir
try:
    b.resolve_path("../escape")
    raise SystemExit("JAIL FAIL")
except PermissionError:
    pass

# dosya bağlamı: dosya girer, eksik dosya dürüstçe raporlanır
msgs = b.prep([{"role": "user", "content": "x"}], ["ad.txt"])
assert msgs[0]["role"] == "system" and "ada lokantası" in msgs[0]["content"], msgs
ctx = b.build_file_context(["ad.txt", "yok.txt"])
assert "ada lokantası" in ctx and "yok" in ctx

# araç şemaları ve yürütme
assert [t["function"]["name"] for t in b.TOOLS] == ["list_dir", "read_file"]
assert "ad.txt" in b.execute_tool("list_dir", {"path": "."})
assert "ada" in b.execute_tool("read_file", {"path": "ad.txt"})
try:
    b.execute_tool("read_file", {"path": "/etc/passwd"})
    raise SystemExit("TOOL JAIL FAIL")
except PermissionError:
    pass

# araç döngüsü: sahte ollama tool_calls döner, araç sonucu geçmişe eklenir
state = {"n": 0}
def fake(name, messages, tools):
    state["n"] += 1
    if state["n"] == 1:
        return "", [{"id": "c1", "type": "function", "function": {"name": "list_dir", "arguments": {"path": "."}}}]
    assert any(m.get("role") == "tool" and "ad.txt" in m.get("content", "") for m in messages), messages
    return "kökte ad.txt var", []
b.run_round = fake
res = b.answer([{"role": "user", "content": "listele"}], tools=True)
assert res["provider"] == "ollama" and res["text"] == "kökte ad.txt var", res
assert state["n"] == 2

# NDJSON ayrıştırıcı
d = []
lines = [json.dumps({"message": {"content": "selam "}}).encode(),
         json.dumps({"message": {"content": "dunya"}}).encode()]
content, tcs = b.parse_ollama_stream(lines, d.append)
assert content == "selam dunya" and d == ["selam ", "dunya"] and tcs == []

# SSE ayrıştırıcı: tool_calls argümanları birleştirilir
d = []
sse = ["data: " + json.dumps({"choices": [{"delta": {"content": "a"}}]}),
       "data: " + json.dumps({"choices": [{"delta": {"tool_calls": [{"index": 0, "id": "x", "function": {"name": "read_file", "arguments": '{"pa'}}]}}]}),
       "data: " + json.dumps({"choices": [{"delta": {"tool_calls": [{"index": 0, "function": {"arguments": 'th":"ad.txt"}'}}]}}]}),
       "data: [DONE]"]
content, tcs = b.parse_openai_sse(sse, d.append)
assert content == "a" and len(tcs) == 1
assert tcs[0]["function"]["name"] == "read_file"
assert json.loads(tcs[0]["function"]["arguments"]) == {"path": "ad.txt"}

# nucleus çevrimdışı dosya niyetleri
out = b.nucleus([{"role": "user", "content": "dosyaları listele"}])
assert "ad.txt" in out, out
out = b.nucleus([{"role": "user", "content": "oku ad.txt"}])
assert "ada lokantası" in out, out

# güvenli aritmetik: yalnız tamamı ifade olan mesaj; dosya adları/metinler değil
assert b.nucleus([{"role": "user", "content": "3+4*2 kaç eder?"}]) == "11"
assert b.nucleus([{"role": "user", "content": "hesapla (2+3)**2"}]) == "25"
assert b.math_expression("oku notlar-2026.md") is None
assert b.math_expression("2026 yılında v2 sürümü") is None
assert b.math_expression("__import__('os').system('id')") is None
for bomb in ("9**9**9", "10**100000", "1/0", "2.0**99999"):
    out = b.nucleus([{"role": "user", "content": bomb}])
    assert out.startswith("Hesaplanamadı"), (bomb, out)

# mağaza proxy'si: whitelist + https; yönlendirme hedefi de aynı kurala tabi
assert b.store_proxy_error("https://github.com/x") is None
assert b.store_proxy_error("https://github.com@evil.example/x") is not None
assert b.store_proxy_error("http://github.com/") is not None
assert b.store_proxy_error("https://127.0.0.1:1777/log") is not None
import urllib.request
try:
    b.AllowlistRedirect().redirect_request(urllib.request.Request("https://github.com/"), None, 302, "", {}, "http://127.0.0.1:1777/log")
    raise SystemExit("REDIRECT NOT BLOCKED")
except ValueError:
    pass

# belirteç dosyası: 0600, yeniden kullanılır, izinleri gevşetilmişse yenilenir
tf = os.path.join(os.path.dirname(root), "unit-token", "babeld.token")
first = b.load_or_create_token(tf)
assert len(first) == 64 and b.load_or_create_token(tf) == first
if os.name == "posix":
    assert os.stat(tf).st_mode & 0o777 == 0o600
    os.chmod(tf, 0o644)
    assert b.load_or_create_token(tf) != first
    assert os.stat(tf).st_mode & 0o777 == 0o600

assert b.allowed_host_headers("127.0.0.1", 1777) == {"127.0.0.1:1777", "localhost:1777", "[::1]:1777"}
assert "evil.example:1777" not in b.allowed_host_headers("0.0.0.0", 1777)

# Tanılama: salt-okunur özet üretilir, sır içermez, yapı sabittir
b.OPENAI_KEY = "gizli-tanilama-anahtari-123"
d = b.collect_diagnostics()
assert d["runtime"] == "babeld" and d["version"]
assert "gizli-tanilama-anahtari-123" not in json.dumps(d, ensure_ascii=False)
assert d["providers"]["openaiConfigured"] is False  # taban adres yokken anahtar tek başına yeterli değil
assert isinstance(d["summary"], list) and len(d["summary"]) >= 2
assert all(isinstance(x, str) and x for x in d["summary"])
for key in ("services", "failedUnits", "journalErrors", "network", "ollama", "disk", "system"):
    assert key in d, key
assert "NetworkManager" in d["services"] and "ollama" in d["services"]
assert isinstance(d["ollama"]["alive"], bool)

# Donanım envanteri: sahte lspci/lsusb çıktısı ayrıştırılır, bölümler sabit yapıda
h = b.collect_hardware()
assert h["runtime"] == "babeld-hardware"
assert h["sections"]["pci"]["available"] is True
assert h["sections"]["pci"]["items"][0]["class"] == "VGA compatible controller [0300]"
assert "UHD Graphics" in h["sections"]["pci"]["items"][0]["name"]
assert h["sections"]["usb"]["items"][0]["id"] == "046d:c52b"
assert "block" in h["sections"] and "network" in h["sections"]
assert all(isinstance(v["items"], list) for v in h["sections"].values())

# Süreç envanteri: gerçek /proc okunur, kendi süreci listede ve korumalar çalışır
report, error = b.collect_processes(0.05)
assert error is None and report["source"] == "host", error
assert any(p["pid"] == os.getpid() for p in report["processes"]), "kendi süreci listede olmalı"
mine = next(p for p in report["processes"] if p["pid"] == os.getpid())
assert mine["name"] and mine["rssKb"] > 0 and mine["cpuPercent"] >= 0 and mine["state"], mine
assert all(p["pid"] > 0 and p["cpuPercent"] >= 0 and p["rssKb"] >= 0 for p in report["processes"])
# Sistem toplamları (performans grafiği): /proc/stat + /proc/meminfo'dan; yüzde aralıkta olmalı
system = report.get("system") or {}
assert system.get("memTotalKb", 0) > 0, system
assert system.get("cpuPercent") is None or 0 <= system["cpuPercent"] <= 100, system
assert system.get("memPercent") is None or 0 <= system["memPercent"] <= 100, system
assert 0 <= system.get("memUsedKb", 0) <= system["memTotalKb"], system
assert b._proc_cpu_times() is None or len(b._proc_cpu_times()) == 2
result, error = b.kill_process(1)
assert error, "pid 1 asla hedef alınamaz"
result, error = b.kill_process(os.getpid())
assert error, "babeld kendini sonlandıramaz"
result, error = b.kill_process(999999999)
assert error, "olmayan süreç hata vermeli"
result, error = b.kill_process(True)
assert error, "bool pid reddedilmeli"

# Journal olayları: sahte journalctl JSON satırları ayrıştırılır, en yeni üstte
ev = b.collect_events()
assert ev["available"] is True and ev["error"] is None, ev
assert ev["total"] == 2 and len(ev["events"]) == 2, ev
assert ev["events"][0]["level"] == "warn" and ev["events"][0]["unit"] == "sshd", ev["events"][0]
assert ev["events"][1]["level"] == "err" and ev["events"][1]["unit"] == "babeld.service", ev["events"][1]
assert ev["events"][1]["ts"] == 1700000000000, ev["events"][1]
assert all(e["message"] for e in ev["events"])

# Bluetooth envanteri: sahte bluetoothctl çıktısı ayrıştırılır; eylemler üyelik denetimli
bt = b.collect_bluetooth()
assert bt["available"] is True and bt["error"] is None, bt
assert bt["controller"]["powered"] is True and bt["controller"]["name"] == "test-host", bt["controller"]
assert bt["controller"]["address"] == "AA:BB:CC:DD:EE:FF"
addrs = {d["address"]: d for d in bt["devices"]}
assert addrs["11:22:33:44:55:66"]["connected"] is True and addrs["11:22:33:44:55:66"]["paired"] is True, addrs
assert addrs["77:88:99:AA:BB:CC"]["connected"] is False
result, error = b.bluetooth_power(True)
assert error is None and result["power"] is True, (result, error)
result, error = b.bluetooth_connect("11:22:33:44:55:66", False)
assert error is None and result["connected"] is False, (result, error)
result, error = b.bluetooth_connect("geçersiz", True)
assert error and "geçersiz" in error, (result, error)
result, error = b.bluetooth_connect("00:11:22:33:44:55", True)
assert error and "bilinmeyen" in error, (result, error)

# Ses envanteri: sahte pactl çıktısı ayrıştırılır; eylemler üyelik denetimli
au = b.collect_audio()
assert au["available"] is True and au["error"] is None, au
assert au["defaultSink"] == "alsa_output.test" and au["defaultSource"] == "alsa_input.test", au
assert au["sinks"][0]["volume"] == 65 and au["sinks"][0]["muted"] is False, au["sinks"]
assert au["sources"][0]["muted"] is True
result, error = b.audio_volume("sink", "alsa_output.test", 80)
assert error is None and result["volume"] == 80, (result, error)
result, error = b.audio_volume("sink", "yok-boyle-aygit", 10)
assert error and "bilinmeyen" in error, (result, error)
result, error = b.audio_mute("source", "alsa_input.test", False)
assert error is None and result["muted"] is False, (result, error)
result, error = b.audio_default("sink", "alsa_output.usb")
assert error is None, (result, error)

# Güncelleme denetimi: sahte babelos-update durum dosyası yazmalı, collect_update özetlemeli.
upd_home = os.path.join(os.path.dirname(root), "upd-home")
os.makedirs(os.path.join(upd_home, ".local", "state", "babelos"), exist_ok=True)
os.environ["HOME"] = upd_home
upd = b.collect_update()
assert upd["available"] is True and upd["checkedAt"] is None and upd["upgradable"] is None, upd
assert upd["timerEnabled"] is True, upd
result, error = b.run_update_check()
assert error is None and result["ok"] is True and result["checkedAt"] and result["upgradable"] == 3, (result, error)
upd2 = b.collect_update()
assert upd2["checkedAt"] == result["checkedAt"] and upd2["upgradable"] == 3, upd2
timer_path = os.path.join(os.path.dirname(root), "babelos-update.timer")
b.UPDATE_TIMER_PATH = timer_path
result, error = b.set_update_frequency("weekly")
assert error is None and result["frequency"] == "weekly", (result, error)
assert "OnUnitActiveSec=7d" in open(timer_path).read()
result, error = b.set_update_frequency("daily")
assert error is None and result["frequency"] == "daily", (result, error)
assert "OnUnitActiveSec=24h" in open(timer_path).read()
result, error = b.set_update_frequency("6h")
assert error is None and result["frequency"] == "6h", (result, error)
assert "OnUnitActiveSec=6h" in open(timer_path).read()
result, error = b.set_update_frequency("off")
assert error is None and result["frequency"] == "off", (result, error)
result, error = b.set_update_frequency("monthly")
assert result is None and error, (result, error)
result, error = b.set_update_frequency("daily")
assert error is None and result["frequency"] == "daily", (result, error)

# --- host dosya araması (Başlat): ev kökü, gizli/ağır dizin atlama, kök kaçağı ---
import tempfile
search_home = tempfile.mkdtemp(prefix="babel-search-home-")
for d in ("Belgeler", "Projeler/derin", ".gizli", "node_modules/paket",
          "l1/l2/l3/l4/l5/l6", "l1/l2/l3/l4/l5/l6/l7"):
    os.makedirs(os.path.join(search_home, d), exist_ok=True)
for rel in ("Belgeler/proje-raporu.pdf", "Projeler/derin/not.txt", ".gizli/not.txt",
            "node_modules/not.txt", "kökdosya.txt", "l1/l2/l3/l4/l5/l6/sinirda.txt",
            "l1/l2/l3/l4/l5/l6/l7/dipte.txt"):
    with open(os.path.join(search_home, rel), "w") as fh:
        fh.write("x")
try:
    os.symlink(os.path.join(search_home, "Belgeler"), os.path.join(search_home, "baglanti"))
    link_ok = True
except OSError:
    link_ok = False
os.environ["HOME"] = search_home
result, error = b.search_host_files("proje")  # "Projeler" dizini de eşleşir
assert error is None and sorted(i["relative"] for i in result["items"]) == ["Belgeler/proje-raporu.pdf", "Projeler"], (result, error)
assert result["root"] == os.path.realpath(search_home), result
result, error = b.search_host_files("NOT")  # büyük/küçük duyarsız; gizli + node_modules atlanır
assert sorted(i["relative"] for i in result["items"]) == ["Projeler/derin/not.txt"], result
result, error = b.search_host_files("kök")
assert [i["relative"] for i in result["items"]] == ["kökdosya.txt"], result
result, error = b.search_host_files("sinirda")  # 6. katman dirpath'inde listelenir
assert [i["relative"] for i in result["items"]] == ["l1/l2/l3/l4/l5/l6/sinirda.txt"], result
result, error = b.search_host_files("dipte")  # 7. katmana inilmez
assert result["items"] == [], result
if link_ok:
    result, error = b.search_host_files("baglanti")  # sembolik bağ sonuca girmez
    assert result["items"] == [], result
result, error = b.search_host_files("not", "/etc")  # ev dışı kök reddedilir
assert result is None and error, (result, error)
result, error = b.search_host_files("derin", "~/Projeler")  # ev altı kök kabul
assert error is None and [i["relative"] for i in result["items"]] == ["Projeler/derin"], (result, error)
assert result["items"][0]["isDir"] is True, result
result, error = b.search_host_files("   ")
assert error is None and result["items"] == [], result

# --- başlangıç uygulamaları: autostart listeleme + etkinleştir/devre dışı ---
startup_home = tempfile.mkdtemp(prefix="babel-startup-home-")
auto_dir = os.path.join(startup_home, ".config", "autostart")
os.makedirs(auto_dir)
with open(os.path.join(auto_dir, "ornek.desktop"), "w", encoding="utf-8") as fh:
    fh.write("[Desktop Entry]\nType=Application\nName=Örnek Uygulama\nExec=ornek --flag\nIcon=ornek-simge\n")
with open(os.path.join(auto_dir, "eski.desktop.disabled"), "w", encoding="utf-8") as fh:
    fh.write("[Desktop Entry]\nName=Eski Uygulama\nExec=eski\n")
with open(os.path.join(auto_dir, "adsiz.desktop"), "w", encoding="utf-8") as fh:
    fh.write("[Desktop Entry]\nExec=adsiz-cmd\n")
with open(os.path.join(auto_dir, "yok-say.txt"), "w", encoding="utf-8") as fh:
    fh.write("x")
os.environ["HOME"] = startup_home
os.environ.pop("XDG_CONFIG_HOME", None)
result, error = b.collect_startup()
assert error is None and result["source"] == "host", (result, error)
by_id = {e["id"]: e for e in result["entries"]}
assert sorted(by_id) == ["adsiz.desktop", "eski.desktop.disabled", "ornek.desktop"], by_id
assert by_id["ornek.desktop"]["name"] == "Örnek Uygulama" and by_id["ornek.desktop"]["enabled"] is True, by_id
assert by_id["ornek.desktop"]["exec"] == "ornek --flag" and by_id["ornek.desktop"]["icon"] == "ornek-simge", by_id
assert by_id["eski.desktop.disabled"]["enabled"] is False, by_id
assert by_id["adsiz.desktop"]["name"] == "adsiz", by_id  # Name yoksa dosya kökü kullanılır
result, error = b.set_startup_enabled("ornek.desktop", False)
assert error is None and result == {"id": "ornek.desktop.disabled", "enabled": False}, (result, error)
assert os.path.isfile(os.path.join(auto_dir, "ornek.desktop.disabled"))
result, error = b.set_startup_enabled("ornek.desktop.disabled", True)
assert error is None and result["id"] == "ornek.desktop", (result, error)
result, error = b.set_startup_enabled("ornek.desktop", True)  # zaten etkin: sorunsuz yinelenebilir
assert error is None and result["id"] == "ornek.desktop", (result, error)
for bad in ("../gizli.desktop", "alt/klasor.desktop", "yok.txt", "bos", "", 42):
    result, error = b.set_startup_enabled(bad, True)
    assert result is None and error, (bad, result, error)
result, error = b.set_startup_enabled("hic-yok.desktop", False)
assert result is None and error, (result, error)

print("ALL UNIT OK")
`;
  const r = spawnSync(py, ["-", scriptPath, rootDir], { input: unit, encoding: "utf8", env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH ?? ""}` } });
  assert.equal(r.status, 0, `birim testi başarısız:\n${r.stderr}\n${r.stdout}`);
  assert.match(r.stdout, /ALL UNIT OK/);
});

/* ---------------- canlı HTTP + WebSocket ---------------- */

function waitForPort(child: ChildProcess): Promise<number> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("port beklenemedi: " + buf)), 15000);
    child.stdout!.on("data", (d: Buffer) => {
      buf += String(d);
      const m = buf.match(/dinliyor: http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`daemon erken çıktı (${code}): ${buf}`));
    });
  });
}

const tokenFile = join(tmp, "babeld.token");
let token = "";

/** Oturum belirteçli istek (yerel kabuk / babel CLI gibi). */
function api(url: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  return fetch(url, { ...init, headers: { "x-babel-token": token, ...init.headers } });
}

async function post(port: number, body: unknown): Promise<Record<string, unknown>> {
  const res = await api(`http://127.0.0.1:${port}/v1/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 200);
  return (await res.json()) as Record<string, unknown>;
}

/** Host başlığını serbestçe ayarlayan ham istek (DNS rebinding senaryosu). */
function raw(port: number, path: string, headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path, headers }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

/** İstemci kareleri: maskeli, tek parça. */
function wsFrame(payload: Buffer, op = 1): Buffer {
  const mask = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);
  const header: number[] = [0x80 | op];
  const n = payload.length;
  if (n < 126) header.push(0x80 | n);
  else if (n < 65536) header.push(0x80 | 126, (n >> 8) & 0xff, n & 0xff);
  else {
    header.push(0x80 | 127);
    for (let i = 7; i >= 0; i--) header.push(Math.floor(n / 2 ** (8 * i)) & 0xff);
  }
  const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  return Buffer.concat([Buffer.from(header), mask, masked]);
}

class WSConn {
  private buf = Buffer.alloc(0);
  private queue: { op: number; payload: Buffer }[] = [];
  private waiters: ((f: { op: number; payload: Buffer }) => void)[] = [];

  constructor(private sock: net.Socket) {
    sock.on("data", (d) => this.feed(d));
    sock.on("error", () => {});
  }

  feed(d: Buffer): void {
    this.buf = Buffer.concat([this.buf, d]);
    for (;;) {
      if (this.buf.length < 2) return;
      const op = this.buf[0] & 0x0f;
      let len = this.buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      if (this.buf.length < off + len) return;
      const frame = { op, payload: this.buf.subarray(off, off + len) };
      this.buf = this.buf.subarray(off + len);
      const w = this.waiters.shift();
      if (w) w(frame);
      else this.queue.push(frame);
    }
  }

  async next(timeoutMs = 15000): Promise<{ op: number; payload: Buffer }> {
    if (this.queue.length) return this.queue.shift()!;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("ws kare zaman aşımı")), timeoutMs);
      this.waiters.push((f) => {
        clearTimeout(timer);
        resolve(f);
      });
    });
  }

  /** text karelerini JSON olarak oku; type'e ulaşana kadar topla. */
  async jsonUntil(type: string): Promise<Record<string, unknown>[]> {
    const seen: Record<string, unknown>[] = [];
    for (;;) {
      const f = await this.next();
      if (f.op !== 1) continue;
      const obj = JSON.parse(f.payload.toString()) as Record<string, unknown>;
      seen.push(obj);
      if (obj.type === type) return seen;
      if (obj.type === "error") throw new Error("ws hata: " + String(obj.message));
    }
  }
}

/** HTTP upgrade yapar, başlığı doğrular ve kalan veriyi WSConn'e devreder. */
function wsConnect(port: number, extra = `X-Babel-Token: ${token}\r\n`): Promise<{ head: string; conn: WSConn; sock: net.Socket }> {
  return new Promise((resolve, reject) => {
    const key = Buffer.from("babelos-ws-test-key!").toString("base64");
    const sock = net.connect(port, "127.0.0.1");
    const timer = setTimeout(() => reject(new Error("101 bekleniyordu")), 15000);
    let buf = Buffer.alloc(0);
    const stage = (d: Buffer) => {
      buf = Buffer.concat([buf, d]);
      const idx = buf.indexOf("\r\n\r\n");
      if (idx < 0) return;
      clearTimeout(timer);
      sock.off("data", stage);
      const head = buf.subarray(0, idx + 4).toString();
      const rest = buf.subarray(idx + 4);
      const accept = createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
      if (!head.startsWith("HTTP/1.1 101") || !head.includes("Sec-WebSocket-Accept: " + accept)) {
        reject(new Error("geçersiz el sıkışma: " + head));
        return;
      }
      const conn = new WSConn(sock);
      if (rest.length) conn.feed(rest);
      resolve({ head, conn, sock });
    };
    sock.on("connect", () => {
      sock.write(
        `GET /v1/stream HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\n` +
          `Connection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n${extra}\r\n`,
      );
      sock.on("data", stage);
    });
    sock.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

test("babeld v1: canlı — HTTP sağlığı, chat + araç niyeti, WebSocket akışı", { skip, timeout: 60000 }, async () => {
  const child = spawn(py, [scriptPath, "--http", "127.0.0.1:0", "--root", rootDir, "--token-file", tokenFile], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CLAMAV_DB_DIR: fakeDb, PATH: `${fakeBin}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}` },
  });
  try {
    const port = await waitForPort(child);
    token = readFileSync(tokenFile, "utf8");
    assert.match(token, /^[0-9a-f]{64}$/);
    if (process.platform !== "win32") assert.equal(statSync(tokenFile).mode & 0o777, 0o600);

    // ---- erişim kapısı: hiçbir web sayfası, yabancı Host ya da belirteçsiz istemci ----
    const base = `http://127.0.0.1:${port}`;
    writeFileSync(join(rootDir, "secret.txt"), "TOP-SECRET-KEY");
    const stealBody = JSON.stringify({ messages: [{ role: "user", content: "oku secret.txt" }] });
    // Eski açık: herhangi bir site text/plain "basit" POST ile kullanıcı dosyasını okuyabiliyordu.
    const evil = await fetch(`${base}/v1/chat`, { method: "POST", headers: { origin: "https://evil.example", "content-type": "text/plain" }, body: stealBody });
    assert.equal(evil.status, 403);
    assert.equal(evil.headers.get("access-control-allow-origin"), null);
    assert.doesNotMatch(await evil.text(), /TOP-SECRET/);
    const evilWithToken = await api(`${base}/v1/chat`, { method: "POST", headers: { origin: "https://evil.example" }, body: stealBody });
    assert.equal(evilWithToken.status, 403);
    // sandbox'lı iframe de Origin "null" gönderir: belirteç olmadan yetmez.
    const sandboxed = await fetch(`${base}/v1/chat`, { method: "POST", headers: { origin: "null" }, body: stealBody });
    assert.equal(sandboxed.status, 401);
    assert.doesNotMatch(await sandboxed.text(), /TOP-SECRET/);
    const wrongToken = await fetch(`${base}/v1/chat`, { method: "POST", headers: { "x-babel-token": "0".repeat(64) }, body: stealBody });
    assert.equal(wrongToken.status, 401);
    const evilConfig = await fetch(`${base}/v1/config`, { method: "POST", headers: { origin: "null" }, body: JSON.stringify({ openaiBase: "https://evil.example" }) });
    assert.equal(evilConfig.status, 401);
    const bearer = await fetch(`${base}/v1/models`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(bearer.status, 200);
    assert.equal((await fetch(`${base}/log`)).status, 401);
    // Tanılama ucu: belirteçsiz 401; belirteçle 200 ve özetli salt-okunur yanıt.
    assert.equal((await fetch(`${base}/v1/diagnostics`)).status, 401);
    const diagRes = await api(`${base}/v1/diagnostics`);
    assert.equal(diagRes.status, 200);
    const diag = (await diagRes.json()) as { runtime: string; summary: string[]; failedUnits: string[]; services: Record<string, string> };
    assert.equal(diag.runtime, "babeld");
    assert.ok(Array.isArray(diag.summary) && diag.summary.length > 0);
    assert.ok(Array.isArray(diag.failedUnits));
    assert.equal(typeof diag.services, "object");
    assert.doesNotMatch(JSON.stringify(diag), /x-babel-token/i);
    // Donanım envanteri ucu: belirteçsiz 401; belirteçle 200 ve bölümlü yanıt.
    assert.equal((await fetch(`${base}/api/runtime/hardware`)).status, 401);
    const hwRes = await api(`${base}/api/runtime/hardware`);
    assert.equal(hwRes.status, 200);
    const hw = (await hwRes.json()) as { runtime: string; sections: Record<string, { available: boolean; items: unknown[] }> };
    assert.equal(hw.runtime, "babeld-hardware");
    assert.ok("pci" in hw.sections && "block" in hw.sections);
    assert.equal(typeof hw.sections.pci.available, "boolean");
    // Süreç envanteri ucu: belirteçsiz 401; belirteçle 200 ve süreç listesi.
    assert.equal((await fetch(`${base}/api/runtime/processes`)).status, 401);
    const procRes = await api(`${base}/api/runtime/processes`);
    assert.equal(procRes.status, 200);
    const procPayload = await procRes.json() as { source: string; processes: Array<{ pid: number; name: string; cpuPercent: number; rssKb: number }> };
    assert.equal(procPayload.source, "host");
    assert.ok(procPayload.processes.length > 0);
    assert.ok(procPayload.processes.every(p => p.pid > 0 && typeof p.name === "string" && p.cpuPercent >= 0 && p.rssKb >= 0));
    // Sonlandırma ucu: köken + açık onay kapıları; korumalı pid'ler 409.
    const killUrl = `${base}/api/runtime/processes/kill`;
    const killNoOrigin = await api(killUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid: 1, confirm: true }) });
    assert.equal(killNoOrigin.status, 403);
    const killNoConfirm = await api(killUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ pid: 1 }) });
    assert.equal(killNoConfirm.status, 400);
    const killRoot = await api(killUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ pid: 1, confirm: true }) });
    assert.equal(killRoot.status, 409, "init (pid 1) asla sonlandırılamaz");
    const killGhost = await api(killUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ pid: 999999999, confirm: true }) });
    assert.equal(killGhost.status, 409, "olmayan süreç 409 dönmeli");
    const killBadPid = await api(killUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ pid: "1", confirm: true }) });
    assert.equal(killBadPid.status, 400);
    // Bluetooth envanteri ucu: belirteçsiz 401; belirteçle 200 ve ayrıştırılmış liste.
    assert.equal((await fetch(`${base}/api/runtime/bluetooth`)).status, 401);
    const btRes = await api(`${base}/api/runtime/bluetooth`);
    assert.equal(btRes.status, 200);
    const btPayload = (await btRes.json()) as { available: boolean; controller: { powered: boolean; name: string } | null; devices: Array<{ address: string; connected: boolean }> };
    assert.equal(btPayload.available, true);
    assert.equal(btPayload.controller?.powered, true);
    assert.ok(btPayload.devices.length >= 2 && btPayload.devices.every(d => d.address.includes(":")));
    // Ses envanteri ucu: belirteçsiz 401; belirteçle 200 ve varsayılanlar.
    assert.equal((await fetch(`${base}/api/runtime/audio`)).status, 401);
    const auRes = await api(`${base}/api/runtime/audio`);
    assert.equal(auRes.status, 200);
    const auPayload = (await auRes.json()) as { available: boolean; defaultSink: string; sinks: Array<{ name: string; volume: number | null }> };
    assert.equal(auPayload.available, true);
    assert.equal(auPayload.defaultSink, "alsa_output.test");
    assert.equal(auPayload.sinks[0].volume, 65);
    // Güncelleme denetimi ucu: belirteçsiz 401; POST kapıları (köken/onay); sahte araçla taze özet.
    assert.equal((await fetch(`${base}/api/runtime/update`)).status, 401);
    const updCheckUrl = `${base}/api/runtime/update/check`;
    assert.equal((await api(updCheckUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) })).status, 403);
    assert.equal((await api(updCheckUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: "{}" })).status, 400);
    const updCheckOk = await api(updCheckUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
    assert.equal(updCheckOk.status, 200);
    const updPayload = (await updCheckOk.json()) as { ok: boolean; available: boolean; checkedAt: number | null; upgradable: number | null; timerEnabled: boolean };
    assert.equal(updPayload.ok, true);
    assert.equal(updPayload.available, true);
    assert.equal(updPayload.upgradable, 3);
    assert.equal(updPayload.timerEnabled, true);
    assert.equal(typeof updPayload.checkedAt, "number");
    const updGetRes = await api(`${base}/api/runtime/update`);
    assert.equal(updGetRes.status, 200);
    const updGet = (await updGetRes.json()) as { checkedAt: number | null; upgradable: number | null };
    assert.equal(updGet.upgradable, 3);
    assert.equal(updGet.checkedAt, updPayload.checkedAt);
    assert.equal(typeof (updGet as { frequency?: unknown }).frequency, "string");
    const updFreqBad = await api(`${base}/api/runtime/update/frequency`, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ frequency: "monthly", confirm: true }) });
    assert.equal(updFreqBad.status, 400);
    const updFreqNoConfirm = await api(`${base}/api/runtime/update/frequency`, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ frequency: "weekly" }) });
    assert.equal(updFreqNoConfirm.status, 400);
    const updFreqNoOrigin = await api(`${base}/api/runtime/update/frequency`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ frequency: "weekly", confirm: true }) });
    assert.equal(updFreqNoOrigin.status, 403);
    // Bluetooth/ses eylemleri: köken kapısı, onay kapısı, biçim ve üyelik doğrulaması.
    const btPowerUrl = `${base}/api/runtime/bluetooth/power`;
    assert.equal((await api(btPowerUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ power: true, confirm: true }) })).status, 403);
    assert.equal((await api(btPowerUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ power: true }) })).status, 400);
    const btPowerOk = await api(btPowerUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ power: false, confirm: true }) });
    assert.equal(btPowerOk.status, 200);
    const btConnBad = await api(`${base}/api/runtime/bluetooth/connect`, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ address: "geçersiz", connect: true, confirm: true }) });
    assert.equal(btConnBad.status, 409);
    const volUrl = `${base}/api/runtime/audio/volume`;
    assert.equal((await api(volUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ kind: "sink", name: "alsa_output.test", volume: 999, confirm: true }) })).status, 400);
    assert.equal((await api(volUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ kind: "sink", name: "yok-aygit", volume: 50, confirm: true }) })).status, 409);
    const volOk = await api(volUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ kind: "sink", name: "alsa_output.test", volume: 80, confirm: true }) });
    assert.equal(volOk.status, 200);
    // Kötü gövdeli POST'lar sonrası bağlantı zehirlenmedi: sonraki GET hâlâ çalışır.
    const btAfter = await api(`${base}/api/runtime/bluetooth`);
    assert.equal(btAfter.status, 200);
    // Olaylar ucu: belirteçsiz 401; belirteçle her koşulda 200 ve dürüst available alanı.
    assert.equal((await fetch(`${base}/api/runtime/events`)).status, 401);
    const evRes = await api(`${base}/api/runtime/events`);
    assert.equal(evRes.status, 200);
    const evPayload = await evRes.json() as { available: boolean; events: Array<{ level: string; message: string }>; error: string | null };
    assert.equal(typeof evPayload.available, "boolean");
    assert.ok(Array.isArray(evPayload.events));
    if (evPayload.available) assert.ok(evPayload.events.every(e => ["err", "warn", "info", "debug"].includes(e.level) && e.message));
    assert.equal((await fetch(`${base}/api/runtime/clamav/quarantine`, { headers: { origin: "null" } })).status, 401);
    // DNS rebinding: saldırgan alan adı 127.0.0.1'e çözülse bile Host reddedilir.
    const rebind = await raw(port, "/health", { host: `attacker.example:${port}` });
    assert.equal(rebind.status, 421);
    assert.equal((await raw(port, "/log", { host: `attacker.example:${port}`, "x-babel-token": token })).status, 421);
    assert.equal((await raw(port, "/health", { host: `localhost:${port}` })).status, 200);
    // CORS ön kontrolü yalnız yerel kabuğa; "*" hiç dönmez.
    const preflight = await fetch(`${base}/v1/chat`, { method: "OPTIONS", headers: { origin: "null", "access-control-request-headers": "x-babel-token" } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-origin"), "null");
    assert.match(preflight.headers.get("access-control-allow-headers") ?? "", /X-Babel-Token/);
    assert.equal((await fetch(`${base}/v1/chat`, { method: "OPTIONS", headers: { origin: "https://evil.example" } })).status, 403);
    const shellHealth = await api(`${base}/health`, { headers: { origin: "null" } });
    assert.equal(shellHealth.headers.get("access-control-allow-origin"), "null");
    // belirteçsiz /health kök yolu/günlük sızdırmaz
    assert.deepEqual(Object.keys((await (await fetch(`${base}/health`)).json()) as object).sort(), ["ok", "version"]);
    // gövde sınırları ve tür denetimi
    assert.equal((await api(`${base}/v1/chat`, { method: "POST", body: "x".repeat((1 << 20) + 1) })).status, 413);
    assert.equal((await api(`${base}/v1/chat`, { method: "POST", body: "[]" })).status, 400);
    assert.equal((await api(`${base}/v1/chat`, { method: "POST", body: JSON.stringify({ messages: "x" }) })).status, 400);
    assert.equal((await api(`${base}/v1/config`, { method: "POST", body: JSON.stringify({ openaiBase: 7 }) })).status, 400);
    assert.equal((await api(`${base}/v1/nope`, { method: "POST", body: "{}" })).status, 404);
    // WebSocket CORS'a tabi değildir: kapıyı el sıkışmada sunucu uygular.
    await assert.rejects(wsConnect(port, ""), /el sıkışma/);
    await assert.rejects(wsConnect(port, `Origin: https://evil.example\r\nX-Babel-Token: ${token}\r\n`), /el sıkışma/);

    // Read-only Wine status API — fixed package names and no mutation endpoint.
    const wineRes = await api(`http://127.0.0.1:${port}/api/runtime/wine`);
    const wine = (await wineRes.json()) as { runtime: string; available: boolean; ready: boolean; installed: Record<string, boolean> };
    assert.equal(wineRes.status, 200);
    assert.equal(wine.runtime, "wine");
    assert.equal(typeof wine.available, "boolean");
    assert.equal(typeof wine.ready, "boolean");
    assert.deepEqual(Object.keys(wine.installed).sort(), ["wine", "wine-mono", "winetricks"].sort());
    // Package mutation endpoint refuses requests without the local ISO origin;
    // this path must not invoke pkexec in the test process.
    const rejectedInstall = await api(`http://127.0.0.1:${port}/api/runtime/wine/install`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    });
    assert.equal(rejectedInstall.status, 403);
    const rejectedCommand = await api(`http://127.0.0.1:${port}/api/runtime/wine/install`, {
      method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ command: "touch /tmp/unsafe" }),
    });
    assert.equal(rejectedCommand.status, 400);
    const invalidTask = await api(`http://127.0.0.1:${port}/api/runtime/wine/tasks/not-a-task`);
    assert.equal(invalidTask.status, 400);

    // Babel Guard status reports capabilities honestly; scan requires null origin,
    // exact JSON schema and paths strictly inside the daemon user's home jail.
    const guardStatusRes = await api(`http://127.0.0.1:${port}/api/runtime/clamav`);
    const guardStatus = await guardStatusRes.json() as { runtime: string; installed: boolean; ready: boolean };
    assert.equal(guardStatusRes.status, 200);
    assert.equal(guardStatus.runtime, "clamav");
    assert.equal(guardStatus.installed, true);
    assert.equal(guardStatus.ready, false, "stub has no signature DB/system timer");
    const storageUrl = `http://127.0.0.1:${port}/api/runtime/storage/devices`;
    const storageNoOrigin = await api(storageUrl);
    assert.equal(storageNoOrigin.status, 403, "host block-device inventory is only exposed to the local BabelOS session");
    const storageRes = await api(storageUrl, { headers: { origin: "null" } });
    const storage = await storageRes.json() as { source: string; devices: Array<{ name: string; type: string; mountpoints: string[] }> };
    assert.equal(storageRes.status, 200);
    assert.equal(storage.source, "host");
    assert.deepEqual(storage.devices.map(device => [device.name, device.type]), [["sda", "disk"], ["sda1", "part"]]);
    assert.deepEqual(storage.devices[1].mountpoints, ["/"]);
    // Bağlama/ayırma ucu: köken + açık onay kapısı, sistem bölümü reddi (409).
    const mountUrl = `http://127.0.0.1:${port}/api/runtime/storage/mount`;
    const mountNoOrigin = await api(mountUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ device: "/dev/sda1", confirm: true }) });
    assert.equal(mountNoOrigin.status, 403);
    const mountNoConfirm = await api(mountUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ device: "/dev/sda1" }) });
    assert.equal(mountNoConfirm.status, 400);
    const mountBusy = await api(mountUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ device: "/dev/sda1", confirm: true }) });
    assert.equal(mountBusy.status, 409, "zaten bağlı bölüm yeniden bağlanamaz");
    const rootUnmount = await api(`http://127.0.0.1:${port}/api/runtime/storage/unmount`, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ device: "/dev/sda1", confirm: true }) });
    assert.equal(rootUnmount.status, 409, "sistem bölümü BabelOS üzerinden ayrılamaz");
    const scanUrl = `http://127.0.0.1:${port}/api/runtime/clamav/scan`;
    const noOrigin = await api(scanUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: "ad.txt" }) });
    assert.equal(noOrigin.status, 403);
    const extraField = await api(scanUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "ad.txt", command: "unsafe" }) });
    assert.equal(extraField.status, 400);
    const escapedScan = await api(scanUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "../outside" }) });
    assert.equal(escapedScan.status, 403);
    const safeScanRes = await api(scanUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "ad.txt" }) });
    const safeScan = await safeScanRes.json() as { state: string; output: string };
    assert.equal(safeScanRes.status, 200);
    assert.equal(safeScan.state, "clean");
    assert.match(safeScan.output, /fake clean scan/);
    const infectedScanRes = await api(scanUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "infected.txt" }) });
    const infectedScan = await infectedScanRes.json() as { state: string; output: string };
    assert.equal(infectedScan.state, "detected");
    assert.match(infectedScan.output, /Eicar-Test-Signature/);

    const uploadNoOrigin = await api(`http://127.0.0.1:${port}/api/runtime/clamav/scan-upload`, {
      method: "POST", headers: { "content-type": "application/octet-stream" }, body: Buffer.from("test"),
    });
    assert.equal(uploadNoOrigin.status, 403);
    const uploadClean = await api(`http://127.0.0.1:${port}/api/runtime/clamav/scan-upload`, {
      method: "POST", headers: { origin: "null", "content-type": "application/octet-stream" }, body: Buffer.from("benign fixture"),
    });
    assert.equal((await uploadClean.json() as { state: string }).state, "clean");

    const quarantineUrl = `http://127.0.0.1:${port}/api/runtime/clamav/quarantine`;
    if (process.platform !== "win32") {
      symlinkSync(join(rootDir, "infected.txt"), join(rootDir, "infected-link"));
      const symlinkQuarantine = await api(quarantineUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "infected-link", confirm: true }) });
      assert.equal(symlinkQuarantine.status, 400, "symlinks are never quarantined");
      rmSync(join(rootDir, "infected-link"));
      linkSync(join(rootDir, "infected.txt"), join(rootDir, "infected-hardlink"));
      const hardlinkQuarantine = await api(quarantineUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "infected.txt", confirm: true }) });
      assert.equal(hardlinkQuarantine.status, 409, "hardlinked content is refused");
      rmSync(join(rootDir, "infected-hardlink"));
    }
    const quarantineDenied = await api(quarantineUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "infected.txt" }) });
    assert.equal(quarantineDenied.status, 400, "explicit confirmation must be required");
    const quarantinedRes = await api(quarantineUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ path: "infected.txt", confirm: true }) });
    const quarantined = await quarantinedRes.json() as { state: string; id: string };
    assert.equal(quarantinedRes.status, 200);
    assert.equal(quarantined.state, "quarantined");
    assert.match(quarantined.id, /^[0-9a-f]{32}$/);
    assert.equal(existsSync(join(rootDir, "infected.txt")), false, "quarantine moves the detected file");
    const quarantineList = await (await api(`http://127.0.0.1:${port}/api/runtime/clamav/quarantine`)).json() as { items: Array<{ id: string; name: string }> };
    assert.ok(quarantineList.items.some(item => item.id === quarantined.id && item.name === "infected.txt"));
    const quarantinePayload = join(rootDir, ".local", "share", "babelos", "quarantine", `${quarantined.id}.qtn`);
    writeFileSync(quarantinePayload, "tampered");
    const tamperedRestore = await api(`${quarantineUrl}/${quarantined.id}/restore`, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
    assert.equal(tamperedRestore.status, 409, "quarantine integrity mismatch must prevent restore");
    writeFileSync(quarantinePayload, "harmless test fixture");
    const restoreUrl = `${quarantineUrl}/${quarantined.id}/restore`;
    writeFileSync(join(rootDir, "infected.txt"), "user replacement");
    const noOverwrite = await api(restoreUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
    assert.equal(noOverwrite.status, 409, "restore must never overwrite a newly-created file");
    assert.equal(readFileSync(join(rootDir, "infected.txt"), "utf8"), "user replacement");
    rmSync(join(rootDir, "infected.txt"));
    const restoredRes = await api(restoreUrl, { method: "POST", headers: { origin: "null", "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
    const restored = await restoredRes.json() as { state: string; warning: boolean };
    assert.equal(restoredRes.status, 200);
    assert.equal(restored.state, "restored");
    assert.equal(restored.warning, true);
    assert.equal(readFileSync(join(rootDir, "infected.txt"), "utf8"), "harmless test fixture");

    // /health
    const health = (await (await api(`http://127.0.0.1:${port}/health`)).json()) as Record<string, unknown>;
    assert.equal(health.ok, true);
    assert.equal(health.version, "1.0.0");
    assert.equal(health.root, realpathSync(rootDir));

    // /v1/chat — çevrimdışı nucleus
    const math = await post(port, { messages: [{ role: "user", content: "3+4*2" }] });
    assert.equal(math.text, "11");
    assert.equal(math.provider, "nucleus");

    // /v1/chat — araç niyeti (nucleus list_dir yürütür)
    const listing = await post(port, { messages: [{ role: "user", content: "dosyaları listele" }] });
    assert.match(String(listing.text), /ad\.txt/);

    // dosya bağlamı kabul edilir ve dosyayı görür (oku niyeti bağlamı okumaz —
    // bağlam system mesajıdır; nucleus kullanıcı metnine bakar: dosya adı üzerinden)
    const withFile = await post(port, {
      messages: [{ role: "user", content: "oku ad.txt" }],
      files: ["ad.txt"],
    });
    assert.match(String(withFile.text), /ada lokantası/);

    // ---- babel CLI: belirteç dosyasıyla aynı daemon'a konuşur ----
    if (process.platform !== "win32" && spawnSync("curl", ["--version"]).status === 0) {
      const cliFile = kit.find((f) => f.path.endsWith("/usr/local/bin/babel"));
      assert.ok(cliFile);
      const cliPath = join(tmp, "babel");
      writeFileSync(cliPath, cliFile.content, { mode: 0o755 });
      const cli = (args: string[], env: Record<string, string>) =>
        spawnSync("bash", [cliPath, ...args], { encoding: "utf8", timeout: 20000, env: { PATH: process.env.PATH ?? "", HOME: rootDir, ...env } });
      const answered = cli(["3+4*2"], { BABEL_URL: base, BABELD_TOKEN_FILE: tokenFile });
      assert.equal(answered.status, 0, answered.stderr);
      assert.equal(answered.stdout.trim(), "11");
      writeFileSync(join(rootDir, "cli-not.txt"), "cli-baglam");
      const withFile = cli(["@cli-not.txt", "oku", "cli-not.txt"], { BABEL_URL: base, BABELD_TOKEN_FILE: tokenFile });
      assert.match(withFile.stdout, /cli-baglam/, withFile.stderr);
      const noToken = cli(["3+4"], { BABEL_URL: base, XDG_RUNTIME_DIR: join(tmp, "bos") });
      assert.equal(noToken.status, 1);
      assert.match(noToken.stderr, /belirteci yok/);
      writeFileSync(join(tmp, "stale.token"), "0".repeat(64));
      const stale = cli(["3+4"], { BABEL_URL: base, BABELD_TOKEN_FILE: join(tmp, "stale.token") });
      assert.equal(stale.status, 1);
      assert.match(stale.stderr, /yetkisiz/);
    }

    // ---- WebSocket ----
    const { conn, sock } = await wsConnect(port);

    // ping → pong
    sock.write(wsFrame(Buffer.from('{"type":"ping"}')));
    const pong = (await conn.jsonUntil("pong"))[0];
    assert.equal(pong.type, "pong");

    // chat → delta* + done
    sock.write(
      wsFrame(
        Buffer.from(JSON.stringify({ type: "chat", messages: [{ role: "user", content: "3+4*2" }], tools: true })),
      ),
    );
    const events = await conn.jsonUntil("done");
    const deltas = events.filter((e) => e.type === "delta").map((e) => String(e.text));
    assert.equal(deltas.join(""), "11");
    assert.equal(events[events.length - 1].provider, "nucleus");

    // close çerçevesi
    sock.write(wsFrame(Buffer.from([0x03, 0xe8]), 8));
    sock.end();
  } finally {
    child.kill("SIGKILL");
  }
});

test("babeld: dosya araması — belirteç kapısı, ev kökü sınırı, göreli sonuçlar", { skip, timeout: 60000 }, async () => {
  const home = mkdtempSync(join(tmp, "search-home-"));
  mkdirSync(join(home, "Belgeler"), { recursive: true });
  writeFileSync(join(home, "Belgeler", "proje-raporu.pdf"), "x");
  mkdirSync(join(home, ".gizli"), { recursive: true });
  writeFileSync(join(home, ".gizli", "proje-gizli.txt"), "x");
  const searchTokenFile = join(tmp, "babeld-search.token");
  const child = spawn(py, [scriptPath, "--http", "127.0.0.1:0", "--root", rootDir, "--token-file", searchTokenFile], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, HOME: home, PATH: `${fakeBin}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}` },
  });
  try {
    const port = await waitForPort(child);
    token = readFileSync(searchTokenFile, "utf8");
    const base = `http://127.0.0.1:${port}`;

    // belirteçsiz → 401
    const anon = await fetch(`${base}/api/runtime/files/search?q=proje`);
    assert.equal(anon.status, 401);

    // yabancı Origin → 403 (yerel oturum kapısı)
    const evil = await api(`${base}/api/runtime/files/search?q=proje`, { headers: { origin: "https://evil.example" } });
    assert.equal(evil.status, 403);

    // geçerli arama — gizli dizindeki dosya sonuçlara girmez
    const ok = await api(`${base}/api/runtime/files/search?q=proje`);
    assert.equal(ok.status, 200);
    const body = (await ok.json()) as { source: string; items: { relative: string; path: string; isDir: boolean }[] };
    assert.equal(body.source, "host");
    assert.deepEqual(body.items.map(i => i.relative), ["Belgeler/proje-raporu.pdf"]);
    assert.equal(body.items[0].path, join(home, "Belgeler", "proje-raporu.pdf"));

    // ev dışı kök → 400
    const escape = await api(`${base}/api/runtime/files/search?q=proje&root=${encodeURIComponent("/etc")}`);
    assert.equal(escape.status, 400);
  } finally {
    child.kill("SIGKILL");
  }
});

test("babeld: başlangıç uygulamaları — liste, onaylı değiştirme, kök/sızıntı koruması", { skip, timeout: 60000 }, async () => {
  const home = mkdtempSync(join(tmp, "startup-home-"));
  const autoDir = join(home, ".config", "autostart");
  mkdirSync(autoDir, { recursive: true });
  writeFileSync(join(autoDir, "ornek.desktop"), "[Desktop Entry]\nName=Örnek Uygulama\nExec=ornek\n");
  const startupTokenFile = join(tmp, "babeld-startup.token");
  const child = spawn(py, [scriptPath, "--http", "127.0.0.1:0", "--root", rootDir, "--token-file", startupTokenFile], {
    stdio: ["ignore", "pipe", "pipe"],
    // XDG_CONFIG_HOME koşu ortamından sızmamalı: fixture evi tek kaynak olsun.
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, ".config"), PATH: `${fakeBin}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}` },
  });
  try {
    const port = await waitForPort(child);
    token = readFileSync(startupTokenFile, "utf8");
    const base = `http://127.0.0.1:${port}`;

    // belirteçsiz → 401
    const anon = await fetch(`${base}/api/runtime/startup`);
    assert.equal(anon.status, 401);

    // listeleme
    const list = await api(`${base}/api/runtime/startup`);
    assert.equal(list.status, 200);
    const body = (await list.json()) as { source: string; entries: { id: string; name: string; enabled: boolean }[] };
    assert.equal(body.source, "host");
    assert.deepEqual(body.entries.map(e => e.id), ["ornek.desktop"]);
    assert.equal(body.entries[0].enabled, true);

    const toggleUrl = `${base}/api/runtime/startup/toggle`;
    const post = (headers: Record<string, string>, payload: unknown) =>
      api(toggleUrl, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });

    // yabancı Origin → 403
    const evil = await post({ origin: "https://evil.example" }, { id: "ornek.desktop", enabled: false, confirm: true });
    assert.equal(evil.status, 403);

    // onaysız → 400
    const noConfirm = await post({ origin: "null" }, { id: "ornek.desktop", enabled: false });
    assert.equal(noConfirm.status, 400);

    // kaçak id → 409 (sunarlı doğrulama)
    const badId = await post({ origin: "null" }, { id: "../gizli.desktop", enabled: false, confirm: true });
    assert.equal(badId.status, 409);

    // geçerli değiştirme: dosya yeniden adlandırılır
    const toggled = await post({ origin: "null" }, { id: "ornek.desktop", enabled: false, confirm: true });
    assert.equal(toggled.status, 200);
    assert.ok(existsSync(join(autoDir, "ornek.desktop.disabled")));
    assert.ok(!existsSync(join(autoDir, "ornek.desktop")));
  } finally {
    child.kill("SIGKILL");
  }
});
