import { useEffect } from "react";
import { useOS } from "./os/store";
import { Desktop } from "./ui/Desktop";
import { BIOS, Boot, LanguageSelect, Login, Off } from "./ui/Boot";

export default function App() {
  const phase = useOS((s) => s.phase);
  const locale = useOS(s => s.settings.locale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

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
      {phase === "boot" && <Boot />}
      {phase === "login" && <Login />}
      {phase === "desktop" && <Desktop />}
      {phase === "off" && <Off />}
    </div>
  );
}
