import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LoginForm } from "@/components/admin/LoginForm";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const operator = await getCurrentOperator();
  if (operator) {
    redirect("/admin/cardapio");
  }

  return <LoginForm localDevMode={!isSupabaseConfigured()} />;
}
