import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getFamilyLocations } from "@/lib/services/location.service";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const deviceId = searchParams.get("deviceId");

    const result = await getFamilyLocations(user._id, deviceId);
    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
