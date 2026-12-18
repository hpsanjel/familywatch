import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { PushSubscriptionModel } from "@/models/PushSubscription";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(6).max(256),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = subscribeSchema.parse(body);
    const userAgent =
      request.headers.get("user-agent")?.slice(0, 280) || "Browser";

    await PushSubscriptionModel.findOneAndUpdate(
      { endpoint: parsed.endpoint },
      {
        $set: {
          ownerId: user._id,
          keys: parsed.keys,
          userAgent,
        },
      },
      { upsert: true, new: true }
    );

    const subscriptionCount = await PushSubscriptionModel.countDocuments({
      ownerId: user._id,
    });

    return ok({ subscribed: true, subscriptionCount }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = unsubscribeSchema.parse(body);

    await PushSubscriptionModel.deleteOne({
      ownerId: user._id,
      endpoint: parsed.endpoint,
    });

    const subscriptionCount = await PushSubscriptionModel.countDocuments({
      ownerId: user._id,
    });

    return ok({ subscribed: false, subscriptionCount });
  } catch (error) {
    return handleApiError(error);
  }
}
