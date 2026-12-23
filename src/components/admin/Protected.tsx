import { Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2 } from "lucide-react";
import { apiClient } from "./api/apiClient";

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

export function Protected({ children }: { children: React.ReactNode }) {
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  useEffect(() => {
    const checkTokenStatus = async () => {
      if (!token) {
        setTimeout(() => setIsValid(false), 600);
        return;
      }

      try {
        const response = await apiClient("/api/auth/check-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        const statusText = await response.text();

        if (statusText === "true") {
          setIsValid(true);
        } else {
          localStorage.removeItem("token");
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
        </motion.div>
      ) : (
        <Navigate to="/login" replace />
      )}
    </AnimatePresence>
  );
}
