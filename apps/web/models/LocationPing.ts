import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ILocationPing extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId;
  eventId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  batteryPercent: number | null;
  provider: "gps" | "network" | "windows";
  recordedAt: Date;
  createdAt: Date;
}

const LocationPingSchema = new Schema<ILocationPing>(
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
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    accuracyMeters: { type: Number, default: null, min: 0 },
    batteryPercent: { type: Number, default: null, min: 0, max: 100 },
    provider: {
      type: String,
      enum: ["gps", "network", "windows"],
      default: "gps",
    },
    recordedAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

LocationPingSchema.index({ deviceId: 1, eventId: 1 }, { unique: true });
LocationPingSchema.index({ ownerId: 1, deviceId: 1, recordedAt: -1 });

export const LocationPingModel: Model<ILocationPing> =
  mongoose.models.LocationPing ||
  mongoose.model<ILocationPing>("LocationPing", LocationPingSchema);
