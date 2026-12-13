import { BookOpen, CalendarDays, Keyboard, Languages, LayoutDashboard, Loader2, LogOut, Settings, Target } from "lucide-react";
import { motion } from "motion/react";
import { Suspense } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const WORKSPACE = [
  { icon: LayoutDashboard, label: "Dashboard", short: "Home", path: "/dashboard" },
  { icon: Target, label: "Goals", short: "Goals", path: "/goals" },
  { icon: CalendarDays, label: "Weekly plan", short: "Plan", path: "/weekly-plan" },
  { icon: BookOpen, label: "Sessions", short: "Sessions", path: "/sessions" },
];
const PRACTICE = [
  { icon: Languages, label: "Translation", short: "Translate", path: "/translate" },
  { icon: Keyboard, label: "Typing", short: "Typing", path: "/typing" },
];
const SETTINGS = { icon: Settings, label: "Settings", short: "Settings", path: "/settings" };
const SECTIONS = [
  { title: "Workspace", items: WORKSPACE },
  { title: "Practice", items: PRACTICE },
  { title: "Account", items: [SETTINGS] },
];
// Phones: settings moves to the top bar so the six main destinations fit.
const MOBILE_NAV = [...WORKSPACE, ...PRACTICE];

export function FullPageSpinner() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <Loader2 className="size-6 animate-spin text-primary" />
    </div>
  );
}

function Avatar({ name, email, src, className }: { name: string; email: string; src: string | null; className?: string }) {
  return src ? (
    <img src={src} alt="" referrerPolicy="no-referrer" className={cn("size-8 rounded-full object-cover ring-1 ring-white/10", className)} />
  ) : (
    <div className={cn("grid size-8 place-items-center rounded-full bg-primary/20 text-xs font-semibold text-primary ring-1 ring-primary/30", className)}>
      {initials(name, email)}
    </div>
  );
}

export default function AppLayout() {
  const { user, loading, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/auth" replace state={{ from: location.pathname }} />;

  return (
    <div className="flex min-h-dvh">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/[0.06] bg-black/20 p-4 backdrop-blur-xl md:flex">
        <Logo className="mb-10 px-2 pt-1" />
        <nav className="flex-1 space-y-6">
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="eyebrow mb-2 px-3">{section.title}</p>
              <div className="space-y-0.5">
          {section.items.map((item) => (
            <NavLink key={item.path} to={item.path} className="block">
              {({ isActive }) => (
                <div
                  className={cn(
                    "relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    isActive ? "text-foreground" : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-md bg-primary/[0.12] ring-1 ring-primary/25"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  )}
                  <item.icon className={cn("relative size-[18px]", isActive && "text-primary")} />
                  <span className="relative">{item.label}</span>
                </div>
              )}
            </NavLink>
          ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-4 flex items-center gap-3 rounded-md border border-white/[0.06] bg-white/[0.02] p-2.5">
          <Avatar name={user.fullName} email={user.email} src={user.avatarUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.fullName || "Learner"}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => signOut.mutate()}
            aria-label="Sign out"
            className="hover:text-destructive"
          >
            <LogOut />
          </Button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-white/[0.06] bg-background/70 px-4 py-3 backdrop-blur-xl md:hidden">
        <Logo compact />
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" asChild aria-label="Settings">
            <NavLink to="/settings">
              <Settings />
            </NavLink>
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => signOut.mutate()} aria-label="Sign out">
            <LogOut />
          </Button>
        </div>
      </header>

      {/* Mobile bottom nav: the six main destinations (Settings is in the top bar). */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/[0.06] bg-background/85 px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden">
        {MOBILE_NAV.map((item) => (
          <NavLink key={item.path} to={item.path} className="flex min-w-0 flex-1 flex-col items-center gap-1 py-1">
            {({ isActive }) => (
              <>
                <item.icon className={cn("size-5", isActive ? "text-primary" : "text-muted-foreground")} />
                <span className={cn("max-w-full truncate text-[10px]", isActive ? "font-medium text-primary" : "text-muted-foreground")}>
                  {item.short}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <main className="min-w-0 flex-1 px-4 pt-20 pb-28 md:px-10 md:pt-10 md:pb-12">
        <div className="mx-auto max-w-6xl">
          <Suspense fallback={<FullPageSpinner />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
