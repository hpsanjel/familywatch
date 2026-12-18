import { authenticateAgentRequest } from "@/lib/auth";
import { syncIdleSchema } from "@/lib/validators";
import { syncDeviceIdleSessions } from "@/lib/services/sync.service";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const device = await authenticateAgentRequest(request);
    const limit = checkRateLimit(
      `agent_idle:${device._id.toString()}`,
      120,
      60_000
    );
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Idle sync rate limit exceeded.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = syncIdleSchema.parse(body);

    const result = await syncDeviceIdleSessions(device, parsed.sessions);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
