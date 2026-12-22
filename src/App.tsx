import { useEffect } from "react";
import { useOS } from "./os/store";
import { DISK_KEY } from "./os/fs";
import { Desktop } from "./ui/Desktop";
import { BIOS, Boot, LanguageSelect, Login, Off, SetupWizard } from "./ui/Boot";
import { SleepScreen } from "./ui/SleepScreen";

export default function App() {
  const phase = useOS((s) => s.phase);
  const locale = useOS(s => s.settings.locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if ((event.key === DISK_KEY || event.key === null) && event.storageArea === localStorage) {
        useOS.getState().checkExternalDisk();
      }
    };
    window.addEventListener("storage", onStorage);
    // Catch a write that happened before React attached the listener.
    useOS.getState().checkExternalDisk();
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const pref = window.matchMedia("(prefers-reduced-motion: reduce)");
    const respectMotion = () => {
      if (pref.matches) useOS.getState().patchSettings({ effects: false });
    };
    pref.addEventListener("change", respectMotion);
    return () => pref.removeEventListener("change", respectMotion);
  }, []);

  useEffect(() => {
    const titles: Record<string, string> = {
      bios: "BabelOS · firmware",
      lang: "BabelOS · dil seçimi",
      setup: "BabelOS · ilk kurulum",
      boot: "BabelOS · önyükleme",
      login: "BabelOS · oturum",
      desktop: "BabelOS · Canlı masaüstü",
      off: "BabelOS · kapatılıyor",
    };
    document.title = titles[phase] ?? "BabelOS";
  }, [phase]);

  return (
    <div className="h-full w-full overflow-hidden bg-void">
      {phase === "bios" && <BIOS />}
      {phase === "lang" && <LanguageSelect />}
      {phase === "setup" && <SetupWizard />}
      {phase === "boot" && <Boot />}
      {phase === "login" && <Login />}
      {phase === "desktop" && <Desktop />}
      {phase === "sleep" && <SleepScreen />}
      {phase === "off" && <Off />}
    </div>
  );
}
