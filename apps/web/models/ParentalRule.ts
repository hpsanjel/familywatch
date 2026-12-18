import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { AllowedSchedule } from "@familywatch/shared-types";

export interface IParentalRule extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId;
  dailyScreenTimeLimitSeconds: number;
  warningThresholdPercent: number;
  allowedSchedule: AllowedSchedule;
  notificationsEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AllowedScheduleSchema = new Schema<AllowedSchedule>(
  {
    enabled: { type: Boolean, default: false },
    startHour: { type: Number, default: 7, min: 0, max: 23 },
    startMinute: { type: Number, default: 0, min: 0, max: 59 },
    endHour: { type: Number, default: 21, min: 0, max: 23 },
    endMinute: { type: Number, default: 0, min: 0, max: 59 },
    daysOfWeek: {
      type: [Number],
      default: [0, 1, 2, 3, 4, 5, 6],
    },
  },
  { _id: false }
);

const ParentalRuleSchema = new Schema<IParentalRule>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deviceId: {
      type: Schema.Types.ObjectId,
      ref: "Device",
      required: true,
      index: true,
    },
    dailyScreenTimeLimitSeconds: {
      type: Number,
      required: true,
      min: 300, // minimum 5 minutes
      max: 86400,
      default: 7200, // 2 hours
    },
    warningThresholdPercent: {
      type: Number,
      min: 10,
      max: 100,
      default: 80,
    },
    allowedSchedule: {
      type: AllowedScheduleSchema,
      default: () => ({
        enabled: false,
        startHour: 7,
        startMinute: 0,
        endHour: 21,
        endMinute: 0,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      }),
    },
    notificationsEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

ParentalRuleSchema.index({ ownerId: 1, deviceId: 1 }, { unique: true });

export const ParentalRuleModel: Model<IParentalRule> =
  mongoose.models.ParentalRule ||
  mongoose.model<IParentalRule>("ParentalRule", ParentalRuleSchema);
