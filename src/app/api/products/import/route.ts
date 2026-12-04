import { NextResponse } from "next/server";
import { z } from "zod";
import { importProductsBulk } from "@/lib/data/repository";
import { parseConsumerSpreadsheetBuffer } from "@/lib/import/consumer-parser";
import { requireAdmin } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

const importRowSchema = z.object({
  pdv_code: z.string().optional(),
  category_name: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  unit: z.enum(["UN", "KG", "L"]).optional(),
  cost_price: z.number().min(0).optional(),
  sale_price: z.number().min(0),
  is_active: z.boolean().optional(),
  allow_scheduling: z.boolean().optional(),
  ncm: z.string().optional(),
  cfop: z.string().optional(),
  csosn: z.string().optional(),
});

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;

const importJsonSchema = z.object({
  rows: z
    .array(importRowSchema)
    .min(1, "Nenhum produto encontrado para importar.")
    .max(MAX_IMPORT_ROWS, `Limite máximo de ${MAX_IMPORT_ROWS} linhas por importação.`),
});

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Envie um arquivo .xlsx, .xls ou .csv válido." },
          { status: 400 }
        );
      }
      if (file.size > MAX_IMPORT_BYTES) {
        return NextResponse.json(
          { error: "Arquivo excede o limite máximo de 5 MB." },
          { status: 413 }
        );
      }
      const buffer = await file.arrayBuffer();
      const rows = parseConsumerSpreadsheetBuffer(buffer);
      if (rows.length === 0) {
        return NextResponse.json(
          {
            error:
              "Nenhuma linha de produto reconhecida na planilha. Verifique as colunas Nome, Categoria e Preço Venda.",
          },
          { status: 400 }
        );
      }
      if (rows.length > MAX_IMPORT_ROWS) {
        return NextResponse.json(
          {
            error: `A planilha possui ${rows.length} itens. O limite por importação é de ${MAX_IMPORT_ROWS} linhas.`,
          },
          { status: 400 }
        );
      }
      const summary = await importProductsBulk(rows);
      return NextResponse.json({ summary });
    }

    const body = await request.json();
    const { rows } = importJsonSchema.parse(body);
    const summary = await importProductsBulk(rows);
    return NextResponse.json({ summary });
  } catch (err) {
    return handleApiError(err);
  }
}
