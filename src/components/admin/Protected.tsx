import { Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";
import { apiClient } from "./api/apiClient";
import { IdleSignOut } from "./IdleSignOut";
import { forgetToken, getToken } from "@/lib/auth";

/** While we ask the server whether this browser is still signed in. */
function Checking() {
  return (
    <div className="relative isolate grid min-h-dvh place-items-center px-4">
      <div className="px-backdrop" aria-hidden />
      <div className="px-in relative z-10 flex flex-col items-center gap-4 text-center" role="status">
        <img src="/logo.svg" alt="" className="h-12 w-auto" />
        <p className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden /> Checking you&apos;re signed in…
        </p>
      </div>
    </div>
  );
}

/** The server's answer about this sign-in. minutes: how long it may go unused; null when it isn't the admin's. */
async function askServer(token: string): Promise<{ minutes: number } | null> {
  const res = await apiClient("/api/admin/security/session");
  if (res.ok) return { minutes: (await res.json()).idleMinutes || 30 };
  if (res.status !== 404) return null;
  // A server from before that call: only "is this token still good?".
  const old = await apiClient("/api/auth/check-token", { method: "POST", body: JSON.stringify({ token }) });
  return (await old.text()) === "true" ? { minutes: 30 } : null;
}

export function Protected({ children }: { children: React.ReactNode }) {
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const [minutes, setMinutes] = useState(30);
  const token = getToken();
  useEffect(() => {
    const checkTokenStatus = async () => {
      if (!token) {
        setTimeout(() => setIsValid(false), 600);
        return;
      }

      try {
        const session = await askServer(token);
        if (session) {
          setMinutes(session.minutes);
          setIsValid(true);
        } else {
          forgetToken(token);
          setTimeout(() => setIsValid(false), 600);
        }
      } catch (err) {
        console.error("Administrative authentication clearance failed:", err);
        setTimeout(() => setIsValid(false), 600);
      }
    };

    checkTokenStatus();
  }, [token]);

  return (
    <AnimatePresence mode="wait">
      {isValid === null ? (
        <motion.div
          key="loader"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <Checking />
        </motion.div>
      ) : isValid ? (
        <motion.div
          key="content"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          {children}
          <IdleSignOut minutes={minutes} />
        </motion.div>
      ) : (
        <Navigate to="/login" replace />
      )}
    </AnimatePresence>
  );
}
