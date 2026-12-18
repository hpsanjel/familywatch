import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { DeviceStatus } from "@familywatch/shared-types";

export interface ILastLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  batteryPercent: number | null;
  provider: "gps" | "network" | "windows";
  recordedAt: Date;
}

export interface IDevice extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceName: string;
  deviceTokenHash: string;
  operatingSystem: string;
  agentVersion: string;
  lastSeen: Date | null;
  status: DeviceStatus;
  monitoringPaused: boolean;
  revokedAt: Date | null;
  lastLocation?: ILastLocation | null;
  createdAt: Date;
  updatedAt: Date;
}

const DeviceSchema = new Schema<IDevice>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    deviceName: { type: String, required: true, trim: true, maxlength: 100 },
    deviceTokenHash: { type: String, required: true, unique: true },
    operatingSystem: {
      type: String,
      default: "Windows",
      trim: true,
      maxlength: 120,
    },
    agentVersion: {
      type: String,
      default: "1.0.0",
      trim: true,
      maxlength: 40,
    },
    lastSeen: { type: Date, default: null },
    status: {
      type: String,
      enum: ["online", "offline", "paused", "revoked"],
      default: "offline",
    },
    monitoringPaused: { type: Boolean, default: false },
    revokedAt: { type: Date, default: null },
    lastLocation: {
      type: new Schema<ILastLocation>(
        {
          latitude: { type: Number, required: true },
          longitude: { type: Number, required: true },
          accuracyMeters: { type: Number, default: null },
          batteryPercent: { type: Number, default: null },
          provider: {
            type: String,
            enum: ["gps", "network", "windows"],
            default: "gps",
          },
          recordedAt: { type: Date, required: true },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { timestamps: true }
);

DeviceSchema.index({ ownerId: 1, createdAt: -1 });

export const DeviceModel: Model<IDevice> =
  mongoose.models.Device || mongoose.model<IDevice>("Device", DeviceSchema);
