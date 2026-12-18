import { connectToDatabase } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { createSessionToken } from "@/lib/session-token";
import { setSessionCookie } from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { apiError, handleApiError, HttpError, ok } from "@/lib/api-response";
import { UserModel } from "@/models/User";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = checkRateLimit(`register:${ip}`, 10, 15 * 60_000);
    if (!limit.allowed) {
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many registration attempts. Please try again later.",
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const body = await request.json();
    const parsed = registerSchema.parse(body);

    await connectToDatabase();
    const email = parsed.email.toLowerCase();
    const existing = await UserModel.findOne({ email });
    if (existing) {
      throw new HttpError(
        409,
        "EMAIL_IN_USE",
        "An account with this email already exists."
      );
    }

    const passwordHash = await hashPassword(parsed.password);
    const user = await UserModel.create({
      name: parsed.name,
      email,
      passwordHash,
      timezone: parsed.timezone,
      isDemo: false,
    });

    const token = await createSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      isDemo: false,
    });
    await setSessionCookie(token);

    return ok(
      {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          timezone: user.timezone,
          isDemo: user.isDemo,
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
