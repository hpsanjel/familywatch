import { connectToDatabase } from "@/lib/db";
import { isCloudinaryConfigured } from "@/lib/cloudinary";
import { ok } from "@/lib/api-response";

export async function GET() {
  try {
    await connectToDatabase();
    return ok({
      status: "healthy",
      database: "connected",
      cloudinaryConfigured: isCloudinaryConfigured(),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return ok(
      {
        status: "degraded",
        database: "disconnected",
        error: error instanceof Error ? error.message : "Unknown DB error",
        timestamp: new Date().toISOString(),
      },
      503
    );
  }
}
