import { QueryClientProvider } from "@tanstack/react-query";
import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import AppLayout from "@/components/AppLayout";
import { Backdrop } from "@/components/Backdrop";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/lib/query-client";
import Auth from "@/pages/Auth";
import NotFound from "@/pages/NotFound";

// Route-level code splitting: recharts etc. only load with the dashboard.
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Goals = lazy(() => import("@/pages/Goals"));
const WeeklyPlan = lazy(() => import("@/pages/WeeklyPlan"));
const Sessions = lazy(() => import("@/pages/Sessions"));
const Settings = lazy(() => import("@/pages/Settings"));

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Backdrop />
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/weekly-plan" element={<WeeklyPlan />} />
            <Route path="/sessions" element={<Sessions />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </QueryClientProvider>
  );
}
