import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { getVapidConfig } from "@/lib/services/push.service";
import { PushSubscriptionModel } from "@/models/PushSubscription";

export async function GET() {
  try {
    const user = await requireAuth();
    const { configured, publicKey } = getVapidConfig();
    const subscriptionCount = await PushSubscriptionModel.countDocuments({
      ownerId: user._id,
    });

    return ok({
      configured,
      publicKey: configured ? publicKey : null,
      subscriptionCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
