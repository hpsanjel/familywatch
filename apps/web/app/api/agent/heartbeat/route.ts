import { authenticateAgentRequest } from "@/lib/auth";
import { heartbeatSchema } from "@/lib/validators";
import { recordAgentHeartbeat } from "@/lib/services/sync.service";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError, ok } from "@/lib/api-response";

export async function POST(request: Request) {
  try {
    const device = await authenticateAgentRequest(request);
    const limit = checkRateLimit(
      `agent_heartbeat:${device._id.toString()}`,
      60,
      60_000
    );
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Heartbeat rate limit exceeded.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = heartbeatSchema.parse(body);

    const result = await recordAgentHeartbeat(device, parsed);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
