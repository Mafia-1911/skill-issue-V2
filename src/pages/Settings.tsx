import type { Profile } from "@shared/types";
import { CheckCircle2, Clock, Link2, LogOut, Save, User } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { GoogleIcon } from "@/components/GoogleIcon";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile, useUpdateProfile } from "@/hooks/api";
import { useAuth } from "@/hooks/useAuth";
import { authErrorMessage } from "@/lib/auth-errors";

function ProfileForm({ initial, email }: { initial: Profile; email: string }) {
  const save = useUpdateProfile();
  const [fullName, setFullName] = useState(initial.fullName);
  const [hours, setHours] = useState(String(initial.availableHoursPerWeek));
  const hoursNum = Number(hours);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ fullName: fullName.trim(), availableHoursPerWeek: hoursNum }, { onSuccess: () => toast.success("Settings saved") });
      }}
    >
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={email} disabled />
      </div>
      <div>
        <Label htmlFor="fullName">Full name</Label>
        <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} autoComplete="name" />
      </div>
      <div>
        <Label htmlFor="hours">
          <Clock className="size-3.5" /> Study hours per week
        </Label>
        <Input id="hours" type="number" inputMode="numeric" min={1} max={80} value={hours} onChange={(e) => setHours(e.target.value)} className="w-32 font-mono" />
      </div>
      <Button type="submit" disabled={save.isPending || !(hoursNum >= 1 && hoursNum <= 80)}>
        <Save /> {save.isPending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { user, googleEnabled, continueWithGoogle, signOut } = useAuth();
  const profile = useProfile();
  const [params, setParams] = useSearchParams();

  // Result of the "Connect Google" round-trip (?linked=google or ?error=…).
  useEffect(() => {
    const error = authErrorMessage(params.get("error"));
    if (params.get("linked") === "google") toast.success("Google account connected", { id: "oauth-result" });
    else if (error) toast.error(error, { id: "oauth-result" });
    if (params.size) setParams({}, { replace: true });
  }, [params, setParams]);

  if (!user) return null;
  const googleLinked = user.providers.includes("google");

  return (
    <div>
      <PageHeader eyebrow="Account" title="Your" accent="settings" description="Manage your profile and sign-in methods." />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardContent>
            <h3 className="mb-6 flex items-center gap-2 font-semibold">
              <User className="size-5 text-primary" /> Profile
            </h3>
            {profile.data ? <ProfileForm initial={profile.data} email={user.email} /> : <Skeleton className="h-64" />}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardContent>
              <h3 className="mb-1 flex items-center gap-2 font-semibold">
                <Link2 className="size-5 text-primary" /> Sign-in methods
              </h3>
              <p className="mb-5 text-sm text-muted-foreground">Ways you can get into your account.</p>
              <ul className="space-y-2">
                <li className="flex items-center justify-between rounded-xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.06]">
                  <span className="text-sm">Email & password</span>
                  <span className="eyebrow">{user.hasPassword ? "On" : "Not set"}</span>
                </li>
                <li className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.06]">
                  <span className="flex items-center gap-2 text-sm">
                    <GoogleIcon className="size-4" /> Google
                  </span>
                  {googleLinked ? (
                    <span className="flex items-center gap-1 text-xs text-success">
                      <CheckCircle2 className="size-3.5" /> Connected
                    </span>
                  ) : googleEnabled ? (
                    <Button size="sm" variant="outline" onClick={() => continueWithGoogle("link")}>
                      Connect
                    </Button>
                  ) : (
                    <span className="eyebrow">Unavailable</span>
                  )}
                </li>
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold">Sign out</h3>
                <p className="text-sm text-muted-foreground">End your session on this device.</p>
              </div>
              <Button variant="destructive" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
                <LogOut /> Sign out
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
