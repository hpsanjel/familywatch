import { connectToDatabase } from "@/lib/db";
import { verifyPassword } from "@/lib/crypto";
import { createSessionToken } from "@/lib/session-token";
import { setSessionCookie } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { apiError, handleApiError, HttpError, ok } from "@/lib/api-response";
import { UserModel } from "@/models/User";
import { AuditEventModel } from "@/models/AuditEvent";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`login:${ip}`, 15, 15 * 60_000);
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many login attempts. Please try again in a few minutes.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.parse(body);

    await connectToDatabase();
    const email = parsed.email.toLowerCase();
    const user = await UserModel.findOne({ email });

    if (!user) {
      throw new HttpError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      await AuditEventModel.create({
        ownerId: user._id,
        action: "login_failed",
        summary: "Failed login attempt with incorrect password.",
      });
      throw new HttpError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const token = await createSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      isDemo: user.isDemo,
    });
    await setSessionCookie(token);

    await AuditEventModel.create({
      ownerId: user._id,
      action: "login_success",
      summary: "Parent signed in to dashboard.",
    });

    return ok({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        timezone: user.timezone,
        isDemo: user.isDemo,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
