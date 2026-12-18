import { requireAuth } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";
import { computeLiveDeviceStatus } from "@/lib/services/reports.service";
import { DeviceModel } from "@/models/Device";
import { ParentalRuleModel } from "@/models/ParentalRule";

export async function GET() {
  try {
    const user = await requireAuth();
    const [devices, rules] = await Promise.all([
      DeviceModel.find({ ownerId: user._id }).sort({ createdAt: -1 }).lean(),
      ParentalRuleModel.find({ ownerId: user._id }).lean(),
    ]);

    const ruleMap = new Map(rules.map((r) => [r.deviceId.toString(), r]));

    const serialized = devices.map((d) => {
      const rule = ruleMap.get(d._id.toString());
      return {
        id: d._id.toString(),
        deviceName: d.deviceName,
        operatingSystem: d.operatingSystem,
        agentVersion: d.agentVersion,
        lastSeen: d.lastSeen ? d.lastSeen.toISOString() : null,
        status: computeLiveDeviceStatus(d),
        monitoringPaused: d.monitoringPaused,
        revokedAt: d.revokedAt ? d.revokedAt.toISOString() : null,
        createdAt: d.createdAt.toISOString(),
        hasRule: Boolean(rule),
        dailyScreenTimeLimitSeconds: rule?.dailyScreenTimeLimitSeconds ?? null,
      };
    });

    return ok({ devices: serialized });
  } catch (error) {
    return handleApiError(error);
  }
}
