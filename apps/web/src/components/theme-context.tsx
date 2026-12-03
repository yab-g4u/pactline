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

export type BidBoxTheme = "light" | "dark";

interface BidBoxThemeContextValue {
  theme: BidBoxTheme;
  setTheme: (next: BidBoxTheme) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = "bb-theme";

const BidBoxThemeContext = createContext<BidBoxThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function BidBoxThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<BidBoxTheme>("light");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark") {
        setThemeState(saved);
      } else {
        setThemeState("light");
      }
    } catch {
      setThemeState("light");
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        setThemeState(e.newValue);
      }
    };

    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setTheme = useCallback((next: BidBoxTheme) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [setTheme, theme]);

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return (
    <BidBoxThemeContext.Provider value={value}>
      {children}
    </BidBoxThemeContext.Provider>
  );
}

export function useBidBoxTheme() {
  return useContext(BidBoxThemeContext);
}
