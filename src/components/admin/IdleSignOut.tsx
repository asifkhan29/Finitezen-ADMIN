import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Btn, Dialog } from "./kit";
import { apiClient } from "./api/apiClient";
import { adminAuthApi } from "./api/authService";
import { clearToken, signedOutElsewhere } from "@/lib/auth";

/*
 * Signs out when nobody has touched the panel for a while, on every open tab
 * at once: the last touch is shared between them. A minute before, it asks.
 *
 * The server ends an unused sign-in by itself too. It only sees calls, not
 * typing, so while someone is working here it hears from us every few minutes.
 */

const LAST_TOUCH = "fz_admin_last_touch";
const TELL_SERVER_MS = 4 * 60_000;
const ASK_MS = 60_000;

const lastTouch = (): number => Number(localStorage.getItem(LAST_TOUCH)) || 0;

export function IdleSignOut({ minutes }: { minutes: number }) {
  const navigate = useNavigate();
  const [left, setLeft] = useState<number | null>(null);
  const leaving = useRef(false);

  const leave = useRef(async (why: string) => {
    if (leaving.current) return;
    leaving.current = true;
    await adminAuthApi.logout();
    clearToken();
    navigate(`/login${why}`, { replace: true });
  });

  useEffect(() => {
    const limit = minutes * 60_000;
    let stamped = 0;
    let told = Date.now();

    const touch = () => {
      const now = Date.now();
      if (now - stamped < 2_000) return;
      stamped = now;
      localStorage.setItem(LAST_TOUCH, String(now));
      setLeft(null);
      if (now - told > TELL_SERVER_MS) {
        told = now;
        apiClient("/api/admin/security/session").catch(() => {});
      }
    };
    const look = () => {
      const rest = limit - (Date.now() - lastTouch());
      if (rest <= 0) leave.current("?ended=idle");
      else setLeft(rest <= ASK_MS ? Math.ceil(rest / 1000) : null);
    };
    // Back at the computer after a night: look first, or the first press would count as being here.
    const back = () => document.visibilityState === "visible" && look();
    const elsewhere = (e: StorageEvent) => signedOutElsewhere(e) && navigate("/login", { replace: true });

    localStorage.setItem(LAST_TOUCH, String(Date.now()));
    const events = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    const guarded = (e: Event) => {
      // A press in the question itself is answered by its buttons: closing it here would take them away mid-press.
      if ((e.target as Element | null)?.closest?.("[data-still-there]")) return;
      if (limit - (Date.now() - lastTouch()) <= 0) look();
      else touch();
    };
    events.forEach((e) => window.addEventListener(e, guarded, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    window.addEventListener("storage", elsewhere);
    const timer = setInterval(look, 1_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, guarded, { capture: true }));
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
      window.removeEventListener("storage", elsewhere);
      clearInterval(timer);
    };
  }, [minutes, navigate]);

  if (left === null) return null;
  const stay = () => {
    localStorage.setItem(LAST_TOUCH, String(Date.now()));
    setLeft(null);
    apiClient("/api/admin/security/session").catch(() => {});
  };
  return (
    <Dialog title="Are you still there?" onClose={stay}>
      <div data-still-there>
        <p className="text-sm text-muted-foreground">
          Nothing was pressed for a while. You&apos;ll be signed out in {left} {left === 1 ? "second" : "seconds"}, so nobody else can use
          this panel.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Btn onClick={() => leave.current("")}>Sign out</Btn>
          <Btn tone="primary" onClick={stay}>Stay signed in</Btn>
        </div>
      </div>
    </Dialog>
  );
}
