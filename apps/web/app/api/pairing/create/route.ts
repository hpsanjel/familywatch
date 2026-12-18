import { requireAuth } from "@/lib/auth";
import { createPairingSchema } from "@/lib/validators";
import { createPairingCodeForOwner } from "@/lib/services/pairing.service";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const limit = checkRateLimit(
      `pairing_create:${user._id.toString()}`,
      20,
      15 * 60_000
    );
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many pairing codes generated. Please wait before creating another.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = createPairingSchema.parse(body);

    const result = await createPairingCodeForOwner(user._id, {
      deviceName: parsed.deviceName,
      targetDeviceId: parsed.targetDeviceId,
    });

    return ok(result, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
