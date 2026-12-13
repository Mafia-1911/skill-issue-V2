import { ArrowRight, CalendarCheck, Eye, EyeOff, HeartPulse, Loader2, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { GoogleIcon } from "@/components/GoogleIcon";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { authErrorMessage } from "@/lib/auth-errors";
import { cn } from "@/lib/utils";

const FEATURES = [
  { icon: Sparkles, title: "AI skill maps", text: "Turn a career goal into a focused set of skills." },
  { icon: CalendarCheck, title: "Weekly plans", text: "Daily study blocks scheduled around your hours." },
  { icon: HeartPulse, title: "Burnout-aware", text: "Plans that ease off when your check-ins dip." },
];

export default function Auth() {
  const { user, loading, googleEnabled, signIn, signUp, continueWithGoogle, error: meError } = useAuth();
  const [params, setParams] = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup">(() => (params.get("mode") === "signup" ? "signup" : "signin"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;

  const isSignup = mode === "signup";
  const mutation = isSignup ? signUp : signIn;
  const error = mutation.error?.message ?? authErrorMessage(params.get("error")) ?? meError?.message ?? null;

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    signIn.reset();
    signUp.reset();
    if (params.has("error")) setParams({}, { replace: true });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignup) signUp.mutate({ email, password, fullName });
    else signIn.mutate({ email, password });
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] p-12 lg:flex">
        <Link to="/" aria-label="Skill Issue home" className="w-fit">
          <Logo />
        </Link>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: "easeOut" }}>
          <p className="eyebrow mb-5">Your AI study companion</p>
          <h1 className="max-w-xl text-6xl leading-[1.04] font-semibold">
            Build skills,
            <br />
            <span className="highlight">not burnout.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted-foreground">
            Set a career goal. Get a personalised learning path and a weekly plan that adapts to how you're actually
            feeling.
          </p>
        </motion.div>
        <div className="grid grid-cols-3 gap-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 + i * 0.12 }}
              className="glass rounded-xl p-4"
            >
              <f.icon className="mb-3 size-5 text-primary" />
              <p className="text-sm font-medium">{f.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{f.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center px-5 py-12">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="w-full max-w-[25rem]"
        >
          <Logo className="mb-10 justify-center lg:hidden" />

          <div className="glass rounded-2xl p-6 sm:p-8">
            <div className="mb-6 grid grid-cols-2 rounded-lg bg-black/30 p-1 ring-1 ring-white/[0.06]" role="tablist">
              {(["signin", "signup"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchMode(m)}
                  className={cn(
                    "relative cursor-pointer rounded-md py-2 text-sm font-medium transition-colors",
                    mode === m ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {mode === m && (
                    <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-md bg-white/[0.08] ring-1 ring-white/10" />
                  )}
                  <span className="relative">{m === "signin" ? "Sign in" : "Create account"}</span>
                </button>
              ))}
            </div>

            <h2 className="text-2xl font-semibold">{isSignup ? "Start your journey" : "Welcome back"}</h2>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              {isSignup ? "It takes less than a minute." : "Sign in to pick up where you left off."}
            </p>

            {googleEnabled && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full"
                  disabled={redirecting}
                  onClick={() => {
                    setRedirecting(true);
                    continueWithGoogle();
                  }}
                >
                  {redirecting ? <Loader2 className="animate-spin" /> : <GoogleIcon className="size-[18px]" />}
                  Continue with Google
                </Button>
                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-white/[0.08]" />
                  <span className="eyebrow">or with email</span>
                  <div className="h-px flex-1 bg-white/[0.08]" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <AnimatePresence initial={false}>
                {isSignup && (
                  <motion.div
                    key="fullName"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ada Lovelace"
                      className="h-11"
                      required
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11"
                  required
                />
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isSignup ? "At least 8 characters" : "••••••••"}
                    className="h-11 pr-10"
                    minLength={isSignup ? 8 : undefined}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive ring-1 ring-destructive/25">
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <>
                    {isSignup ? "Create account" : "Sign in"} <ArrowRight />
                  </>
                )}
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isSignup ? "Already have an account?" : "New here?"}{" "}
            <button
              type="button"
              onClick={() => switchMode(isSignup ? "signin" : "signup")}
              className="cursor-pointer font-medium text-primary hover:underline"
            >
              {isSignup ? "Sign in" : "Create an account"}
            </button>
          </p>
        </motion.div>
      </section>
    </div>
  );
}
