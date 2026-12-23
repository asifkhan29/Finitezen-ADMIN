import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { adminAuthApi } from "@/components/admin/api/authService";
import { Field } from "@/components/admin/primitives";
import { Btn, ErrorBox, inputCls } from "@/components/admin/kit";

export function Login() {
  const navigate = useNavigate();
  const [u, setU] = useState("admin_finitezen");
  const [p, setP] = useState("");
  const [err, setErr] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!u || !p) return setErr("Enter your username and password.");

    setErr("");
    setIsLoading(true);

    try {
      const data = await adminAuthApi.login(u, p);

      if (data.accessToken) {
        localStorage.setItem("token", data.accessToken);
        navigate("/", { replace: true });
      } else {
        throw new Error("The server didn't sign you in. Try again.");
      }
    } catch (error: any) {
      setErr(error.message || "That username or password isn't right.");
    } finally {
      setIsLoading(false);
    }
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
        <h1 className="mt-7 text-2xl font-semibold tracking-[-0.03em]">Welcome back</h1>
        <p className="mt-1 text-sm text-muted-foreground">Sign in to manage FiniteZen.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="Username">
            <input
              value={u}
              disabled={isLoading}
              onChange={(e) => setU(e.target.value)}
              className={`${inputCls} min-h-11`}
              autoComplete="username"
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
              autoFocus
            />
          </Field>
          {err && <ErrorBox message={err} />}
          <Btn type="submit" tone="primary" busy={isLoading} className="!min-h-11 w-full">
            {isLoading ? "Signing in…" : "Sign in"}
          </Btn>
        </form>
      </main>
    </div>
  );
}
