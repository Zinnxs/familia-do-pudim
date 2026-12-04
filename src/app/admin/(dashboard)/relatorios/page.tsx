import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { getManagementReportsSnapshot } from "@/lib/data/repository";
import { ReportsClient } from "@/components/admin/reports/ReportsClient";

export const dynamic = "force-dynamic";

function currentMonthRangeSp(): { from: string; to: string } {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  return {
    from: `${today.slice(0, 7)}-01`,
    to: today,
  };
}

export default async function RelatoriosPage() {
  const op = await getCurrentOperator();
  if (!op || op.role !== "admin") {
    redirect("/admin/pdv");
  }

  const range = currentMonthRangeSp();
  const initialData = await getManagementReportsSnapshot(op, range);

  return <ReportsClient initialData={initialData} />;
}
