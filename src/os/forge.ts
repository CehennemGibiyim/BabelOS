import { askJSON, chatOnce, type ProviderId2 } from "./ai";
import { useCustom } from "./custom";
import { readyIcon } from "./readyIcons";
import { useOS } from "./store";
import type { AISettings } from "./types";

/* ------------------------------------------------------------------ *
 *  BabelOS · Uygulama Fabrikası
 *  Tek cümle → çalışan uygulama. Kurulan uygulama /apps dizinine yazılır,
 *  dock'a düşer ve sandbox iframe içinde gerçekten çalışır.
 * ------------------------------------------------------------------ */

export interface ForgeResult {
  id: string;
  name: string;
  icon: string;
  html: string;
  provider: string;
  diskSaved: boolean;
  ms: number;
}

const BASE_CSS = `*{box-sizing:border-box}body{margin:0;font-family:ui-sans-serif,system-ui,"Segoe UI",Roboto,sans-serif;background:linear-gradient(160deg,#0a0c18,#120a26);color:#e6e9f5;min-height:100vh;padding:22px}
h1{font-size:1.35rem;margin:0 0 4px}h2{font-size:1rem;color:#a9b1cf;margin:18px 0 8px}
.card{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);border-radius:14px;padding:14px;backdrop-filter:blur(12px)}
button{font:inherit;cursor:pointer;background:linear-gradient(135deg,#7c5cff,#5c8bff);color:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:600}
button.ghost{background:rgba(255,255,255,.07);color:#c9d0e8}
input,textarea,select{font:inherit;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);color:#e6e9f5;border-radius:10px;padding:10px 12px;width:100%}
ul{list-style:none;margin:10px 0 0;padding:0}
li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.04);margin-bottom:8px}
.muted{color:#8d95b2;font-size:.85rem}.row{display:flex;gap:8px;align-items:center}
.done{text-decoration:line-through;opacity:.5}`;

const TEMPLATES: { keys: string[]; name: string; icon: string; html: () => string }[] = [
  {
    keys: ["yapılacak", "todo", "görev", "task", "liste"],
    name: "Yapılacaklar",
    icon: "☑",
    html: () => `${HTML_HEAD("Yapılacaklar")}
<h1>☑ Yapılacaklar</h1><p class="muted">Veriler tarayıcıda saklanır.</p>
<div class="row"><input id="t" placeholder="Yeni görev..."/><button id="a">Ekle</button></div>
<ul id="l"></ul><p class="muted" id="c"></p>
<script>
const L=document.getElementById('l'),T=document.getElementById('t'),C=document.getElementById('c');
let items=JSON.parse(localStorage.getItem('todo.items')||'[]');
function save(){localStorage.setItem('todo.items',JSON.stringify(items));render()}
function render(){L.innerHTML='';items.forEach((it,i)=>{const li=document.createElement('li');
li.innerHTML='<span class="row"><input type="checkbox" '+(it.done?'checked':'')+'/><b class="'+(it.done?'done':'')+'">'+it.text+'</b></span>';
const b=document.createElement('button');b.className='ghost';b.textContent='Sil';
b.onclick=()=>{items.splice(i,1);save()};li.appendChild(b);
li.querySelector('input').onchange=()=>{it.done=!it.done;save()};L.appendChild(li)});
C.textContent=items.length+' görev · '+items.filter(i=>i.done).length+' tamamlandı'}
document.getElementById('a').onclick=()=>{if(!T.value.trim())return;items.push({text:T.value.trim(),done:false});T.value='';save()};
T.onkeydown=e=>{if(e.key==='Enter')document.getElementById('a').click()};render();
</script></body></html>`,
  },
  {
    keys: ["zaman", "timer", "sayaç", "pomodoro", "kronometre"],
    name: "Odak Sayacı",
    icon: "⏱",
    html: () => `${HTML_HEAD("Odak Sayacı")}
<h1>⏱ Odak Sayacı</h1><div class="card" style="text-align:center;margin-top:16px">
<div id="d" style="font-size:3.4rem;font-weight:700;font-variant-numeric:tabular-nums">25:00</div>
<div class="row" style="justify-content:center;margin-top:14px">
<button id="s">Başlat</button><button class="ghost" id="r">Sıfırla</button>
<button class="ghost" id="p">Mola (5dk)</button></div></div>
<script>let t=25*60,run=null;const D=document.getElementById('d');
function show(){D.textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function tick(){if(t>0){t--;show()}else{clearInterval(run);run=null;document.title='Bitti';console.log('Süre bitti')}}
document.getElementById('s').onclick=e=>{if(run){clearInterval(run);run=null;e.target.textContent='Başlat'}else{run=setInterval(tick,1000);e.target.textContent='Duraklat'}};
document.getElementById('r').onclick=()=>{t=25*60;show()};
document.getElementById('p').onclick=()=>{t=5*60;show()};show();</script></body></html>`,
  },
  {
    keys: ["hesap", "calculator", "matematik", "hesap makinesi"],
    name: "Hesap Makinesi",
    icon: "🧮",
    html: () => `${HTML_HEAD("Hesap Makinesi")}
<h1>🧮 Hesap Makinesi</h1>
<div class="card" style="max-width:320px;margin:16px auto">
<input id="e" readonly style="text-align:right;font-size:1.6rem;margin-bottom:10px"/>
<div id="k" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px"></div></div>
<script>
const keys=['7','8','9','/','4','5','6','*','1','2','3','-','0','.','=','+','C','(',')'];
const E=document.getElementById('e'),K=document.getElementById('k');
keys.forEach(k=>{const b=document.createElement('button');b.textContent=k;if('/*-+()'.includes(k))b.className='ghost';if(k==='=')b.style.background='linear-gradient(135deg,#00e5c0,#4dd0ff)';
b.onclick=()=>{if(k==='C')E.value='';else if(k==='='){try{E.value=Function('return ('+E.value+')')()}catch{E.value='hata'}}else E.value+=k};K.appendChild(b)});
</script></body></html>`,
  },
  {
    keys: ["çiz", "çizim", "paint", "canvas", "çizim uygulaması"],
    name: "Çizim Tahtası",
    icon: "🎨",
    html: () => `${HTML_HEAD("Çizim Tahtası")}
<h1>🎨 Çizim Tahtası</h1>
<div class="row" style="margin:12px 0"><input id="c" type="color" value="#7c5cff" style="width:60px;padding:4px"/>
<input id="w" type="range" min="1" max="30" value="6"/><button class="ghost" id="x">Temizle</button></div>
<canvas id="cv" width="700" height="420" style="width:100%;background:#05060a;border:1px solid rgba(255,255,255,.1);border-radius:14px;touch-action:none"></canvas>
<script>const cv=document.getElementById('cv'),x=cv.getContext('2d');let down=false;
x.lineCap='round';x.lineJoin='round';
const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
cv.onpointerdown=e=>{down=true;x.beginPath();x.moveTo(...pos(e))};
cv.onpointermove=e=>{if(!down)return;x.strokeStyle=document.getElementById('c').value;x.lineWidth=document.getElementById('w').value;x.lineTo(...pos(e));x.stroke()};
window.onpointerup=()=>{down=false};document.getElementById('x').onclick=()=>x.clearRect(0,0,cv.width,cv.height);</script></body></html>`,
  },
  {
    keys: ["not", "notes", "defter", "yazı", "günlük"],
    name: "Not Defteri",
    icon: "📝",
    html: () => `${HTML_HEAD("Not Defteri")}
<h1>📝 Not Defteri</h1>
<textarea id="t" style="height:300px;margin-top:12px" placeholder="Yazmaya başla... otomatik kaydedilir."></textarea>
<div class="row" style="margin-top:10px"><button id="s">Kaydet</button><span class="muted" id="st"></span></div>
<script>const T=document.getElementById('t'),S=document.getElementById('st');
T.value=localStorage.getItem('note.txt')||'';let id=null;
T.oninput=()=>{S.textContent='kaydediliyor...';clearTimeout(id);id=setTimeout(()=>{localStorage.setItem('note.txt',T.value);S.textContent='kaydedildi · '+new Date().toLocaleTimeString('tr')},500)};
document.getElementById('s').onclick=()=>{localStorage.setItem('note.txt',T.value);S.textContent='kaydedildi'};</script></body></html>`,
  },
];

function HTML_HEAD(title: string): string {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"/><title>${title}</title><style>${BASE_CSS}</style></head><body>`;
}

function slugify(s: string): string {
  const map: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", İ: "i" };
  return (
    s
      .toLowerCase()
      .replace(/[çğıöşüİ]/g, (m) => map[m] ?? m)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 28) || "uygulama"
  );
}

function pickTemplate(prompt: string) {
  const q = prompt.toLowerCase();
  return TEMPLATES.find((t) => t.keys.some((k) => q.includes(k)));
}

/* ----------------------- hazır (AI'sız) uygulamalar ----------------------- */

export interface ReadyApp {
  id: string;
  name: string;
  icon: string;
  desc: string;
  html: string;
}

/**
 * Fabrika şablonlarının hazır paketi: AI çağrısı olmadan tek tıkla kurulur.
 * Ayarlar → Uygulamalar paneli bunları listeler; her biri sandbox CSP içinde çalışır.
 * İkonlar `readyIcons.ts` SVG setinden gelir — her uygulamaya özgün görsel.
 */
export const READY_APPS: ReadyApp[] = TEMPLATES.map((tpl) => {
  const id = slugify(tpl.name);
  return {
    id,
    name: tpl.name,
    icon: readyIcon(id) ?? tpl.icon,
    desc: `Fabrika şablonu · ${tpl.name}`,
    html: tpl.html(),
  };
});

/**
 * Hazır şablonu kurar: uygulama listesine ekler, sanal diske HTML'ini yazar
 * ve masaüstü/dock kısayolu bırakır. Aynı id ile tekrar kurulum günceller.
 */
export function installReadyApp(app: ReadyApp): boolean {
  const os = useOS.getState();
  useCustom.getState().install({
    id: app.id,
    name: app.name,
    icon: app.icon,
    html: app.html,
    desc: app.desc,
    createdAt: Date.now(),
    provider: "BabelOS Fabrikası",
    source: "forge",
    shortcut: true,
  });
  const saved = os.writePath(`/apps/${app.id}.html`, app.html);
  os.addLog("ok", `hazır uygulama: ${app.name} kuruldu${saved ? "" : " (diske yazılamadı)"}`);
  return saved;
}

function fallbackApp(prompt: string): string {
  return `${HTML_HEAD("Babel Uygulaması")}
<h1>${prompt.slice(0, 40) || "Babel Uygulaması"}</h1>
<p class="muted">Nucleus (çevrimdışı) tarafından üretildi. Bulut model bağlanınca tam istediğin uygulama üretilir.</p>
<div class="card"><h2>Canlı sayaç</h2><div id="n" style="font-size:2.6rem;font-weight:700">0</div>
<div class="row" style="margin-top:10px"><button id="i">Artır</button><button class="ghost" id="d">Azalt</button></div></div>
<div class="card" style="margin-top:12px"><h2>Girdi → çıktı</h2><div class="row"><input id="a" placeholder="Bir şey yaz"/><button id="g">Çevir</button></div>
<p id="o" class="muted" style="margin-top:10px">—</p></div>
<script>let n=0;const N=document.getElementById('n');
document.getElementById('i').onclick=()=>{N.textContent=++n};
document.getElementById('d').onclick=()=>{N.textContent=--n};
document.getElementById('g').onclick=()=>{document.getElementById('o').textContent='→ '+document.getElementById('a').value.split('').reverse().join('')};</script></body></html>`;
}

function systemPrompt(): string {
  return [
    "Sen BabelOS'un uygulama fabrikasısın.",
    "Kullanıcının tek cümlelik isteğinden, harici kütüphane ve ağ isteği OLMAYAN, tek dosyalık, koyu temalı, Türkçe arayüzlü ve GERÇEKTEN ÇALIŞAN bir HTML uygulaması üret.",
    "Kurallar:",
    "- Çıktı <!doctype html> ile başlamalı ve </html> ile bitmeli.",
    "- Açıklama, markdown, kod bloğu işareti YAZMA — sadece HTML döndür.",
    "- inline <style> ve <script> kullan, CDN yasağı var.",
    "- eval, new Function ve harici kaynak (http/https) KULLANMA — güvenlik politikası bunları zaten engeller.",
    "- localStorage ile kalıcı veri sakla.",
    "- Arayüzü güzel yap: cam efekti, yumuşak köşeler, boşluk, hover.",
  ].join("\n");
}

export async function forgeApp(prompt: string, cfg: AISettings): Promise<ForgeResult> {
  const os = useOS.getState();
  const t0 = performance.now();
  let html = "";
  let provider: string | ProviderId2 = "nucleus (yerel şablon)";

  const res = await chatOnce(cfg, [
    { role: "system", content: systemPrompt() },
    { role: "user", content: `Uygulama isteği: ${prompt}\nÜretilen uygulama tek HTML dosyası olsun.` },
  ]);
  provider = res.provider;
  const raw = res.text.trim();
  const start = raw.indexOf("<!doctype");
  const start2 = start < 0 ? raw.indexOf("<html") : -1;
  const end = raw.lastIndexOf("</html>");
  if (end > 0 && (start >= 0 || start2 >= 0)) {
    html = raw.slice(Math.max(start, start2), end + 7);
  } else if (/<html[\s\S]*<\/html>/i.test(raw)) {
    html = raw.match(/<html[\s\S]*<\/html>/i)![0];
  } else {
    const tpl = pickTemplate(prompt);
    html = tpl ? tpl.html() : fallbackApp(prompt);
    provider = "nucleus (yerel şablon)";
  }

  const metaRes = await askJSON<{ name: string; icon: string; desc: string }>(
    cfg,
    'Uygulama başlığı üret. Şema: {"name":"kısa Türkçe ad","icon":"tek emoji","desc":"bir cümle"}',
    prompt,
  );
  const tpl = pickTemplate(prompt);
  const name = metaRes?.name?.slice(0, 28) || tpl?.name || slugify(prompt).replace(/-/g, " ");
  const icon = metaRes?.icon?.slice(0, 3) || tpl?.icon || "⚡";
  const desc = metaRes?.desc || "Uygulama Fabrikası ile üretildi.";

  const id = slugify(name);
  const app = { id, name, icon, html, desc, createdAt: Date.now(), provider: String(provider) };
  useCustom.getState().install(app);
  const diskSaved = os.writePath(`/apps/${id}.html`, html);
  os.addLog("ai", `fabrika: "${name}" üretildi (${provider})`);
  return { id, name, icon, html, provider: String(provider), diskSaved, ms: Math.round(performance.now() - t0) };
}

export async function removeApp(id: string) {
  useCustom.getState().uninstall(id);
  useOS.getState().deletePath(`/apps/${id}.html`);
}
