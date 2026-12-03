import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { SprintPlaceholder } from "@/components/admin/SprintPlaceholder";

export default async function RelatoriosPage() {
  const op = await getCurrentOperator();
  if (op?.role !== "admin") redirect("/admin/cardapio");

  return (
    <SprintPlaceholder
      title="Relatórios Gerenciais & Exportação Excel"
      sprintLabel="Planejado para Sprint 4 · Acesso Admin"
      description="Aqui ficarão os 5 relatórios solicitados (Mais Vendidos sem colunas de estoque, Histórico de Pedidos, Histórico de Itens Vendidos, Histórico de Caixa e Resumo Financeiro por Dia/Mês) com filtros rápidos, Exportar Excel/CSV e Impressão."
    />
  );
}
