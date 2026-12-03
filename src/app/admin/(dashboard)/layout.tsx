import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const operator = await getCurrentOperator();
  if (!operator) {
    redirect("/admin/login");
  }

  return (
    <AdminShell
      operator={operator}
      localDevMode={!isSupabaseConfigured()}
    >
      {children}
    </AdminShell>
  );
}
