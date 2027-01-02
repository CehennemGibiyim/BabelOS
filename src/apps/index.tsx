import { useCustom } from "../os/custom";
import { withAppCSP } from "../os/sandbox";
import { tt } from "../os/i18n";
import { useOS } from "../os/store";
import type { WindowState } from "../os/types";
import { Assistant } from "./Assistant";
import { Browser } from "./Browser";
import { CodeStudio } from "./CodeStudio";
import ControlPanel from "./ControlPanel";
import { Docs } from "./Docs";
import { Extensions } from "./Extensions";
import { Files } from "./Files";
import { Forge } from "./Forge";
import { G2048, Minesweeper, Solitaire } from "./Games";
import { WasmArcade } from "./WasmArcade";
import { Media } from "./Media";
import { Calculator } from "./Calculator";
import { Calendar } from "./Calendar";
import { Clock } from "./Clock";
import { ImageStudio } from "./ImageStudio";
import { IsoStudio } from "./IsoStudio";
import { Monitor } from "./Monitor";
import { Settings } from "./Settings";
import { Store } from "./Store";
import { Terminal } from "./Terminal";
import { Verify } from "./Verify";
import { Weather } from "./Weather";
import { Writer } from "./Writer";

/** Pencere kimliğine göre içerik çizer. `custom:` ön eki Fabrika uygulamalarıdır. */
export function renderApp(win: WindowState) {
  const t = (key: string, vars?: Record<string, string | number>) => tt(useOS.getState().settings.locale, key, vars);
  if (win.appId.startsWith("custom:")) {
    const id = win.appId.replace("custom:", "");
    const app = useCustom.getState().apps.find((a) => a.id === id);
    if (!app) {
      return (
        <div className="grid h-full place-items-center text-center text-[13px] text-white/45">
          <div>
            <div className="mb-2 text-3xl opacity-40">⚗</div>
            {t("app.gone")}
          </div>
        </div>
      );
    }
    return (
      <div className="flex h-full flex-col">
        <div className="shrink-0 border-b border-white/[0.07] bg-black/30 px-3 py-1.5 text-[10.5px] text-white/40">
          sandbox · {app.provider} · /apps/{app.id}.html
        </div>
        <iframe title={app.name} sandbox="allow-scripts allow-modals allow-pointer-lock" srcDoc={withAppCSP(app.html)} className="min-h-0 flex-1" />
      </div>
    );
  }

  switch (win.appId) {
    case "assistant":
      return <Assistant win={win} />;
    case "terminal":
      return <Terminal win={win} />;
    case "files":
      return <Files win={win} />;
    case "code":
      return <CodeStudio win={win} />;
    case "forge":
      return <Forge win={win} />;
    case "image":
      return <ImageStudio win={win} />;
    case "browser":
      return <Browser win={win} />;
    case "extensions":
      return <Extensions win={win} />;
    case "store":
      return <Store win={win} />;
    case "writer":
      return <Writer win={win} />;
    case "solitaire":
      return <Solitaire />;
    case "g2048":
      return <G2048 />;
    case "minesweeper":
      return <Minesweeper />;
    case "arcade":
      return <WasmArcade />;
    case "media":
      return <Media />;
    case "calculator":
      return <Calculator />;
    case "calendar":
      return <Calendar />;
    case "clock":
      return <Clock />;
    case "weather":
      return <Weather />;
    case "monitor":
      return <Monitor win={win} />;
    case "settings":
      return <Settings win={win} />;
    case "control":
      return <ControlPanel win={win} />;
    case "iso":
      return <IsoStudio />;
    case "verify":
      return <Verify />;
    case "docs":
      return <Docs win={win} />;
    default:
      return <div className="grid h-full place-items-center text-white/40">{t("app.unknown", { id: win.appId })}</div>;
  }
}
