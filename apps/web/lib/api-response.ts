import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiError(
  status: number,
  code: string,
  message: string,
  headers?: HeadersInit
) {
  return NextResponse.json(
    { ok: false, error: { code, message } },
    { status, headers }
  );
}

export function handleApiError(error: unknown) {
  if (error instanceof HttpError) {
    return apiError(error.status, error.code, error.message);
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const detail = firstIssue
      ? `${firstIssue.path.join(".") || "input"}: ${firstIssue.message}`
      : "Invalid request payload";
    return apiError(400, "VALIDATION_ERROR", detail);
  }

  console.error("[FamilyWatch API Error]", {
    message: error instanceof Error ? error.message : "Unknown error",
  });

  return apiError(500, "INTERNAL_ERROR", "An unexpected server error occurred.");
}
