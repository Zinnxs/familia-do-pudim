import { SprintPlaceholder } from "@/components/admin/SprintPlaceholder";

export default function CaixaPage() {
  return (
    <SprintPlaceholder
      title="Controle de Caixa"
      sprintLabel="Planejado para Sprint 3"
      description="Aqui ficará a abertura de caixa com saldo inicial, movimentações automáticas das vendas, sangria/suprimento/despesas simples, resumo por forma de pagamento (Dinheiro, Crédito, Débito, Pix) e fechamento com histórico completo."
    />
  );
}
