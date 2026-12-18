import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getRangeReport } from "@/lib/services/reports.service";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "7d";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const deviceId = searchParams.get("deviceId");

    const report = await getRangeReport(user._id, user.timezone, {
      range,
      startDate,
      endDate,
      deviceId,
    });

    return ok(report);
  } catch (error) {
    return handleApiError(error);
  }
}
