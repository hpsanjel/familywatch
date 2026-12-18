import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getApplicationsReport } from "@/lib/services/reports.service";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "today";
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const deviceId = searchParams.get("deviceId");
    const sortBy = searchParams.get("sortBy") || "duration";
    const page = Number(searchParams.get("page") || 1);
    const limit = Number(searchParams.get("limit") || 25);

    const report = await getApplicationsReport(user._id, user.timezone, {
      range,
      startDate,
      endDate,
      deviceId,
      sortBy,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 25,
    });

    return ok(report);
  } catch (error) {
    return handleApiError(error);
  }
}
