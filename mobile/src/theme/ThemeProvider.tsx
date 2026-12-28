import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { DAY, NIGHT, type Theme } from "./tokens";

export type Mode = "system" | "light" | "dark";
type Ctx = { t: Theme; mode: Mode; setMode: (m: Mode) => void };

const ThemeCtx = createContext<Ctx>({ t: NIGHT, mode: "system", setMode: () => {} });
const KEY = "uh-theme";

/** Тема: как в системе или выбранная вручную (хранится на телефоне). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>("system");
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => v === "light" || v === "dark" ? setModeState(v) : undefined).catch(() => {});
  }, []);
  const setMode = (m: Mode) => {
    setModeState(m);
    AsyncStorage.setItem(KEY, m).catch(() => {});
  };
  const dark = mode === "system" ? system !== "light" : mode === "dark";
  const value = useMemo(() => ({ t: dark ? NIGHT : DAY, mode, setMode }), [dark, mode]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
