import mongoose from "mongoose";
import { requireAuth } from "@/lib/auth";
import { updateRuleSchema } from "@/lib/validators";
import { handleApiError, HttpError, ok } from "@/lib/api-response";
import { AuditEventModel } from "@/models/AuditEvent";
import { ParentalRuleModel } from "@/models/ParentalRule";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "INVALID_ID", "Invalid rule ID.");
    }

    const body = await request.json();
    const parsed = updateRuleSchema.parse(body);

    const rule = await ParentalRuleModel.findOne({
      _id: id,
      ownerId: user._id,
    });
    if (!rule) {
      throw new HttpError(404, "RULE_NOT_FOUND", "Parental rule not found.");
    }

    if (parsed.dailyScreenTimeLimitSeconds !== undefined) {
      rule.dailyScreenTimeLimitSeconds = parsed.dailyScreenTimeLimitSeconds;
    }
    if (parsed.warningThresholdPercent !== undefined) {
      rule.warningThresholdPercent = parsed.warningThresholdPercent;
    }
    if (parsed.allowedSchedule !== undefined) {
      rule.allowedSchedule = parsed.allowedSchedule;
    }
    if (parsed.notificationsEnabled !== undefined) {
      rule.notificationsEnabled = parsed.notificationsEnabled;
    }

    await rule.save();

    await AuditEventModel.create({
      ownerId: user._id,
      deviceId: rule.deviceId,
      action: "rule_updated",
      summary: `Updated screen-time rule (${Math.round(rule.dailyScreenTimeLimitSeconds / 60)}m/day).`,
    });

    return ok({
      rule: {
        id: rule._id.toString(),
        deviceId: rule.deviceId.toString(),
        dailyScreenTimeLimitSeconds: rule.dailyScreenTimeLimitSeconds,
        warningThresholdPercent: rule.warningThresholdPercent,
        allowedSchedule: rule.allowedSchedule,
        notificationsEnabled: rule.notificationsEnabled,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
