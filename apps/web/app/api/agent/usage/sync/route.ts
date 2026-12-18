import { authenticateAgentRequest } from "@/lib/auth";
import { syncUsageSchema } from "@/lib/validators";
import { syncDeviceUsageSessions } from "@/lib/services/sync.service";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const device = await authenticateAgentRequest(request);
    const limit = checkRateLimit(
      `agent_usage:${device._id.toString()}`,
      120,
      60_000
    );
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Usage sync rate limit exceeded.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = syncUsageSchema.parse(body);

    const result = await syncDeviceUsageSessions(device, parsed.sessions);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
