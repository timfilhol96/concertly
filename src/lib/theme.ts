import { useCallback, useEffect, useState } from "react";

// Light, dark or follow the system, like Spinsight. Dark stays the default
// look; "light" adds a class on <html> that swaps the colour tokens.
export type ColorScheme = "system" | "light" | "dark";

const KEY = "concertly-theme";

function readScheme(): ColorScheme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "dark";
  } catch {
    return "dark";
  }
}

function resolve(scheme: ColorScheme): "light" | "dark" {
  if (scheme !== "system") return scheme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(scheme: ColorScheme) {
  const mode = resolve(scheme);
  document.documentElement.classList.toggle("light", mode === "light");
  document.documentElement.style.colorScheme = mode;
  window.dispatchEvent(new CustomEvent("concertly-theme", { detail: mode }));
}

/** Inline script for <head>: applies the saved scheme before first paint. */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=localStorage.getItem("${KEY}")||"dark";var l=s==="light"||(s==="system"&&matchMedia("(prefers-color-scheme: light)").matches);if(l)document.documentElement.classList.add("light");document.documentElement.style.colorScheme=l?"light":"dark";}catch(e){}})();`;

export function useColorScheme() {
  const [scheme, setSchemeState] = useState<ColorScheme>("dark");
  const [mode, setMode] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const s = readScheme();
    setSchemeState(s);
    setMode(resolve(s));
    const onTheme = (e: Event) => setMode((e as CustomEvent<"light" | "dark">).detail);
    window.addEventListener("concertly-theme", onTheme);
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSystem = () => {
      if (readScheme() === "system") apply("system");
    };
    mq.addEventListener("change", onSystem);
    return () => {
      window.removeEventListener("concertly-theme", onTheme);
      mq.removeEventListener("change", onSystem);
    };
  }, []);

  const setScheme = useCallback((s: ColorScheme) => {
    try {
      localStorage.setItem(KEY, s);
    } catch {
      // Private mode: the choice lasts for this page only.
    }
    setSchemeState(s);
    apply(s);
  }, []);

  return { scheme, mode, setScheme };
}
