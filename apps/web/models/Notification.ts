import mongoose, { Schema, type Document, type Model } from "mongoose";

export type NotificationType =
  | "screen_time_warning"
  | "screen_time_limit"
  | "outside_schedule"
  | "device_paired"
  | "device_revoked";

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId | null;
  type: NotificationType;
  title: string;
  message: string;
  dateKey: string; // e.g. YYYY-MM-DD or eventId to prevent duplicate daily alerts
  read: boolean;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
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
      default: null,
    },
    type: {
      type: String,
      required: true,
      enum: [
        "screen_time_warning",
        "screen_time_limit",
        "outside_schedule",
        "device_paired",
        "device_revoked",
      ],
    },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, required: true, maxlength: 500 },
    dateKey: { type: String, required: true, maxlength: 80 },
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

NotificationSchema.index(
  { ownerId: 1, deviceId: 1, type: 1, dateKey: 1 },
  { unique: true }
);
NotificationSchema.index({ ownerId: 1, createdAt: -1 });

export const NotificationModel: Model<INotification> =
  mongoose.models.Notification ||
  mongoose.model<INotification>("Notification", NotificationSchema);
