"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type PactlineTheme = "dark" | "light";

interface PactlineThemeContextValue {
  theme: PactlineTheme;
  setTheme: (next: PactlineTheme) => void;
  toggleTheme: () => void;
}

const PactlineThemeContext = createContext<PactlineThemeContextValue>({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function PactlineThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<PactlineTheme>("dark");

  useEffect(() => {
    const syncFromEnv = () => {
      try {
        const saved = localStorage.getItem("pl-theme");
        if (saved === "light" || saved === "dark") {
          setThemeState(saved);
          return;
        }
      } catch {
        // ignore storage restrictions
      }
      const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)")?.matches ?? false;
      setThemeState(prefersLight ? "light" : "dark");
    };

    syncFromEnv();

    const onStorage = (e: StorageEvent) => {
      if (e.key === "pl-theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setThemeState(e.newValue);
      }
    };

    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    const onMq = (e: MediaQueryListEvent) => {
      try {
        const saved = localStorage.getItem("pl-theme");
        if (saved === "light" || saved === "dark") return;
      } catch {
        // ignore
      }
      setThemeState(e.matches ? "light" : "dark");
    };

    window.addEventListener("storage", onStorage);
    mq?.addEventListener("change", onMq);
    return () => {
      window.removeEventListener("storage", onStorage);
      mq?.removeEventListener("change", onMq);
    };
  }, []);

  const setTheme = useCallback((next: PactlineTheme) => {
    setThemeState(next);
    try {
      localStorage.setItem("pl-theme", next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return (
    <PactlineThemeContext.Provider value={value}>
      {children}
    </PactlineThemeContext.Provider>
  );
}

export function usePactlineTheme() {
  return useContext(PactlineThemeContext);
}
