import { lazy } from "react";
import { Route, Routes } from "react-router";
import AppLayout from "@/components/AppLayout";
import { Backdrop } from "@/components/Backdrop";
import { Toaster } from "@/components/ui/sonner";
import Auth from "@/pages/Auth";
import Landing from "@/pages/Landing";
import NotFound from "@/pages/NotFound";

// Route-level code splitting: recharts etc. only load with the dashboard.
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Goals = lazy(() => import("@/pages/Goals"));
const WeeklyPlan = lazy(() => import("@/pages/WeeklyPlan"));
const Sessions = lazy(() => import("@/pages/Sessions"));
const Settings = lazy(() => import("@/pages/Settings"));
const Translate = lazy(() => import("@/pages/Translate"));
const TranslateNew = lazy(() => import("@/pages/TranslateNew"));
const TranslateSession = lazy(() => import("@/pages/TranslateSession"));
const Typing = lazy(() => import("@/pages/Typing"));
const TypingPractice = lazy(() => import("@/pages/TypingPractice"));

/**
 * The whole UI minus the router and query client, which main.tsx (browser) and
 * entry-server.tsx (build-time prerender of the landing page) each provide.
 */
export default function App() {
  return (
    <>
      <Backdrop />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/auth" element={<Auth />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/weekly-plan" element={<WeeklyPlan />} />
          <Route path="/sessions" element={<Sessions />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/translate" element={<Translate />} />
          <Route path="/translate/new" element={<TranslateNew />} />
          <Route path="/translate/:id" element={<TranslateSession />} />
          <Route path="/typing" element={<Typing />} />
          <Route path="/typing/:id" element={<TypingPractice />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toaster />
    </>
  );
}
