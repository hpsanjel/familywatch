import { requireAuth } from "@/lib/auth";
import { handleApiError, HttpError, ok } from "@/lib/api-response";
import {
  getVapidConfig,
  sendPushToOwner,
} from "@/lib/services/push.service";

export async function POST() {
  try {
    const user = await requireAuth();
    const { configured } = getVapidConfig();
    if (!configured) {
      throw new HttpError(
        400,
        "VAPID_NOT_CONFIGURED",
        "VAPID keys are not configured. Run npm --workspace=apps/web run vapid:generate and add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to .env.local."
      );
    }

    const result = await sendPushToOwner(user._id, {
      title: "FamilyWatch Test Alert",
      body: "Free Web Push notifications are working on this device.",
      url: "/dashboard",
      tag: "familywatch-test",
    });

    return ok(result);
  } catch (error) {
    return handleApiError(error);
  }
}
