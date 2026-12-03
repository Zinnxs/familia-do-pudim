import { redirect } from "next/navigation";
import { getCurrentOperator } from "@/lib/auth/session";
import { SprintPlaceholder } from "@/components/admin/SprintPlaceholder";

export default async function ConfiguracoesPage() {
  const op = await getCurrentOperator();
  if (op?.role !== "admin") redirect("/admin/cardapio");

  return (
    <SprintPlaceholder
      title="Configurações da Loja, Frete, Pix & NFC-e"
      sprintLabel="Planejado para Sprint 2 & 4 · Acesso Admin"
      description="Aqui ficarão os dados fiscais (CNPJ, IE, Certificado A1, CSC SEFAZ-RJ), faixas de frete por km + bairros reserva, chave Pix copia-e-cola, gestão de operadores e teste de impressão térmica 80mm."
    />
  );
}
