import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { AuditEventModel } from "@/models/AuditEvent";

export async function GET() {
  try {
    const user = await requireAuth();
    const events = await AuditEventModel.find({ ownerId: user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return ok({
      events: events.map((e) => ({
        id: e._id.toString(),
        deviceId: e.deviceId ? e.deviceId.toString() : null,
        action: e.action,
        summary: e.summary,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
