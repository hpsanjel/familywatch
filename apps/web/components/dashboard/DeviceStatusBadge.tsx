import type { DeviceStatus } from "@familywatch/shared-types";
import { Badge } from "@/components/ui/badge";

export function DeviceStatusBadge({ status }: { status: DeviceStatus }) {
  if (status === "online") {
    return (
      <Badge variant="success">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Online
      </Badge>
    );
  }
  if (status === "paused") {
    return (
      <Badge variant="warning">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Paused
      </Badge>
    );
  }
  if (status === "revoked") {
    return (
      <Badge variant="destructive">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Revoked
      </Badge>
    );
  }
  return (
    <Badge variant="secondary">
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
      Offline
    </Badge>
  );
}
