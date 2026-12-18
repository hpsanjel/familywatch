"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api-client";

export function AddDeviceDialog({
  onCodeGenerated,
}: {
  onCodeGenerated: (data: {
    code: string;
    formattedCode: string;
    expiresAt: string;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<{
        code: string;
        formattedCode: string;
        expiresAt: string;
      }>("/api/pairing/create", {
        method: "POST",
        body: JSON.stringify({
          deviceName: deviceName.trim() || undefined,
        }),
      });
      setOpen(false);
      setDeviceName("");
      onCodeGenerated(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create pairing code."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Add Device
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Register a Windows Device</DialogTitle>
          <DialogDescription>
            Assign a friendly name and generate a single-use pairing code for
            the Windows Agent.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="device-name">Friendly Device Name</Label>
            <Input
              id="device-name"
              placeholder="e.g., Alex's Study Laptop"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Generating..." : "Generate Pairing Code"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
