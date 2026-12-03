"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import { parseConsumerSpreadsheetBuffer } from "@/lib/import/consumer-parser";
import { formatBRL } from "@/lib/utils";
import type { ImportResult, ImportRowInput } from "@/types/database";

interface ConsumerImporterProps {
  onImported: () => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
}

const SAMPLE_CSV = [
  "Cód. PDV;Categoria;Nome;Preço Custo;Preço Venda;Medida;Status Venda;Encomenda",
  "501;Pudins de Natal;Pudim Natalino de Nozes 1kg;34,00;89,90;UN;Ativo;Sim",
  "502;Pudins de Natal;Pudim Chocotone 1kg;36,00;94,90;UN;Ativo;Sim",
  "287;Geladão Gourmet;Torta de Limão;5,00;10,00;UN;Pausado;Não",
].join("\n");

export function ConsumerImporter({
  onImported,
  onNotify,
}: ConsumerImporterProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<ImportRowInput[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setResult(null);
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    const parsed = parseConsumerSpreadsheetBuffer(buf);
    setPreviewRows(parsed);
    if (parsed.length === 0) {
      onNotify(
        "Não reconhecemos colunas de produtos na planilha. Use o modelo abaixo ou a exportação do Consumer.",
        "error"
      );
    }
  }

  function handleDownloadSample() {
    const blob = new Blob(["\uFEFF" + SAMPLE_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-produtos-consumer-familia-do-pudim.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleConfirmImport() {
    if (previewRows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: previewRows }),
      });
      const data = (await res.json()) as {
        summary?: ImportResult;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        onNotify(data.error ?? "Erro ao importar produtos.", "error");
        return;
      }
      setResult(data.summary);
      onImported();
      onNotify(
        `Importação concluída: ${data.summary.created} criado(s), ${data.summary.updated} atualizado(s).`
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h2 className="font-display text-2xl font-bold text-brand-deep">
              Importar Planilha do Consumer (.xlsx ou .csv)
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Suba a planilha exportada do sistema atual para cadastrar ou atualizar em lote os produtos com{" "}
              <strong className="text-ink">Código PDV</strong>, Categoria, Custo, Preço de Venda e Status (Ativo/Pausado). Categorias novas são criadas automaticamente.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-semibold text-primary hover:border-primary"
          >
            <Download className="h-4 w-4" />
            Baixar planilha modelo (.csv)
          </button>
        </div>

        <label className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-bg/50 px-6 py-10 text-center transition-colors hover:border-primary">
          <FileSpreadsheet className="h-9 w-9 text-primary" />
          <p className="mt-3 text-sm font-semibold text-ink">
            {fileName
              ? `Arquivo selecionado: ${fileName}`
              : "Clique para escolher a planilha .xlsx, .xls ou .csv"}
          </p>
          <p className="mt-1 text-xs text-muted">
            Colunas reconhecidas: Cód. PDV, Categoria, Nome, Preço Custo, Preço Venda, Medida e Status Venda.
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            className="sr-only"
          />
        </label>
      </div>

      {previewRows.length > 0 && (
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">
                Pré-visualização ({previewRows.length} itens detectados)
              </h3>
              <p className="text-xs text-muted">
                Itens com o mesmo Código PDV ou nome serão atualizados; novos itens serão criados.
              </p>
            </div>
            <button
              type="button"
              disabled={importing}
              onClick={handleConfirmImport}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-deep disabled:opacity-60"
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Confirmar Importação
            </button>
          </div>

          <div className="max-h-72 overflow-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-bg text-muted">
                <tr>
                  <th className="px-3 py-2">Cód. PDV</th>
                  <th className="px-3 py-2">Categoria</th>
                  <th className="px-3 py-2">Produto</th>
                  <th className="px-3 py-2 text-right">Custo</th>
                  <th className="px-3 py-2 text-right">Venda</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {previewRows.slice(0, 50).map((row, idx) => (
                  <tr key={`${row.name}-${idx}`}>
                    <td className="px-3 py-2 font-mono">
                      {row.pdv_code || "—"}
                    </td>
                    <td className="px-3 py-2 text-muted">{row.category_name}</td>
                    <td className="px-3 py-2 font-medium text-ink">
                      {row.name}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-muted">
                      {formatBRL(row.cost_price ?? 0)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-brand-deep">
                      {formatBRL(row.sale_price)}
                    </td>
                    <td className="px-3 py-2">
                      {row.is_active ? "Ativo" : "Pausado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result && (
        <div className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm text-ink">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <div>
            <p className="font-semibold text-success">Importação finalizada</p>
            <p className="mt-0.5 text-xs text-ink">
              Criados: <strong>{result.created}</strong> · Atualizados:{" "}
              <strong>{result.updated}</strong> · Categorias novas:{" "}
              <strong>{result.categoriesCreated}</strong> · Ignorados:{" "}
              <strong>{result.skipped}</strong>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
