import mongoose from "mongoose";
import { sendNotification, setVapidDetails } from "web-push";
import { loadMonorepoEnv } from "@/lib/load-env";
import { PushSubscriptionModel } from "@/models/PushSubscription";

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export function getVapidConfig() {
  loadMonorepoEnv();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@familywatch.app";

  const configured = Boolean(publicKey && privateKey);
  return { configured, publicKey, privateKey, subject };
}

export async function sendPushToOwner(
  ownerId: mongoose.Types.ObjectId,
  payload: PushNotificationPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  const { configured, publicKey, privateKey, subject } = getVapidConfig();
  if (!configured) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const subscriptions = await PushSubscriptionModel.find({ ownerId }).lean();
  if (subscriptions.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  setVapidDetails(subject, publicKey, privateKey);

  const jsonPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/dashboard",
    tag: payload.tag || "familywatch-alert",
  });

  let sent = 0;
  let failed = 0;
  let removed = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          jsonPayload
        );
        sent++;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await PushSubscriptionModel.deleteOne({ _id: sub._id });
          removed++;
        } else {
          failed++;
        }
      }
    })
  );

  return { sent, failed, removed };
}
