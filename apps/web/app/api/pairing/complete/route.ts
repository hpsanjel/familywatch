import { connectToDatabase } from "@/lib/db";
import { completePairingSchema } from "@/lib/validators";
import { completeDevicePairing } from "@/lib/services/pairing.service";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`pairing_complete:${ip}`, 20, 15 * 60_000);
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many pairing attempts. Please try again later.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    await connectToDatabase();
    const body = await request.json();
    const parsed = completePairingSchema.parse(body);

    const result = await completeDevicePairing(parsed);
    return ok(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
