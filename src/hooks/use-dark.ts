import { useState } from "react";

/** Dark or light, remembered on this browser. index.html puts it on before the first paint. */
export function useDark() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem("fz_dark", next ? "1" : "0");
    } catch {
      /* private mode: kept for this visit only */
    }
    document.documentElement.classList.toggle("dark", next);
  };
  return { dark, toggle };
}
