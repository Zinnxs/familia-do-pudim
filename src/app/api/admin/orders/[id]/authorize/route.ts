import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { authorizeScheduledOrder } from "@/lib/data/repository";
import { handleApiError } from "@/lib/api-helpers";

const authorizeSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(300).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const operator = await requireStaff();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = authorizeSchema.parse(body);
    const result = await authorizeScheduledOrder(operator, id, parsed);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
