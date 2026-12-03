import { requireStaff } from "@/lib/auth/session";
import {
  getOpenCashRegister,
  getStoreSettings,
  listCashRegisters,
} from "@/lib/data/repository";
import { CashRegisterClient } from "@/components/admin/cash/CashRegisterClient";

export const dynamic = "force-dynamic";

export default async function AdminCaixaPage() {
  await requireStaff();
  const [openRegister, recentRegisters, store] = await Promise.all([
    getOpenCashRegister(),
    listCashRegisters(20),
    getStoreSettings(),
  ]);

  return (
    <CashRegisterClient
      initialOpenRegister={openRegister}
      initialRecentRegisters={recentRegisters}
      store={store}
    />
  );
}
