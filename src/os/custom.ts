import { create } from "zustand";

export interface CustomApp {
  id: string;
  name: string;
  icon: string;
  html: string;
  desc: string;
  createdAt: number;
  provider: string;
  /** Masaüstünde kısayol gösterilsin mi? (paketlerden kurulanlarda kullanılır) */
  shortcut?: boolean;
  /** Uygulamanın kaynağı: Fabrika üretimi mi, .bapp paketi mi? */
  source?: "forge" | "package";
  /** Paket imzasının kurulumdaki doğrulama durumu. */
  signature?: "unsigned" | "valid" | "trusted";
  signer?: string;
  /** Paketi imzalayan anahtarın parmak izi: iptal sonradan da uygulanabilsin diye saklanır. */
  signerKeyId?: string;
}

interface CustomState {
  apps: CustomApp[];
  install: (app: CustomApp) => void;
  uninstall: (id: string) => void;
  setShortcut: (id: string, shortcut: boolean) => void;
}

const KEY = "babelos.customapps.v1";

function load(): CustomApp[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as CustomApp[];
  } catch {
    /* yoksay */
  }
  return [];
}

export const useCustom = create<CustomState>((set, get) => ({
  apps: load(),
  install: (app) => {
    const apps = [...get().apps.filter((a) => a.id !== app.id), app];
    localStorage.setItem(KEY, JSON.stringify(apps));
    set({ apps });
  },
  uninstall: (id) => {
    const apps = get().apps.filter((a) => a.id !== id);
    localStorage.setItem(KEY, JSON.stringify(apps));
    set({ apps });
  },
  setShortcut: (id, shortcut) => {
    const apps = get().apps.map((a) => (a.id === id ? { ...a, shortcut } : a));
    localStorage.setItem(KEY, JSON.stringify(apps));
    set({ apps });
  },
}));
