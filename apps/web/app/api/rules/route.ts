import { requireAuth } from "@/lib/auth";
import { createRuleSchema } from "@/lib/validators";
import { handleApiError, HttpError, ok } from "@/lib/api-response";
import { AuditEventModel } from "@/models/AuditEvent";
import { DeviceModel } from "@/models/Device";
import { ParentalRuleModel } from "@/models/ParentalRule";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(request.url);
    const deviceId = searchParams.get("deviceId");

    const filter: Record<string, unknown> = { ownerId: user._id };
    if (deviceId) {
      filter.deviceId = deviceId;
    }

    const [rules, devices] = await Promise.all([
      ParentalRuleModel.find(filter).sort({ createdAt: -1 }).lean(),
      DeviceModel.find({ ownerId: user._id }).select("deviceName status").lean(),
    ]);

    const deviceMap = new Map(
      devices.map((d) => [d._id.toString(), d])
    );

    return ok({
      rules: rules.map((r) => ({
        id: r._id.toString(),
        deviceId: r.deviceId.toString(),
        deviceName:
          deviceMap.get(r.deviceId.toString())?.deviceName || "Windows PC",
        dailyScreenTimeLimitSeconds: r.dailyScreenTimeLimitSeconds,
        warningThresholdPercent: r.warningThresholdPercent,
        allowedSchedule: r.allowedSchedule,
        notificationsEnabled: r.notificationsEnabled,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createRuleSchema.parse(body);

    const device = await DeviceModel.findOne({
      _id: parsed.deviceId,
      ownerId: user._id,
    });
    if (!device) {
      throw new HttpError(404, "DEVICE_NOT_FOUND", "Device not found.");
    }

    const rule = await ParentalRuleModel.findOneAndUpdate(
      { ownerId: user._id, deviceId: device._id },
      {
        $set: {
          dailyScreenTimeLimitSeconds: parsed.dailyScreenTimeLimitSeconds,
          warningThresholdPercent: parsed.warningThresholdPercent,
          allowedSchedule: parsed.allowedSchedule ?? {
            enabled: false,
            startHour: 7,
            startMinute: 0,
            endHour: 21,
            endMinute: 0,
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          },
          notificationsEnabled: parsed.notificationsEnabled,
        },
      },
      { new: true, upsert: true }
    );

    await AuditEventModel.create({
      ownerId: user._id,
      deviceId: device._id,
      action: "rule_updated",
      summary: `Configured screen-time limit (${Math.round(parsed.dailyScreenTimeLimitSeconds / 60)}m/day) for "${device.deviceName}".`,
    });

    return ok(
      {
        rule: {
          id: rule._id.toString(),
          deviceId: rule.deviceId.toString(),
          deviceName: device.deviceName,
          dailyScreenTimeLimitSeconds: rule.dailyScreenTimeLimitSeconds,
          warningThresholdPercent: rule.warningThresholdPercent,
          allowedSchedule: rule.allowedSchedule,
          notificationsEnabled: rule.notificationsEnabled,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
