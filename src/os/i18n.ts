import { askJSON } from "./ai";
import { desktopStrings } from "./desktopStrings";
import { useOS } from "./store";

/* ------------------------------------------------------------------ *
 *  BabelOS · Babel Core (dil motoru)
 *  - 11 yerleşik paket (elle çevrilmiş, çevrimdışı çalışır)
 *  - Diğer ~60 dil: seçildiğinde çekirdek sözlüğü yapay zeka ile
 *    çevirir, localStorage'a kaydeder ve bir daha sormaz.
 *  - Hiç ağ yoksa İngilizce pakete düşülür; sistem hiçbir dilde ölmez.
 * ------------------------------------------------------------------ */

export type Pack = Record<string, string>;

/** Kaynak sözlük (Türkçe). Yeni anahtarlar buraya eklenir. */
export const STRINGS: Pack = {
  "code.path": "Dosya yolu",
  "code.editor": "Kod düzenleyici",
  "code.indent": "Girinti ekle",
  "term.input": "Terminal komutu",
  "term.complete": "Komutu tamamla",
  "l.title": "Dilini seç",
  "l.sub": "BabelOS her dili konuşur. Yerleşik paket yoksa çekirdek, dili yapay zeka ile öğrenir ve hatırlar.",
  "l.search": "dil ara…",
  "l.curated": "yerleşik",
  "l.ai": "AI ile öğren",
  "l.learning": "öğreniliyor…",
  "l.learned": "AI ile öğrenildi",
  "l.offline": "ağ yokken İngilizce gösterilir",
  "l.go": "devam et",
  "bios.skip": "atlamak için tıkla",
  "b1": "babel-kernel 0.9.2-lts (Nebula) başlatılıyor",
  "b2": "CPU: sanal çekirdek algılandı, zamanlayıcı aktif",
  "b3": "vfs: kalıcı sanal disk bağlandı (/)",
  "b4": "io: sandbox yürütücüsü hazır (allow-scripts)",
  "b5": "babeld: yapay zeka daemon başlatılıyor",
  "b6": "babeld: sağlayıcı sıralaması → ollama → puter → openai → nucleus",
  "b7": "babel-mind: çevrimdışı zeka motoru yüklendi",
  "b8": "babel-core: dil motoru aktif — 60+ dil desteği",
  "b9": "compositor: wayland oturumu hazırlanıyor",
  "b10": "sistem hazır — oturum açılıyor",
  "login.title": "Oturum aç",
  "login.sub": "Parola yok — sistem tamamı senin yetkinde çalışır. Çekirdek, dosya sistemi ve zeka daemon'u aktif olur.",
  "login.enter": "Oturum aç",
  "login.busy": "oturum açılıyor...",
  "login.tour": "ilk kez mi kullanıyorsun? rehberli tur ile gir",
  "tb.assistant": "Babel Zeka",
  "tb.terminal": "Terminal",
  "tb.tasks": "Görevler",
  "tb.processes": "süreç",
  "tb.windows": "pencere",
  "tb.switch": "sağlayıcıyı değiştir",
  "spot.ph": "Uygulama ara, soru sor, ya da > ile komut yaz...",
  "launcher.ph": "Uygulama ara...",
  "launcher.hint": "kapatmak için tıkla · ⌘/Ctrl + K hızlı komut",
  "launcher.fab": "Fabrika uygulaması",
  "m.term": "Terminal aç",
  "m.ask": "Zekaya sor...",
  "m.forge": "Uygulama üret...",
  "m.img": "Görsel üret...",
  "m.verify": "Testleri çalıştır",
  "m.folder": "Yeni klasör",
  "m.wall": "Duvar kağıdını değiştir",
  "n.ready.t": "BabelOS hazır",
  "n.ready.b": "Yapay zeka çekirdeği çevrimiçi",
  "n.assist.t": "Çekirdek asistan hazır",
  "n.assist.b": "Sağ üstten sağlayıcıyı seç: Puter Cloud (anahtarsız) veya Ollama (yerel).",
  "p.lock": "Kilitle",
  "p.restart": "Yeniden başlat",
  "p.shutdown": "Kapat",
  "p.off.t": "Sistem kapatılıyor",
  "p.off.b": "babeld süreçleri güvenle durduruldu",
  "p.on": "Gücü aç",
  "set.lang": "Arayüz dili",
};

const en: Pack = {
  "code.path": "File path",
  "code.editor": "Code editor",
  "code.indent": "Insert indentation",
  "term.input": "Terminal command",
  "term.complete": "Complete command",
  "l.title": "Choose your language",
  "l.sub": "BabelOS speaks every language. If no pack is built in, the core learns it with AI and remembers.",
  "l.search": "search languages…",
  "l.curated": "built-in",
  "l.ai": "learn with AI",
  "l.learning": "learning…",
  "l.learned": "learned with AI",
  "l.offline": "falls back to English offline",
  "l.go": "continue",
  "bios.skip": "click to skip",
  "b1": "babel-kernel 0.9.2-lts (Nebula) starting",
  "b2": "CPU: virtual core detected, scheduler active",
  "b3": "vfs: persistent virtual disk mounted (/)",
  "b4": "io: sandbox executor ready (allow-scripts)",
  "b5": "babeld: AI daemon starting",
  "b6": "babeld: provider order → ollama → puter → openai → nucleus",
  "b7": "babel-mind: offline engine loaded",
  "b8": "babel-core: language engine active — 60+ languages",
  "b9": "compositor: wayland session preparing",
  "b10": "system ready — signing in",
  "login.title": "Sign in",
  "login.sub": "No password — the system runs entirely under your authority. Kernel, file system and AI daemon come online.",
  "login.enter": "Sign in",
  "login.busy": "signing in...",
  "login.tour": "first time? enter with a guided tour",
  "tb.assistant": "Babel Mind",
  "tb.terminal": "Terminal",
  "tb.tasks": "Tasks",
  "tb.processes": "procs",
  "tb.windows": "wins",
  "tb.switch": "switch provider",
  "spot.ph": "Search apps, ask anything, or type > for commands...",
  "launcher.ph": "Search apps...",
  "launcher.hint": "click to close · ⌘/Ctrl + K quick command",
  "launcher.fab": "Forge app",
  "m.term": "Open terminal",
  "m.ask": "Ask the AI...",
  "m.forge": "Build an app...",
  "m.img": "Generate image...",
  "m.verify": "Run tests",
  "m.folder": "New folder",
  "m.wall": "Change wallpaper",
  "n.ready.t": "BabelOS ready",
  "n.ready.b": "AI core online",
  "n.assist.t": "Core assistant ready",
  "n.assist.b": "Pick a provider top-right: Puter Cloud (keyless) or Ollama (local).",
  "p.lock": "Lock",
  "p.restart": "Restart",
  "p.shutdown": "Shut down",
  "p.off.t": "Shutting down",
  "p.off.b": "babeld processes stopped safely",
  "p.on": "Power on",
  "set.lang": "Interface language",
};

const de: Pack = {
  "l.title": "Wähle deine Sprache",
  "l.sub": "BabelOS spricht jede Sprache. Fehlt ein Paket, lernt der Kern sie per KI und merkt sie sich.",
  "l.search": "Sprachen suchen…", "l.curated": "integriert", "l.ai": "mit KI lernen", "l.learning": "lerne…",
  "l.learned": "per KI gelernt", "l.offline": "offline fällt Englisch zurück", "l.go": "weiter", "bios.skip": "zum Überspringen klicken",
  "b1": "babel-kernel 0.9.2-lts (Nebula) wird gestartet", "b2": "CPU: virtueller Kern erkannt, Scheduler aktiv",
  "b3": "vfs: persistente virtuelle Festplatte eingehängt (/)", "b4": "io: Sandbox-Executor bereit (allow-scripts)",
  "b5": "babeld: KI-Daemon startet", "b6": "babeld: Anbieter-Reihenfolge → ollama → puter → openai → nucleus",
  "b7": "babel-mind: Offline-Engine geladen", "b8": "babel-core: Sprach-Engine aktiv — 60+ Sprachen",
  "b9": "Compositor: Wayland-Sitzung wird vorbereitet", "b10": "System bereit — Anmeldung läuft",
  "login.title": "Anmelden", "login.sub": "Kein Passwort — das System läuft vollständig unter deiner Kontrolle.",
  "login.enter": "Anmelden", "login.busy": "wird angemeldet...", "login.tour": "Erstes Mal? Geführte Tour starten",
  "tb.assistant": "Babel KI", "tb.terminal": "Terminal", "tb.tasks": "Tasks", "tb.processes": "Proz.", "tb.windows": "Fenster", "tb.switch": "Anbieter wechseln",
  "spot.ph": "Apps suchen, alles fragen oder > für Befehle...", "launcher.ph": "Apps suchen...",
  "launcher.hint": "Klicken zum Schließen · ⌘/Strg + K", "launcher.fab": "Forge-App",
  "m.term": "Terminal öffnen", "m.ask": "KI fragen...", "m.forge": "App bauen...", "m.img": "Bild erzeugen...",
  "m.verify": "Tests ausführen", "m.folder": "Neuer Ordner", "m.wall": "Hintergrund wechseln",
  "n.ready.t": "BabelOS bereit", "n.ready.b": "KI-Kern online", "n.assist.t": "Kern-Assistent bereit",
  "n.assist.b": "Anbieter oben rechts wählen: Puter Cloud (ohne Schlüssel) oder Ollama (lokal).",
  "p.lock": "Sperren", "p.restart": "Neu starten", "p.shutdown": "Herunterfahren",
  "p.off.t": "Wird heruntergefahren", "p.off.b": "babeld-Prozesse sicher gestoppt", "p.on": "Einschalten", "set.lang": "Oberflächensprache",
};

const fr: Pack = {
  "l.title": "Choisissez votre langue",
  "l.sub": "BabelOS parle toutes les langues. Sans paquet intégré, le noyau l'apprend avec l'IA et s'en souvient.",
  "l.search": "rechercher…", "l.curated": "intégré", "l.ai": "apprendre avec l'IA", "l.learning": "apprentissage…",
  "l.learned": "appris par IA", "l.offline": "revient à l'anglais hors ligne", "l.go": "continuer", "bios.skip": "cliquer pour passer",
  "b1": "babel-kernel 0.9.2-lts (Nebula) démarre", "b2": "CPU : cœur virtuel détecté, ordonnanceur actif",
  "b3": "vfs : disque virtuel persistant monté (/)", "b4": "io : exécuteur sandbox prêt (allow-scripts)",
  "b5": "babeld : démarrage du démon IA", "b6": "babeld : ordre des fournisseurs → ollama → puter → openai → nucleus",
  "b7": "babel-mind : moteur hors ligne chargé", "b8": "babel-core : moteur de langues actif — 60+ langues",
  "b9": "compositeur : session wayland en préparation", "b10": "système prêt — connexion",
  "login.title": "Se connecter", "login.sub": "Pas de mot de passe — le système fonctionne entièrement sous votre autorité.",
  "login.enter": "Se connecter", "login.busy": "connexion...", "login.tour": "première fois ? visite guidée",
  "tb.assistant": "Babel IA", "tb.terminal": "Terminal", "tb.tasks": "Tâches", "tb.processes": "proc.", "tb.windows": "fen.", "tb.switch": "changer de fournisseur",
  "spot.ph": "Chercher une app, poser une question, ou > pour une commande...", "launcher.ph": "Rechercher...",
  "launcher.hint": "cliquer pour fermer · ⌘/Ctrl + K", "launcher.fab": "App Forge",
  "m.term": "Ouvrir le terminal", "m.ask": "Demander à l'IA...", "m.forge": "Créer une app...", "m.img": "Générer une image...",
  "m.verify": "Lancer les tests", "m.folder": "Nouveau dossier", "m.wall": "Changer le fond d'écran",
  "n.ready.t": "BabelOS prêt", "n.ready.b": "Noyau IA en ligne", "n.assist.t": "Assistant prêt",
  "n.assist.b": "Choisissez un fournisseur : Puter Cloud (sans clé) ou Ollama (local).",
  "p.lock": "Verrouiller", "p.restart": "Redémarrer", "p.shutdown": "Éteindre",
  "p.off.t": "Arrêt du système", "p.off.b": "processus babeld arrêtés proprement", "p.on": "Allumer", "set.lang": "Langue de l'interface",
};

const es: Pack = {
  "l.title": "Elige tu idioma",
  "l.sub": "BabelOS habla todos los idiomas. Si no hay paquete integrado, el núcleo lo aprende con IA y lo recuerda.",
  "l.search": "buscar idiomas…", "l.curated": "integrado", "l.ai": "aprender con IA", "l.learning": "aprendiendo…",
  "l.learned": "aprendido con IA", "l.offline": "sin red se muestra en inglés", "l.go": "continuar", "bios.skip": "clic para saltar",
  "b1": "babel-kernel 0.9.2-lts (Nebula) arrancando", "b2": "CPU: núcleo virtual detectado, planificador activo",
  "b3": "vfs: disco virtual persistente montado (/)", "b4": "io: ejecutor sandbox listo (allow-scripts)",
  "b5": "babeld: arrancando el demonio de IA", "b6": "babeld: orden de proveedores → ollama → puter → openai → nucleus",
  "b7": "babel-mind: motor sin conexión cargado", "b8": "babel-core: motor de idiomas activo — 60+ idiomas",
  "b9": "compositor: preparando sesión wayland", "b10": "sistema listo — iniciando sesión",
  "login.title": "Iniciar sesión", "login.sub": "Sin contraseña — el sistema funciona bajo tu plena autoridad.",
  "login.enter": "Entrar", "login.busy": "iniciando...", "login.tour": "¿primera vez? entra con la visita guiada",
  "tb.assistant": "Babel IA", "tb.terminal": "Terminal", "tb.tasks": "Tareas", "tb.processes": "proc.", "tb.windows": "vent.", "tb.switch": "cambiar proveedor",
  "spot.ph": "Busca apps, pregunta lo que sea o escribe > para comandos...", "launcher.ph": "Buscar apps...",
  "launcher.hint": "clic para cerrar · ⌘/Ctrl + K", "launcher.fab": "App de Forge",
  "m.term": "Abrir terminal", "m.ask": "Preguntar a la IA...", "m.forge": "Crear una app...", "m.img": "Generar imagen...",
  "m.verify": "Ejecutar pruebas", "m.folder": "Nueva carpeta", "m.wall": "Cambiar fondo",
  "n.ready.t": "BabelOS listo", "n.ready.b": "Núcleo de IA en línea", "n.assist.t": "Asistente listo",
  "n.assist.b": "Elige proveedor arriba: Puter Cloud (sin clave) u Ollama (local).",
  "p.lock": "Bloquear", "p.restart": "Reiniciar", "p.shutdown": "Apagar",
  "p.off.t": "Apagando el sistema", "p.off.b": "procesos babeld detenidos con seguridad", "p.on": "Encender", "set.lang": "Idioma de la interfaz",
};

const ru: Pack = {
  "l.title": "Выберите язык",
  "l.sub": "BabelOS говорит на всех языках. Если пакета нет, ядро выучит язык с помощью ИИ и запомнит.",
  "l.search": "поиск языка…", "l.curated": "встроенный", "l.ai": "выучить с ИИ", "l.learning": "изучение…",
  "l.learned": "выучен ИИ", "l.offline": "без сети — английский", "l.go": "продолжить", "bios.skip": "нажмите, чтобы пропустить",
  "b1": "babel-kernel 0.9.2-lts (Nebula) запускается", "b2": "CPU: виртуальное ядро обнаружено, планировщик активен",
  "b3": "vfs: постоянный виртуальный диск смонтирован (/)", "b4": "io: песочница готова (allow-scripts)",
  "b5": "babeld: запуск ИИ-демона", "b6": "babeld: порядок провайдеров → ollama → puter → openai → nucleus",
  "b7": "babel-mind: офлайн-движок загружен", "b8": "babel-core: языковой движок активен — 60+ языков",
  "b9": "композитор: подготовка сессии wayland", "b10": "система готова — вход",
  "login.title": "Войти", "login.sub": "Без пароля — система полностью в вашем распоряжении.",
  "login.enter": "Войти", "login.busy": "вход...", "login.tour": "впервые? тур с подсказками",
  "tb.assistant": "Babel ИИ", "tb.terminal": "Терминал", "tb.tasks": "Задачи", "tb.processes": "проц.", "tb.windows": "окна", "tb.switch": "сменить провайдера",
  "spot.ph": "Поиск приложений, вопрос или > для команд...", "launcher.ph": "Поиск приложений...",
  "launcher.hint": "клик — закрыть · ⌘/Ctrl + K", "launcher.fab": "Приложение Forge",
  "m.term": "Открыть терминал", "m.ask": "Спросить ИИ...", "m.forge": "Создать приложение...", "m.img": "Сгенерировать изображение...",
  "m.verify": "Запустить тесты", "m.folder": "Новая папка", "m.wall": "Сменить обои",
  "n.ready.t": "BabelOS готов", "n.ready.b": "Ядро ИИ в сети", "n.assist.t": "Ассистент готов",
  "n.assist.b": "Выберите провайдера: Puter Cloud (без ключа) или Ollama (локально).",
  "p.lock": "Заблокировать", "p.restart": "Перезагрузить", "p.shutdown": "Выключить",
  "p.off.t": "Завершение работы", "p.off.b": "процессы babeld остановлены", "p.on": "Включить", "set.lang": "Язык интерфейса",
};

const ar: Pack = {
  "l.title": "اختر لغتك",
  "l.sub": "يتحدث BabelOS جميع اللغات. إن لم تتوفر حزمة، يتعلمها النواة بالذكاء الاصطناعي ويتذكرها.",
  "l.search": "ابحث عن لغة…", "l.curated": "مدمجة", "l.ai": "تعلّم بالذكاء الاصطناعي", "l.learning": "جارٍ التعلّم…",
  "l.learned": "تعلّمها الذكاء الاصطناعي", "l.offline": "بدون اتصال تُعرض بالإنجليزية", "l.go": "متابعة", "bios.skip": "انقر للتخطي",
  "b1": "يتم تشغيل babel-kernel 0.9.2-lts (Nebula)", "b2": "المعالج: تم اكتشاف النواة الافتراضية",
  "b3": "vfs: تم تحميل القرص الافتراضي الدائم (/)", "b4": "io: جاهز منفّذ صندوق الرمل",
  "b5": "babeld: تشغيل عفريت الذكاء الاصطناعي", "b6": "babeld: ترتيب المزوّدين → ollama → puter → openai → nucleus",
  "b7": "babel-mind: تم تحميل محرك عدم الاتصال", "b8": "babel-core: محرك اللغات نشط — أكثر من 60 لغة",
  "b9": "المنسّق: جارٍ تجهيز جلسة wayland", "b10": "النظام جاهز — تسجيل الدخول",
  "login.title": "تسجيل الدخول", "login.sub": "بدون كلمة مرور — النظام يعمل بالكامل تحت سلطتك.",
  "login.enter": "دخول", "login.busy": "جارٍ الدخول...", "login.tour": "أول مرة؟ ادخل مع جولة إرشادية",
  "tb.assistant": "عقل Babel", "tb.terminal": "الطرفية", "tb.tasks": "المهام", "tb.processes": "عمليات", "tb.windows": "نوافذ", "tb.switch": "تبديل المزوّد",
  "spot.ph": "ابحث عن تطبيق أو اسأل أي شيء أو اكتب > للأوامر...", "launcher.ph": "ابحث عن التطبيقات...",
  "launcher.hint": "انقر للإغلاق · ⌘/Ctrl + K", "launcher.fab": "تطبيق المصنع",
  "m.term": "فتح الطرفية", "m.ask": "اسأل الذكاء الاصطناعي...", "m.forge": "أنشئ تطبيقًا...", "m.img": "ولّد صورة...",
  "m.verify": "شغّل الاختبارات", "m.folder": "مجلد جديد", "m.wall": "تغيير الخلفية",
  "n.ready.t": "BabelOS جاهز", "n.ready.b": "نواة الذكاء الاصطناعي متصلة", "n.assist.t": "المساعد جاهز",
  "n.assist.b": "اختر المزوّد: Puter Cloud (بدون مفتاح) أو Ollama (محلي).",
  "p.lock": "قفل", "p.restart": "إعادة التشغيل", "p.shutdown": "إيقاف التشغيل",
  "p.off.t": "جارٍ إيقاف النظام", "p.off.b": "أوقفت عمليات babeld بأمان", "p.on": "تشغيل", "set.lang": "لغة الواجهة",
};

const zh: Pack = {
  "l.title": "选择你的语言",
  "l.sub": "BabelOS 会说每一种语言。若没有内置语言包，内核会用 AI 学习并记住它。",
  "l.search": "搜索语言…", "l.curated": "内置", "l.ai": "用 AI 学习", "l.learning": "学习中…",
  "l.learned": "AI 已学会", "l.offline": "离线时回退到英语", "l.go": "继续", "bios.skip": "点击跳过",
  "b1": "babel-kernel 0.9.2-lts (Nebula) 正在启动", "b2": "CPU：检测到虚拟核心，调度器激活",
  "b3": "vfs：持久虚拟磁盘已挂载 (/)", "b4": "io：沙箱执行器就绪 (allow-scripts)",
  "b5": "babeld：AI 守护进程启动中", "b6": "babeld：提供者优先级 → ollama → puter → openai → nucleus",
  "b7": "babel-mind：离线引擎已加载", "b8": "babel-core：语言引擎激活 — 支持 60+ 种语言",
  "b9": "合成器：正在准备 wayland 会话", "b10": "系统就绪 — 正在登录",
  "login.title": "登录", "login.sub": "无密码 — 系统完全在你的权限下运行。",
  "login.enter": "登录", "login.busy": "登录中...", "login.tour": "第一次使用？ guided tour 进入",
  "tb.assistant": "Babel 智能", "tb.terminal": "终端", "tb.tasks": "任务", "tb.processes": "进程", "tb.windows": "窗口", "tb.switch": "切换提供方",
  "spot.ph": "搜索应用、提问，或输入 > 执行命令...", "launcher.ph": "搜索应用...",
  "launcher.hint": "点击关闭 · ⌘/Ctrl + K", "launcher.fab": "工厂应用",
  "m.term": "打开终端", "m.ask": "问 AI...", "m.forge": "生成应用...", "m.img": "生成图像...",
  "m.verify": "运行测试", "m.folder": "新建文件夹", "m.wall": "更换壁纸",
  "n.ready.t": "BabelOS 就绪", "n.ready.b": "AI 核心已上线", "n.assist.t": "核心助手就绪",
  "n.assist.b": "在右上角选择提供方：Puter Cloud（免密钥）或 Ollama（本地）。",
  "p.lock": "锁定", "p.restart": "重新启动", "p.shutdown": "关机",
  "p.off.t": "正在关机", "p.off.b": "babeld 进程已安全停止", "p.on": "开机", "set.lang": "界面语言",
};

const ja: Pack = {
  "l.title": "言語を選択",
  "l.sub": "BabelOSはあらゆる言語を話します。パックがなければ、コアがAIで学習して記憶します。",
  "l.search": "言語を検索…", "l.curated": "内蔵", "l.ai": "AIで学習", "l.learning": "学習中…",
  "l.learned": "AIが学習済み", "l.offline": "オフライン時は英語", "l.go": "続行", "bios.skip": "クリックでスキップ",
  "b1": "babel-kernel 0.9.2-lts (Nebula) 起動中", "b2": "CPU：仮想コア検出、スケジューラ有効",
  "b3": "vfs：永続仮想ディスクをマウント (/)", "b4": "io：サンドボックス実行者準備完了",
  "b5": "babeld：AIデーモン起動中", "b6": "babeld：プロバイダ順 → ollama → puter → openai → nucleus",
  "b7": "babel-mind：オフラインエンジン読込済", "b8": "babel-core：言語エンジン稼働 — 60以上の言語",
  "b9": "コンポジタ：waylandセッション準備中", "b10": "システム準備完了 — サインイン中",
  "login.title": "サインイン", "login.sub": "パスワードなし — システムはあなたの権限で動作します。",
  "login.enter": "サインイン", "login.busy": "サインイン中...", "login.tour": "初めて？ガイドツアーで始める",
  "tb.assistant": "Babel AI", "tb.terminal": "ターミナル", "tb.tasks": "タスク", "tb.processes": "プロセス", "tb.windows": "ウィンドウ", "tb.switch": "プロバイダ切替",
  "spot.ph": "アプリ検索、質問、または > でコマンド...", "launcher.ph": "アプリを検索...",
  "launcher.hint": "クリックで閉じる · ⌘/Ctrl + K", "launcher.fab": "Forgeアプリ",
  "m.term": "ターミナルを開く", "m.ask": "AIに聞く...", "m.forge": "アプリを作る...", "m.img": "画像を生成...",
  "m.verify": "テストを実行", "m.folder": "新しいフォルダ", "m.wall": "壁紙を変更",
  "n.ready.t": "BabelOS準備完了", "n.ready.b": "AIコア オンライン", "n.assist.t": "コアアシスタント準備完了",
  "n.assist.b": "右上でプロバイダを選択：Puter Cloud（キー不要）または Ollama（ローカル）。",
  "p.lock": "ロック", "p.restart": "再起動", "p.shutdown": "シャットダウン",
  "p.off.t": "シャットダウン中", "p.off.b": "babeldプロセスを安全に停止しました", "p.on": "電源オン", "set.lang": "表示言語",
};

const pt: Pack = {
  "l.title": "Escolha o seu idioma",
  "l.sub": "O BabelOS fala todos os idiomas. Sem pacote integrado, o núcleo aprende com IA e memoriza.",
  "l.search": "pesquisar idiomas…", "l.curated": "integrado", "l.ai": "aprender com IA", "l.learning": "aprendendo…",
  "l.learned": "aprendido com IA", "l.offline": "sem rede usa inglês", "l.go": "continuar", "bios.skip": "clique para pular",
  "b1": "babel-kernel 0.9.2-lts (Nebula) iniciando", "b2": "CPU: núcleo virtual detectado, agendador ativo",
  "b3": "vfs: disco virtual persistente montado (/)", "b4": "io: executor sandbox pronto (allow-scripts)",
  "b5": "babeld: iniciando o daemon de IA", "b6": "babeld: ordem de provedores → ollama → puter → openai → nucleus",
  "b7": "babel-mind: motor offline carregado", "b8": "babel-core: motor de idiomas ativo — 60+ idiomas",
  "b9": "compositor: preparando sessão wayland", "b10": "sistema pronto — entrando",
  "login.title": "Entrar", "login.sub": "Sem senha — o sistema roda inteiramente sob a sua autoridade.",
  "login.enter": "Entrar", "login.busy": "entrando...", "login.tour": "primeira vez? entre com o tour guiado",
  "tb.assistant": "Babel IA", "tb.terminal": "Terminal", "tb.tasks": "Tarefas", "tb.processes": "proc.", "tb.windows": "jan.", "tb.switch": "trocar provedor",
  "spot.ph": "Busque apps, pergunte algo ou digite > para comandos...", "launcher.ph": "Buscar apps...",
  "launcher.hint": "clique para fechar · ⌘/Ctrl + K", "launcher.fab": "App da Forge",
  "m.term": "Abrir terminal", "m.ask": "Perguntar à IA...", "m.forge": "Criar um app...", "m.img": "Gerar imagem...",
  "m.verify": "Rodar testes", "m.folder": "Nova pasta", "m.wall": "Trocar papel de parede",
  "n.ready.t": "BabelOS pronto", "n.ready.b": "Núcleo de IA online", "n.assist.t": "Assistente pronto",
  "n.assist.b": "Escolha o provedor: Puter Cloud (sem chave) ou Ollama (local).",
  "p.lock": "Bloquear", "p.restart": "Reiniciar", "p.shutdown": "Desligar",
  "p.off.t": "Desligando o sistema", "p.off.b": "processos babeld parados com segurança", "p.on": "Ligar", "set.lang": "Idioma da interface",
};

const it: Pack = {
  "l.title": "Scegli la lingua",
  "l.sub": "BabelOS parla tutte le lingue. Se manca un pacchetto, il nucleo lo impara con l'IA e lo ricorda.",
  "l.search": "cerca lingue…", "l.curated": "integrato", "l.ai": "impara con IA", "l.learning": "apprendimento…",
  "l.learned": "imparato con IA", "l.offline": "offline passa all'inglese", "l.go": "continua", "bios.skip": "clicca per saltare",
  "b1": "babel-kernel 0.9.2-lts (Nebula) in avvio", "b2": "CPU: core virtuale rilevato, scheduler attivo",
  "b3": "vfs: disco virtuale persistente montato (/)", "b4": "io: esecutore sandbox pronto (allow-scripts)",
  "b5": "babeld: avvio del demone IA", "b6": "babeld: ordine provider → ollama → puter → openai → nucleus",
  "b7": "babel-mind: motore offline caricato", "b8": "babel-core: motore lingue attivo — 60+ lingue",
  "b9": "compositore: preparazione sessione wayland", "b10": "sistema pronto — accesso in corso",
  "login.title": "Accedi", "login.sub": "Nessuna password — il sistema opera sotto la tua piena autorità.",
  "login.enter": "Accedi", "login.busy": "accesso...", "login.tour": "prima volta? entra con il tour guidato",
  "tb.assistant": "Babel IA", "tb.terminal": "Terminale", "tb.tasks": "Attività", "tb.processes": "proc.", "tb.windows": "fin.", "tb.switch": "cambia provider",
  "spot.ph": "Cerca app, chiedi qualsiasi cosa o digita > per comandi...", "launcher.ph": "Cerca app...",
  "launcher.hint": "clicca per chiudere · ⌘/Ctrl + K", "launcher.fab": "App Forge",
  "m.term": "Apri terminale", "m.ask": "Chiedi all'IA...", "m.forge": "Crea un'app...", "m.img": "Genera immagine...",
  "m.verify": "Esegui i test", "m.folder": "Nuova cartella", "m.wall": "Cambia sfondo",
  "n.ready.t": "BabelOS pronto", "n.ready.b": "Nucleo IA online", "n.assist.t": "Assistente pronto",
  "n.assist.b": "Scegli il provider: Puter Cloud (senza chiave) o Ollama (locale).",
  "p.lock": "Blocca", "p.restart": "Riavvia", "p.shutdown": "Spegni",
  "p.off.t": "Arresto del sistema", "p.off.b": "processi babeld arrestati in sicurezza", "p.on": "Accendi", "set.lang": "Lingua dell'interfaccia",
};

export const PACKS: Record<string, Pack> = { tr: STRINGS, en, de, fr, es, ru, ar, zh, ja, pt, it };
for (const [code, pack] of Object.entries(PACKS)) {
  Object.assign(pack, desktopStrings(code), { "app.assistant": pack["tb.assistant"], "app.terminal": pack["tb.terminal"] });
}
export const CURATED = Object.keys(PACKS);
export const RTL = new Set(["ar", "fa", "he", "ur", "ps", "sd", "yi"]);

/** Dünyadaki bilinen diller — açılış seçim ekranı. */
export const LOCALES: { code: string; name: string; region?: string }[] = [
  { code: "tr", name: "Türkçe" }, { code: "en", name: "English" }, { code: "de", name: "Deutsch" },
  { code: "fr", name: "Français" }, { code: "es", name: "Español" }, { code: "pt", name: "Português" },
  { code: "it", name: "Italiano" }, { code: "nl", name: "Nederlands" }, { code: "pl", name: "Polski" },
  { code: "ru", name: "Русский" }, { code: "uk", name: "Українська" }, { code: "cs", name: "Čeština" },
  { code: "sk", name: "Slovenčina" }, { code: "hu", name: "Magyar" }, { code: "ro", name: "Română" },
  { code: "bg", name: "Български" }, { code: "el", name: "Ελληνικά" }, { code: "sv", name: "Svenska" },
  { code: "no", name: "Norsk" }, { code: "da", name: "Dansk" }, { code: "fi", name: "Suomi" },
  { code: "et", name: "Eesti" }, { code: "lv", name: "Latviešu" }, { code: "lt", name: "Lietuvių" },
  { code: "ar", name: "العربية" }, { code: "fa", name: "فارسی" }, { code: "he", name: "עברית" },
  { code: "ur", name: "اردو" }, { code: "hi", name: "हिन्दी" }, { code: "bn", name: "বাংলা" },
  { code: "ta", name: "தமிழ்" }, { code: "te", name: "తెలుగు" }, { code: "mr", name: "मराठी" },
  { code: "pa", name: "ਪੰਜਾਬੀ" }, { code: "gu", name: "ગુજરાતી" }, { code: "kn", name: "ಕನ್ನಡ" },
  { code: "ml", name: "മലയാളം" }, { code: "si", name: "සිංහල" }, { code: "ne", name: "नेपाली" },
  { code: "zh", name: "中文" }, { code: "ja", name: "日本語" }, { code: "ko", name: "한국어" },
  { code: "vi", name: "Tiếng Việt" }, { code: "th", name: "ไทย" }, { code: "lo", name: "ລາວ" },
  { code: "km", name: "ខ្មែរ" }, { code: "my", name: "မြန်မာ" }, { code: "id", name: "Bahasa Indonesia" },
  { code: "ms", name: "Bahasa Melayu" }, { code: "fil", name: "Filipino" }, { code: "sw", name: "Kiswahili" },
  { code: "am", name: "አማርኛ" }, { code: "ha", name: "Hausa" }, { code: "yo", name: "Yorùbá" },
  { code: "ig", name: "Igbo" }, { code: "zu", name: "isiZulu" }, { code: "af", name: "Afrikaans" },
  { code: "sq", name: "Shqip" }, { code: "sr", name: "Српски" }, { code: "hr", name: "Hrvatski" },
  { code: "bs", name: "Bosanski" }, { code: "mk", name: "Македонски" }, { code: "sl", name: "Slovenščina" },
  { code: "ka", name: "ქართული" }, { code: "hy", name: "Հայերեն" }, { code: "az", name: "Azərbaycanca" },
  { code: "kk", name: "Қазақша" }, { code: "uz", name: "Oʻzbekcha" }, { code: "mn", name: "Монгол" },
  { code: "ky", name: "Кыргызча" }, { code: "tg", name: "Тоҷикӣ" }, { code: "tk", name: "Türkmençe" },
  { code: "cy", name: "Cymraeg" }, { code: "ga", name: "Gaeilge" }, { code: "eu", name: "Euskara" },
  { code: "ca", name: "Català" }, { code: "gl", name: "Galego" }, { code: "is", name: "Íslenska" },
];

/* ------------------------- öğrenilmiş paketler ------------------------- */

const learned: Record<string, Pack> = {};

function cacheKey(code: string) {
  return `babelos.pack.${code}`;
}

// Daha önce öğrenilenleri açılışta yükle
for (const code of LOCALES.map((l) => l.code)) {
  try {
    const raw = localStorage.getItem(cacheKey(code));
    if (raw) learned[code] = JSON.parse(raw) as Pack;
  } catch {
    /* yoksay */
  }
}

export function isLearned(code: string) {
  return Boolean(learned[code]);
}

/**
 * Çekirdek, sözlüğü yapay zeka ile hedef dile çevirir ve kalıcı olarak saklar.
 * Başarısız olursa `false` döner (İngilizce pakete düşülür).
 */
export async function learnLocale(code: string): Promise<boolean> {
  const locale = LOCALES.find((l) => l.code === code);
  if (!locale || PACKS[code]) return true;
  const cfg = useOS.getState().settings.ai;
  try {
    const dict = await askJSON<Pack>(
      cfg,
      `Sen BabelOS dil motorusun. Verilen Türkçe arayüz sözlüğünü "${locale.name}" (${code}) diline doğal ve doğru biçimde çevir. Anahtarları BİREBİR koru, yeni anahtar ekleme, hiçbir anahtarı atlama.`,
      `Bu sözlüğü ${locale.name} diline çevir:\n${JSON.stringify(STRINGS)}`,
    );
    if (!dict || !dict["l.title"]) return false;
    learned[code] = dict;
    try {
      localStorage.setItem(cacheKey(code), JSON.stringify(dict));
    } catch {
      /* kota */
    }
    useOS.getState().addLog("ai", `babel-core: "${locale.name}" dili öğrenildi ve önbelleğe alındı`);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------- t() ------------------------------- */

export function tt(locale: string, key: string): string {
  return learned[locale]?.[key] ?? PACKS[locale]?.[key] ?? en[key] ?? STRINGS[key] ?? key;
}

export function useT() {
  const locale = useOS((s) => s.settings.locale);
  return (key: string) => tt(locale, key);
}

export function isRtl(code: string) {
  return RTL.has(code);
}
