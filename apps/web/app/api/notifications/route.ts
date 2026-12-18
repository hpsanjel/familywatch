import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { NotificationModel } from "@/models/Notification";

export async function GET() {
  try {
    const user = await requireAuth();
    const notifications = await NotificationModel.find({ ownerId: user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const unreadCount = notifications.filter((n) => !n.read).length;

    return ok({
      unreadCount,
      notifications: notifications.map((n) => ({
        id: n._id.toString(),
        deviceId: n.deviceId ? n.deviceId.toString() : null,
        type: n.type,
        title: n.title,
        message: n.message,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH() {
  try {
    const user = await requireAuth();
    await NotificationModel.updateMany(
      { ownerId: user._id, read: false },
      { $set: { read: true } }
    );
    return ok({ markedAllRead: true });
  } catch (error) {
    return handleApiError(error);
  }
}
