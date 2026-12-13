import { ArrowLeft } from "lucide-react";
import { Link, useLocation } from "react-router";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const { pathname } = useLocation();
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="glass max-w-md rounded-2xl p-10 text-center">
        <p className="font-mono text-8xl leading-none font-bold tracking-tighter text-primary">404</p>
        <h1 className="mt-4 text-xl font-semibold">This page wandered off</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Nothing lives at <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-xs">{pathname}</code>.
        </p>
        <Button asChild className="mt-8">
          <Link to="/">
            <ArrowLeft /> Back to dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
