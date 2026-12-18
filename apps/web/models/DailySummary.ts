import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IAppBreakdownEntry {
  appName: string;
  processName: string;
  executableName: string;
  durationSeconds: number;
}

export interface IDailySummary extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD (UTC)
  totalActiveSeconds: number;
  totalIdleSeconds: number;
  applicationBreakdown: IAppBreakdownEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const BreakdownEntrySchema = new Schema<IAppBreakdownEntry>(
  {
    appName: { type: String, required: true },
    processName: { type: String, required: true },
    executableName: { type: String, required: true },
    durationSeconds: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const DailySummarySchema = new Schema<IDailySummary>(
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
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    totalActiveSeconds: { type: Number, default: 0, min: 0 },
    totalIdleSeconds: { type: Number, default: 0, min: 0 },
    applicationBreakdown: { type: [BreakdownEntrySchema], default: [] },
  },
  { timestamps: true }
);

DailySummarySchema.index(
  { ownerId: 1, deviceId: 1, date: 1 },
  { unique: true }
);

export const DailySummaryModel: Model<IDailySummary> =
  mongoose.models.DailySummary ||
  mongoose.model<IDailySummary>("DailySummary", DailySummarySchema);
