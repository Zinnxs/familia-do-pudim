import { NextResponse } from "next/server";
import { signOutOperator } from "@/lib/auth/session";
import { handleApiError } from "@/lib/api-helpers";

export async function POST() {
  try {
    await signOutOperator();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
