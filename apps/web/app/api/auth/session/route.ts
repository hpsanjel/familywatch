import { getSessionUser } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-response";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return ok({ authenticated: false, user: null });
    }

    return ok({
      authenticated: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        timezone: user.timezone,
        isDemo: user.isDemo,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
