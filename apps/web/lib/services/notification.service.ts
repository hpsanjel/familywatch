import mongoose from "mongoose";
import {
  NotificationModel,
  type NotificationType,
} from "@/models/Notification";
import { sendPushToOwner } from "@/lib/services/push.service";

export async function createNotificationAndPush(params: {
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId | null;
  type: NotificationType;
  dateKey: string;
  title: string;
  message: string;
  url?: string;
}): Promise<{ created: boolean }> {
  const result = await NotificationModel.findOneAndUpdate(
    {
      ownerId: params.ownerId,
      deviceId: params.deviceId,
      type: params.type,
      dateKey: params.dateKey,
    },
    {
      $setOnInsert: {
        title: params.title,
        message: params.message,
        read: false,
      },
    },
    { upsert: true, includeResultMetadata: true }
  );

  const created = Boolean(result.lastErrorObject?.upserted);
  if (created) {
    // Best-effort push delivery; never fail telemetry sync if push delivery fails
    await sendPushToOwner(params.ownerId, {
      title: params.title,
      body: params.message,
      url: params.url || "/dashboard",
      tag: `${params.type}-${params.dateKey}`,
    }).catch(() => {});
  }

  return { created };
}
