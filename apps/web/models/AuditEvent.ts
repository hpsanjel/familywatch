import mongoose, { Schema, type Document, type Model } from "mongoose";

export type AuditAction =
  | "pairing_created"
  | "device_paired"
  | "device_revoked"
  | "device_reregistered"
  | "device_unpaired_by_agent"
  | "rule_updated"
  | "login_success"
  | "login_failed";

export interface IAuditEvent extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId | null;
  action: AuditAction;
  summary: string;
  createdAt: Date;
}

const AuditEventSchema = new Schema<IAuditEvent>(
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
    action: {
      type: String,
      required: true,
      enum: [
        "pairing_created",
        "device_paired",
        "device_revoked",
        "device_reregistered",
        "device_unpaired_by_agent",
        "rule_updated",
        "login_success",
        "login_failed",
      ],
    },
    summary: { type: String, required: true, maxlength: 400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditEventSchema.index({ ownerId: 1, createdAt: -1 });

export const AuditEventModel: Model<IAuditEvent> =
  mongoose.models.AuditEvent ||
  mongoose.model<IAuditEvent>("AuditEvent", AuditEventSchema);
