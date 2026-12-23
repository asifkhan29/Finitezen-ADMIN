import { Suspense, useEffect, useState } from "react";
import { Code2, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Glide } from "./Glide";
import { Loading } from "./kit";
import { useTechDetails } from "./guide";
import { MENU, type AdminPage } from "./pages";
import { useDark } from "@/hooks/use-dark";
import { clearToken } from "@/lib/auth";
import { adminAuthApi } from "./api/authService";

/*
 * What stays around every page: the menu on the left (behind a button on a
 * phone) and the soft backdrop. The page draws its own banner (page.tsx).
 */

const isAt = (page: AdminPage, path: string) => (page.path === "/" ? path === "/" : path === page.path || path.startsWith(page.path + "/"));

export function Shell() {
  const { dark, toggle } = useDark();
  const tech = useTechDetails();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const here = MENU.flatMap((g) => g.pages).find((p) => isAt(p, pathname));

  useEffect(() => {
    document.title = here ? `${here.title} · FiniteZen Admin` : "FiniteZen Admin";
    window.scrollTo(0, 0);
  }, [pathname, here]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative min-h-screen md:flex">
      <div className="px-backdrop" aria-hidden />

      {open && <div className="fixed inset-0 z-40 bg-[#120a24]/45 backdrop-blur-sm md:hidden" onClick={() => setOpen(false)} />}

      <aside
        id="menu"
        className={`px-side fixed inset-y-0 left-0 z-50 flex w-[17rem] max-w-[86vw] shrink-0 flex-col transition-[transform,visibility] duration-300 ease-out md:visible md:sticky md:top-0 md:z-10 md:h-screen md:translate-x-0 ${
          open ? "visible translate-x-0 shadow-2xl" : "invisible -translate-x-full"
        }`}
      >
        <div className="flex h-[4.5rem] shrink-0 items-center justify-between pl-4 pr-3">
          <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl">
            <span className="px-side__mark grid h-10 w-10 place-items-center rounded-xl">
              <img src="/logo.svg" alt="" className="h-7 w-7" />
            </span>
            <span className="leading-tight">
              <span className="block text-[1.05rem] font-semibold tracking-[-0.02em]">FiniteZen</span>
              <span className="block text-xs text-muted-foreground">Admin</span>
            </span>
          </Link>
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted md:hidden" onClick={() => setOpen(false)} aria-label="Close the menu">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3">
          <nav aria-label="Pages" className="px-nav-group relative isolate">
            <Glide on={here?.path} pick="[data-on]" />
            {MENU.map((g) => (
              <div key={g.label ?? "first"} className="mb-4">
                {g.label && <div className="mb-1.5 px-2 text-xs font-semibold text-muted-foreground">{g.label}</div>}
                <div className="space-y-1">
                  {g.pages.map((p) => {
                    const on = p === here;
                    return (
                      <Link key={p.path} to={p.path} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined} data-on={on || undefined} className="px-nav">
                        <span className="px-nav__icon"><p.icon className="h-[1.05rem] w-[1.05rem]" aria-hidden /></span>
                        <span className="truncate">{p.title}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="px-side__box m-3 mt-0 space-y-0.5 p-1.5 text-[13px] font-medium">
          <SideSwitch icon={dark ? Moon : Sun} label="Dark mode" on={dark} onClick={toggle} />
          <SideSwitch
            icon={Code2}
            label="Technical details"
            on={tech.on}
            onClick={tech.toggle}
            title="Shows ids and codes, like Stripe and Razorpay ids. Most people never need them."
          />
          <button
            type="button"
            onClick={async () => {
              await adminAuthApi.logout();
              clearToken();
              navigate("/login", { replace: true });
            }}
            className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left hover:bg-[var(--px-hover)]"
          >
            <LogOut className="h-4 w-4 text-muted-foreground" aria-hidden /> Sign out
          </button>
        </div>
      </aside>

      <div className="relative z-[1] min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[color:var(--px-side-line)] bg-background/80 px-3 backdrop-blur-xl md:hidden">
          <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu" aria-label="Open the menu" className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted">
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <img src="/logo.svg" alt="" className="h-6 w-6" />
          <span className="font-semibold tracking-[-0.02em]">{here?.title ?? "Admin"}</span>
        </header>
        <main className="mx-auto max-w-[1240px] p-3 pb-16 sm:p-6 sm:pb-20">
          {/* the page loads here; the menu stays put meanwhile */}
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

function SideSwitch({ icon: Icon, label, on, onClick, title }: { icon: typeof Sun; label: string; on: boolean; onClick: () => void; title?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} title={title} className="flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left hover:bg-[var(--px-hover)]">
      <Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
      <span className="flex-1">{label}</span>
      <span aria-hidden className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-primary" : "bg-foreground/20"}`}>
        <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-4" : ""}`} />
      </span>
    </button>
  );
}
