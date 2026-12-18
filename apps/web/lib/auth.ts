import { cookies } from "next/headers";
import { connectToDatabase } from "./db";
import { sha256 } from "./crypto";
import { HttpError } from "./api-response";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  verifySessionToken,
  type SessionPayload,
} from "./session-token";
import { UserModel, type IUser } from "@/models/User";
import { DeviceModel, type IDevice } from "@/models/Device";

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<IUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload: SessionPayload | null = await verifySessionToken(token);
  if (!payload) return null;

  await connectToDatabase();
  const user = await UserModel.findById(payload.userId).select("-passwordHash");
  return user;
}

export async function requireAuth(): Promise<IUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new HttpError(401, "UNAUTHORIZED", "Authentication required.");
  }
  return user;
}

export async function authenticateAgentRequest(
  request: Request
): Promise<IDevice> {
  const authHeader = request.headers.get("authorization");
  const fallbackToken = request.headers.get("x-device-token");

  let rawToken = "";
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    rawToken = authHeader.slice(7).trim();
  } else if (fallbackToken) {
    rawToken = fallbackToken.trim();
  }

  if (!rawToken) {
    throw new HttpError(
      401,
      "MISSING_DEVICE_TOKEN",
      "Device authorization bearer token is required."
    );
  }

  if (rawToken.length < 16) {
    throw new HttpError(
      401,
      "INVALID_DEVICE_TOKEN",
      "Invalid device authorization token."
    );
  }

  const tokenHash = sha256(rawToken);
  await connectToDatabase();
  const device = await DeviceModel.findOne({ deviceTokenHash: tokenHash });

  if (!device) {
    throw new HttpError(
      401,
      "INVALID_DEVICE_TOKEN",
      "Device credential is invalid."
    );
  }

  if (device.status === "revoked") {
    throw new HttpError(
      403,
      "DEVICE_REVOKED",
      "This device has been revoked by the parent account."
    );
  }

  return device;
}
