// Each column is one of the offline shell language packs.
const desktopLocales = ["tr", "en", "de", "fr", "es", "ru", "ar", "zh", "ja", "pt", "it"] as const;

export const ROWS = {
  "menu.apps": ["Uygulamalar", "Applications", "Programme", "Applications", "Aplicaciones", "Приложения", "التطبيقات", "应用", "アプリ", "Aplicativos", "Applicazioni"],
  "menu.view": ["Görünüm", "View", "Ansicht", "Affichage", "Vista", "Вид", "عرض", "视图", "表示", "Visualização", "Vista"],
  "menu.system": ["Sistem", "System", "System", "Système", "Sistema", "Система", "النظام", "系统", "システム", "Sistema", "Sistema"],
  "menu.help": ["Yardım", "Help", "Hilfe", "Aide", "Ayuda", "Справка", "مساعدة", "帮助", "ヘルプ", "Ajuda", "Aiuto"],
  "menu.search": ["Ara", "Search", "Suchen", "Rechercher", "Buscar", "Поиск", "بحث", "搜索", "検索", "Pesquisar", "Cerca"],
  "menu.desktop": ["Masaüstünü göster", "Show desktop", "Schreibtisch zeigen", "Afficher le bureau", "Mostrar escritorio", "Показать рабочий стол", "إظهار سطح المكتب", "显示桌面", "デスクトップを表示", "Mostrar área de trabalho", "Mostra scrivania"],
  "menu.online": ["Çevrimiçi", "Online", "Online", "En ligne", "En línea", "В сети", "متصل", "在线", "オンライン", "Online", "Online"],
  "menu.offline": ["Çevrimdışı", "Offline", "Offline", "Hors ligne", "Sin conexión", "Не в сети", "غير متصل", "离线", "オフライン", "Offline", "Offline"],
  "store.search": ["eklenti ara…", "search extensions…", "Erweiterungen suchen…", "rechercher…", "buscar…", "pesquisar…", "cerca…", "поиск…", "ابحث…", "搜索…", "検索…"],
  "menu.close": ["Kapat", "Close", "Schließen", "Fermer", "Cerrar", "Закрыть", "إغلاق", "关闭", "閉じる", "Fechar", "Chiudi"],
  "menu.minimize": ["Küçült", "Minimize", "Minimieren", "Réduire", "Minimizar", "Свернуть", "تصغير", "最小化", "最小化", "Minimizar", "Riduci"],
  "menu.maximize": ["Büyüt", "Maximize", "Maximieren", "Agrandir", "Maximizar", "Развернуть", "تكبير", "最大化", "最大化", "Maximizar", "Ingrandisci"],
  "menu.restore": ["Geri yükle", "Restore", "Wiederherstellen", "Restaurer", "Restaurar", "Восстановить", "استعادة", "还原", "元に戻す", "Restaurar", "Ripristina"],
  "app.computer": ["Bilgisayarım", "Computer", "Computer", "Ordinateur", "Equipo", "Компьютер", "جهازي", "此电脑", "コンピュータ", "Computador", "Computer"],
  "app.control": ["Denetim Masası", "Control Panel", "Systemsteuerung", "Panneau de configuration", "Panel de control", "Панель управления", "لوحة التحكم", "控制面板", "コントロールパネル", "Painel de controle", "Pannello di controllo"],
  "app.files": ["Dosyalar", "Files", "Dateien", "Fichiers", "Archivos", "Файлы", "الملفات", "文件", "ファイル", "Arquivos", "File"],
  "app.code": ["Kod Stüdyosu", "Code Studio", "Code-Studio", "Studio de code", "Estudio de código", "Студия кода", "محرر الكود", "代码工作室", "コードスタジオ", "Estúdio de código", "Studio di codice"],
  "app.forge": ["Uygulama Fabrikası", "App Forge", "App-Werkstatt", "Créateur d’applis", "Fábrica de apps", "Фабрика приложений", "مصنع التطبيقات", "应用工厂", "アプリ工房", "Fábrica de apps", "Crea app"],
  "app.browser": ["Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web", "Babel Web"],
  "app.store": ["Mağaza", "Store", "Store", "Boutique", "Tienda", "Loja", "Negozio", "Магазин", "المتجر", "商店", "ストア"],
  "app.extensions": ["Eklentiler", "Extensions", "Erweiterungen", "Extensions", "Extensiones", "Extensões", "Estensioni", "Расширения", "الإضافات", "扩展", "拡張機能"],
  "app.image": ["Görüntü Stüdyosu", "Image Studio", "Bildstudio", "Studio d’image", "Estudio de imagen", "Изображения", "استوديو الصور", "图像工作室", "画像スタジオ", "Estúdio de imagem", "Studio immagini"],
  "app.writer": ["Yazar", "Writer", "Editor", "Éditeur", "Editor", "Редактор", "الكاتب", "写作", "エディタ", "Editor", "Scrittore"],
  "app.weather": ["Hava Durumu", "Weather", "Wetter", "Météo", "Tiempo", "Погода", "الطقس", "天气", "天気", "Clima", "Meteo"],
  "app.monitor": ["Görev Yöneticisi", "Task Manager", "Task-Manager", "Gestionnaire des tâches", "Administrador de tareas", "Диспетчер задач", "مدير المهام", "任务管理器", "タスクマネージャー", "Gerenciador de tarefas", "Gestione attività"],
  "app.iso": ["ISO Stüdyosu", "ISO Studio", "ISO-Studio", "Studio ISO", "Estudio ISO", "Студия ISO", "استوديو ISO", "ISO 工作室", "ISO スタジオ", "Estúdio ISO", "Studio ISO"],
  "app.docs": ["El Kitabı", "Handbook", "Handbuch", "Manuel", "Manual", "Руководство", "الدليل", "手册", "ガイド", "Manual", "Manuale"],
  "app.verify": ["Test Merkezi", "Test Center", "Tests", "Centre de tests", "Pruebas", "Тесты", "مركز الاختبار", "测试中心", "テストセンター", "Testes", "Test"],
  "app.settings": ["Ayarlar", "Settings", "Einstellungen", "Paramètres", "Ajustes", "Настройки", "الإعدادات", "设置", "設定", "Configurações", "Impostazioni"],
  "wall.machine": ["Kuantum Ötesi", "Beyond Quantum", "Jenseits der Quanten", "Au-delà du quantique", "Más allá de lo cuántico", "За гранью квантов", "ما وراء الكم", "超越量子", "量子を超えて", "Além do quântico", "Oltre i quanti"],
  "wall.hypercore": ["Hiperküp", "Hypercube", "Hyperwürfel", "Hypercube", "Hipercubo", "Гиперкуб", "مكعب فائق", "超立方体", "超立方体", "Hipercubo", "Ipercubo"],
  "wall.pulse": ["Çekirdeğe enerji ver", "Pulse the core", "Kernimpuls", "Impulsion du noyau", "Pulso del núcleo", "Импульс ядра", "نبضة النواة", "核心脉冲", "コアを励起", "Pulsar núcleo", "Impulso del nucleo"],
  "wall.title": ["Canlı masaüstü", "Live desktop", "Live-Hintergrund", "Bureau animé", "Escritorio animado", "Живой фон", "سطح مكتب متحرك", "动态桌面", "ライブ壁紙", "Fundo animado", "Sfondo animato"],
  "wall.speed": ["Hareket hızı", "Motion speed", "Geschwindigkeit", "Vitesse", "Velocidad", "Скорость", "سرعة الحركة", "速度", "速度", "Velocidade", "Velocità"],
  "wall.icons": ["Masaüstü simgeleri", "Desktop icons", "Symbole", "Icônes du bureau", "Iconos", "Значки", "أيقونات سطح المكتب", "桌面图标", "アイコン", "Ícones", "Icone"],
  "wall.clock": ["Saat ve tarih", "Clock and date", "Uhr und Datum", "Heure et date", "Hora y fecha", "Часы и дата", "الوقت والتاريخ", "时间和日期", "時計と日付", "Hora e data", "Ora e data"],
  "wall.pause": ["Hareketi duraklat", "Pause motion", "Animation pausieren", "Suspendre l’animation", "Pausar animación", "Приостановить", "إيقاف الحركة مؤقتا", "暂停动画", "一時停止", "Pausar animação", "Pausa animazione"],
  "wall.play": ["Hareketi başlat", "Resume motion", "Animation starten", "Animer", "Reanudar animación", "Возобновить", "تشغيل الحركة", "播放动画", "再生", "Ativar animação", "Riprendi animazione"],
  "wall.next": ["Sonraki canlı duvar kâğıdı", "Next live wallpaper", "Nächster Hintergrund", "Fond animé suivant", "Siguiente fondo", "Следующий фон", "الخلفية التالية", "下一张壁纸", "次の壁紙", "Próximo fundo", "Sfondo successivo"],
  "wall.expand": ["Tam ekranda izle", "View fullscreen", "Vollbild", "Plein écran", "Pantalla completa", "На весь экран", "ملء الشاشة", "全屏", "全画面表示", "Tela cheia", "Schermo intero"],
  "wall.exit": ["Tam ekrandan çık", "Exit fullscreen", "Vollbild verlassen", "Quitter le plein écran", "Salir de pantalla completa", "Выйти", "خروج", "退出全屏", "全画面を終了", "Sair da tela cheia", "Esci"],
  "wall.mute": ["Sesi kapat", "Mute", "Stummschalten", "Couper le son", "Silenciar", "Выключить звук", "كتم الصوت", "静音", "消音", "Silenciar", "Disattiva audio"],
  "wall.sound": ["Makine sesini aç", "Enable machine sound", "Maschinenklang", "Activer le son", "Activar sonido", "Включить звук", "تشغيل الصوت", "开启声音", "音声オン", "Ativar som", "Attiva audio"],
} satisfies Record<string, string[] & { length: typeof desktopLocales.length }>;

export function desktopStrings(locale: string) {
  const idx = desktopLocales.findIndex(code => code === locale);
  return Object.fromEntries(Object.entries(ROWS).map(([key, values]) => [key, values[idx] || values[1]]));
}