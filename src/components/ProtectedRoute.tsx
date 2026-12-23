import { Navigate, useLocation } from "react-router-dom";
import { useAuth, AppRole } from "@/hooks/useAuth";
import { Loader2 } from "lucide-react";

export function ProtectedRoute({ children, role }: { children: React.ReactNode; role?: AppRole }) {
  const { user, loading, hasRole, businessId } = useAuth();
  const { pathname } = useLocation();
  if (loading) return (
    <div className="min-h-screen grid place-items-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  // Support staff have no business of their own: send them to the customer list until they open an account.
  if (pathname.startsWith("/dashboard") && !businessId && hasRole("support")) return <Navigate to="/support" replace />;
  if (role && !hasRole(role) && !hasRole("super_admin")) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
