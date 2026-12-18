import { requireAuth, setSessionCookie } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { createSessionToken } from "@/lib/session-token";
import { profileUpdateSchema } from "@/lib/validators";
import { handleApiError, HttpError, ok } from "@/lib/api-response";
import { UserModel } from "@/models/User";

export async function PATCH(request: Request) {
  try {
    const sessionUser = await requireAuth();
    const body = await request.json();
    const parsed = profileUpdateSchema.parse(body);

    const user = await UserModel.findById(sessionUser._id);
    if (!user) {
      throw new HttpError(404, "USER_NOT_FOUND", "User account not found.");
    }

    if (parsed.name !== undefined) {
      user.name = parsed.name;
    }
    if (parsed.timezone !== undefined) {
      user.timezone = parsed.timezone;
    }
    if (parsed.newPassword && parsed.currentPassword) {
      if (user.isDemo) {
        throw new HttpError(
          403,
          "DEMO_RESTRICTED",
          "Demo account password cannot be changed."
        );
      }
      const valid = await verifyPassword(
        parsed.currentPassword,
        user.passwordHash
      );
      if (!valid) {
        throw new HttpError(
          400,
          "INVALID_PASSWORD",
          "Current password is incorrect."
        );
      }
      user.passwordHash = await hashPassword(parsed.newPassword);
    }

    await user.save();

    const token = await createSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
      isDemo: user.isDemo,
    });
    await setSessionCookie(token);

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
