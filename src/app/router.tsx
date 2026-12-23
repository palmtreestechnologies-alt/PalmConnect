import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Landing from "@/pages/Landing";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { BrandingProvider } from "@/components/brand/BrandingProvider";

const Login = lazy(() => import("@/pages/Login"));
const Register = lazy(() => import("@/pages/Register"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const Overview = lazy(() => import("@/pages/dashboard/Overview"));
const Routers = lazy(() => import("@/pages/dashboard/Routers"));
const Vouchers = lazy(() => import("@/pages/dashboard/Vouchers"));
const StaffAccess = lazy(() => import("@/pages/dashboard/StaffAccess"));
const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const Welcome = lazy(() => import("@/pages/Welcome"));
const Branding = lazy(() => import("@/pages/dashboard/Branding"));
const Settings = lazy(() => import("@/pages/dashboard/Settings"));
const CaptivePortal = lazy(() => import("@/pages/dashboard/CaptivePortal"));
const HotspotUsers = lazy(() => import("@/pages/dashboard/HotspotUsers"));
const Sessions = lazy(() => import("@/pages/dashboard/Sessions"));
const Billing = lazy(() => import("@/pages/dashboard/Billing"));
const Properties = lazy(() => import("@/pages/dashboard/Properties"));
const SuperAdmin = lazy(() => import("@/pages/dashboard/SuperAdmin"));
const WifiSelfCare = lazy(() => import("@/pages/public/WifiSelfCare"));
const Checkout = lazy(() => import("@/pages/Checkout"));
const CheckoutReturn = lazy(() => import("@/pages/CheckoutReturn"));
const Analytics = lazy(() => import("@/pages/dashboard/Placeholders").then((m) => ({ default: m.Analytics })));
const Logs = lazy(() => import("@/pages/dashboard/Placeholders").then((m) => ({ default: m.Logs })));
const NetworkValidator = lazy(() => import("@/pages/dashboard/NetworkValidator"));
const Marketplace = lazy(() => import("@/pages/dashboard/FoundationStubs").then((m) => ({ default: m.Marketplace })));
const PalmAI = lazy(() => import("@/pages/dashboard/FoundationStubs").then((m) => ({ default: m.PalmAI })));
const Notifications = lazy(() => import("@/pages/dashboard/FoundationStubs").then((m) => ({ default: m.Notifications })));
const Downloads = lazy(() => import("@/pages/dashboard/FoundationStubs").then((m) => ({ default: m.Downloads })));
const HelpCenter = lazy(() => import("@/pages/dashboard/FoundationStubs").then((m) => ({ default: m.HelpCenter })));

const Loading = () => (
  <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground" role="status">Loading…</div>
);

export function AppRouter() {
  return (
    <BrowserRouter>
      <BrandingProvider>
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/dashboard" element={<ProtectedRoute><Overview /></ProtectedRoute>} />
        <Route path="/dashboard/routers" element={<ProtectedRoute><Routers /></ProtectedRoute>} />
        <Route path="/dashboard/packages" element={<Navigate to="/dashboard/vouchers" replace />} />
        <Route path="/dashboard/vouchers" element={<ProtectedRoute><Vouchers /></ProtectedRoute>} />
        <Route path="/dashboard/staff-access" element={<ProtectedRoute><StaffAccess /></ProtectedRoute>} />
        <Route path="/dashboard/users" element={<ProtectedRoute><HotspotUsers /></ProtectedRoute>} />
        <Route path="/dashboard/sessions" element={<ProtectedRoute><Sessions /></ProtectedRoute>} />
        <Route path="/dashboard/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
        <Route path="/dashboard/properties" element={<ProtectedRoute><Properties /></ProtectedRoute>} />
        <Route path="/welcome" element={<ProtectedRoute><Welcome /></ProtectedRoute>} />
        <Route path="/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
        <Route path="/checkout/return" element={<ProtectedRoute><CheckoutReturn /></ProtectedRoute>} />
        <Route path="/wifi/check" element={<WifiSelfCare />} />
        <Route path="/buy/:businessId" element={<WifiSelfCare />} />
        <Route path="/dashboard/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="/dashboard/network-check" element={<ProtectedRoute><NetworkValidator /></ProtectedRoute>} />
        <Route path="/dashboard/branding" element={<ProtectedRoute><Branding /></ProtectedRoute>} />
        <Route path="/dashboard/portal" element={<ProtectedRoute><CaptivePortal /></ProtectedRoute>} />
        <Route path="/dashboard/logs" element={<ProtectedRoute><Logs /></ProtectedRoute>} />
        <Route path="/dashboard/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        {/* Foundation stubs — module pages will replace these */}
        <Route path="/dashboard/marketplace" element={<ProtectedRoute><Marketplace /></ProtectedRoute>} />
        <Route path="/dashboard/ai" element={<ProtectedRoute><PalmAI /></ProtectedRoute>} />
        <Route path="/dashboard/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/dashboard/downloads" element={<ProtectedRoute><Downloads /></ProtectedRoute>} />
        <Route path="/dashboard/help" element={<ProtectedRoute><HelpCenter /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute role="super_admin"><SuperAdmin /></ProtectedRoute>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      </BrandingProvider>
    </BrowserRouter>
  );
}
