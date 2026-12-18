import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IPairingCode extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  targetDeviceId: mongoose.Types.ObjectId | null;
  deviceName: string | null;
  codeHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

const PairingCodeSchema = new Schema<IPairingCode>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    targetDeviceId: {
      type: Schema.Types.ObjectId,
      ref: "Device",
      default: null,
    },
    deviceName: { type: String, default: null, trim: true, maxlength: 100 },
    codeHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const PairingCodeModel: Model<IPairingCode> =
  mongoose.models.PairingCode ||
  mongoose.model<IPairingCode>("PairingCode", PairingCodeSchema);
