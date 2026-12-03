import Link from "next/link";
import { ArrowLeft, Hammer } from "lucide-react";

interface SprintPlaceholderProps {
  title: string;
  sprintLabel: string;
  description: string;
}

export function SprintPlaceholder({
  title,
  sprintLabel,
  description,
}: SprintPlaceholderProps) {
  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-surface p-8">
      <div className="inline-flex items-center gap-2 rounded-full bg-bg px-3 py-1 text-xs font-semibold text-primary">
        <Hammer className="h-3.5 w-3.5" />
        {sprintLabel}
      </div>
      <h1 className="mt-4 font-display text-3xl font-bold text-brand-deep">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p>
      <div className="mt-6">
        <Link
          href="/admin/cardapio"
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para Gestão do Cardápio
        </Link>
      </div>
    </div>
  );
}
