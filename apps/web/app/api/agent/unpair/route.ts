import { authenticateAgentRequest } from "@/lib/auth";
import { generateSecureToken, sha256 } from "@/lib/crypto";
import { handleApiError, ok } from "@/lib/api-response";
import { AuditEventModel } from "@/models/AuditEvent";
import { NotificationModel } from "@/models/Notification";

export async function POST(request: Request) {
  try {
    const device = await authenticateAgentRequest(request);
    const now = new Date();

    device.status = "revoked";
    device.revokedAt = now;
    device.deviceTokenHash = sha256(
      `unpaired:${device._id.toString()}:${generateSecureToken(16)}`
    );
    await device.save();

    await AuditEventModel.create({
      ownerId: device.ownerId,
      deviceId: device._id,
      action: "device_unpaired_by_agent",
      summary: `Device "${device.deviceName}" was unpaired from the Windows Agent UI.`,
    });

    await NotificationModel.findOneAndUpdate(
      {
        ownerId: device.ownerId,
        deviceId: device._id,
        type: "device_revoked",
        dateKey: `${device._id.toString()}:${now.toISOString().slice(0, 16)}`,
      },
      {
        $setOnInsert: {
          title: "Device Unpaired",
          message: `"${device.deviceName}" was unpaired directly from the Windows Agent.`,
          read: false,
        },
      },
      { upsert: true }
    );

    return ok({ unpaired: true });
  } catch (error) {
    return handleApiError(error);
  }
}
