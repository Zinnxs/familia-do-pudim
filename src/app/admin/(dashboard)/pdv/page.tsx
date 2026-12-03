import { SprintPlaceholder } from "@/components/admin/SprintPlaceholder";

export default function PdvPage() {
  return (
    <SprintPlaceholder
      title="PDV / Caixa Rápido"
      sprintLabel="Planejado para Sprint 3"
      description="Aqui ficará a grade visual de produtos com busca instantânea por Código PDV (atalhos F2 e ESC), lançamento sem obrigar vínculo de cliente, observações, seleção de pagamento com cálculo de troco, toggle Emitir NFC-e e impressão térmica 80mm."
    />
  );
}
