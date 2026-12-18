import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IIdleSession extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: mongoose.Types.ObjectId;
  deviceId: mongoose.Types.ObjectId;
  eventId: string;
  startedAt: Date;
  endedAt: Date;
  durationSeconds: number;
  createdAt: Date;
}

const IdleSessionSchema = new Schema<IIdleSession>(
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
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    durationSeconds: { type: Number, required: true, min: 1, max: 86400 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

IdleSessionSchema.index({ deviceId: 1, eventId: 1 }, { unique: true });
IdleSessionSchema.index({ ownerId: 1, deviceId: 1, startedAt: -1 });

export const IdleSessionModel: Model<IIdleSession> =
  mongoose.models.IdleSession ||
  mongoose.model<IIdleSession>("IdleSession", IdleSessionSchema);
