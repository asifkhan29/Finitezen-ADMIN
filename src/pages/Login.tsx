import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { adminAuthApi } from "@/components/admin/api/authService";
import { Field } from "@/components/admin/primitives";
import { Btn, ErrorBox, inputCls } from "@/components/admin/kit";
import { setToken } from "@/lib/auth";

/** Why the sign-in page opened by itself (?ended=...). */
const ENDED: Record<string, string> = {
  idle: "You were signed out because the panel wasn't used for a while.",
  "1": "Your sign-in ended. Please sign in again.",
};

export function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const ended = ENDED[params.get("ended") ?? ""];
  const [u, setU] = useState("");
  const [p, setP] = useState("");
  const [code, setCode] = useState("");
  /** The password was right; the code from the phone is still missing. */
  const [askCode, setAskCode] = useState(false);
  const [err, setErr] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!u || !p) return setErr("Enter your username and password.");
    if (askCode && !/^\d{6}$/.test(code.replace(/\s/g, ""))) return setErr("Type the 6 digits from your authenticator app.");

    setErr("");
    setIsLoading(true);

    try {
      const data = await adminAuthApi.login(u.trim(), p, askCode ? code.replace(/\s/g, "") : undefined);

      if (data.accessToken) {
        setToken(data.accessToken);
        navigate("/", { replace: true });
      } else if (data.codeNeeded) {
        setAskCode(true);
      } else {
        throw new Error("The server didn't sign you in. Try again.");
      }
    } catch (error: any) {
      setErr(error.message || "That username or password isn't right.");
      setCode("");
    } finally {
      setIsLoading(false);
    }
  };

  const startAgain = () => {
    setAskCode(false);
    setCode("");
    setP("");
    setErr("");
  };

  return (
    <div className="relative isolate grid min-h-dvh place-items-center px-4 py-10">
      <div className="px-backdrop" aria-hidden />
      <main className="px-card px-in relative z-10 w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="" className="h-10 w-auto" />
          <div className="leading-tight">
            <div className="font-semibold">FiniteZen</div>
            <div className="text-xs text-muted-foreground">Admin</div>
          </div>
        </div>
        <h1 className="mt-7 text-2xl font-semibold tracking-[-0.03em]">{askCode ? "One more step" : "Welcome back"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {askCode ? "Open your authenticator app and type the 6 digits it shows for FiniteZen Admin." : ended || "Sign in to manage FiniteZen."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {askCode ? (
            <Field label="Code">
              <input
                key="code"
                value={code}
                disabled={isLoading}
                onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, "").slice(0, 7))}
                className={`${inputCls} min-h-11 text-center text-lg font-semibold tracking-[0.3em] tabular-nums`}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
              />
            </Field>
          ) : (
            <>
              <Field label="Username">
                <input
                  value={u}
                  disabled={isLoading}
                  onChange={(e) => setU(e.target.value)}
                  className={`${inputCls} min-h-11`}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  value={p}
                  disabled={isLoading}
                  onChange={(e) => setP(e.target.value)}
                  className={`${inputCls} min-h-11`}
                  autoComplete="current-password"
                />
              </Field>
            </>
          )}
          {err && <ErrorBox message={err} />}
          <Btn type="submit" tone="primary" busy={isLoading} className="!min-h-11 w-full">
            {isLoading ? "Signing in…" : "Sign in"}
          </Btn>
          {askCode && (
            <button type="button" onClick={startAgain} className="mx-auto block min-h-9 text-sm font-medium text-muted-foreground hover:text-foreground hover:underline">
              Start again
            </button>
          )}
        </form>
      </main>
    </div>
  );
}
