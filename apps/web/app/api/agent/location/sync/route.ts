import { authenticateAgentRequest } from "@/lib/auth";
import { syncLocationSchema } from "@/lib/validators";
import { syncDeviceLocationPings } from "@/lib/services/location.service";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const device = await authenticateAgentRequest(request);
    const limit = checkRateLimit(
      `agent_location:${device._id.toString()}`,
      120,
      60_000
    );
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Location sync rate limit exceeded.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = syncLocationSchema.parse(body);

    const result = await syncDeviceLocationPings(device, parsed.pings);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
