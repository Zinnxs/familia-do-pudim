import { redirect } from "next/navigation";

// Rota "/" reservada para o Site Oficial / Link Hub da Fase 2.
// Na Fase 1, direciona visitantes diretamente para o Catálogo Online Público.
export default function HomePage() {
  redirect("/cardapio");
}
