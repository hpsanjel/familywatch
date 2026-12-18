import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IAppUsage extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId;
  eventId: string;
  appName: string;
  processName: string;
  executableName: string;
  pageTitle?: string | null;
  startedAt: Date;
  endedAt: Date;
  durationSeconds: number;
  date: string; // YYYY-MM-DD (UTC)
  createdAt: Date;
}

const AppUsageSchema = new Schema<IAppUsage>(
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
    eventId: { type: String, required: true, trim: true, maxlength: 128 },
    appName: { type: String, required: true, trim: true, maxlength: 150 },
    processName: { type: String, required: true, trim: true, maxlength: 150 },
    executableName: { type: String, required: true, trim: true, maxlength: 200 },
    pageTitle: { type: String, default: null, trim: true, maxlength: 240 },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    durationSeconds: { type: Number, required: true, min: 1, max: 86400 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AppUsageSchema.index({ deviceId: 1, eventId: 1 }, { unique: true });
AppUsageSchema.index({ ownerId: 1, startedAt: -1 });
AppUsageSchema.index({ ownerId: 1, deviceId: 1, startedAt: -1 });
AppUsageSchema.index({ ownerId: 1, date: 1 });

export const AppUsageModel: Model<IAppUsage> =
  mongoose.models.AppUsage ||
  mongoose.model<IAppUsage>("AppUsage", AppUsageSchema);
