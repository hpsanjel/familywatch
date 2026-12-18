import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getDailyReport } from "@/lib/services/reports.service";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const deviceId = searchParams.get("deviceId");

    const report = await getDailyReport(user._id, user.timezone, {
      date,
      deviceId,
    });

    return ok(report);
  } catch (error) {
    return handleApiError(error);
  }
}
