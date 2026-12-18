import { HttpError } from "./api-response";

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new HttpError(
      503,
      "DATABASE_NOT_CONFIGURED",
      "MONGODB_URI is not configured. Add it to .env.local (root or apps/web/.env.local) and restart the server."
    );
  }
  return uri;
}

export function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new HttpError(
      500,
      "AUTH_NOT_CONFIGURED",
      "AUTH_SECRET is missing or too short (minimum 16 characters, 32+ recommended)."
    );
  }
  return new TextEncoder().encode(secret);
}

export function getAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}
