"use client";

import { useEffect, useState, useCallback } from "react";
import { Laptop } from "lucide-react";
import {
  DeviceCard,
  type DeviceSummaryItem,
} from "@/components/dashboard/DeviceCard";
import { AddDeviceDialog } from "@/components/dashboard/AddDeviceDialog";
import { PairingCodeDialog } from "@/components/dashboard/PairingCodeDialog";
import { LoadingSkeleton } from "@/components/dashboard/LoadingSkeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { EmptyState } from "@/components/dashboard/EmptyState";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";

export default function DevicesPage() {
  const [devices, setDevices] = useState<DeviceSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pairingOpen, setPairingOpen] = useState(false);
  const [pairingData, setPairingData] = useState<{
    code: string;
    formattedCode: string;
    expiresAt: string;
  } | null>(null);

  const [editingDevice, setEditingDevice] = useState<DeviceSummaryItem | null>(
    null
  );
  const [renameInput, setRenameInput] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ devices: DeviceSummaryItem[] }>(
        "/api/devices"
      );
      setDevices(res.devices);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load devices.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ devices: DeviceSummaryItem[] }>("/api/devices")
      .then((res) => {
        if (active) setDevices(res.devices);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load devices."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRevoke(device: DeviceSummaryItem) {
    try {
      await apiFetch(`/api/devices/${device.id}`, { method: "DELETE" });
      await loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke device.");
    }
  }

  async function handleReregister(device: DeviceSummaryItem) {
    try {
      const res = await apiFetch<{
        pairing: { code: string; formattedCode: string; expiresAt: string };
      }>(`/api/devices/${device.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "reregister" }),
      });
      if (res.pairing) {
        setPairingData(res.pairing);
        setPairingOpen(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to generate re-registration code."
      );
    }
  }

  async function handleRenameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingDevice || !renameInput.trim()) return;
    setSavingRename(true);
    try {
      await apiFetch(`/api/devices/${editingDevice.id}`, {
        method: "PATCH",
        body: JSON.stringify({ deviceName: renameInput.trim() }),
      });
      setEditingDevice(null);
      await loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rename device.");
    } finally {
      setSavingRename(false);
    }
  }

  if (loading) return <LoadingSkeleton cards={3} />;
  if (error) return <ErrorState message={error} onRetry={loadDevices} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Devices</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Manage paired Windows laptops, pairing codes, and device access
          </p>
        </div>
        <AddDeviceDialog
          onCodeGenerated={(data) => {
            setPairingData(data);
            setPairingOpen(true);
          }}
        />
      </div>

      {devices.length === 0 ? (
        <EmptyState
          icon={Laptop}
          title="No paired devices"
          description="Click Add Device to create a secure one-time pairing code for the FamilyWatch Windows Agent."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {devices.map((device) => (
            <DeviceCard
              key={device.id}
              device={device}
              onManage={(d) => {
                setEditingDevice(d);
                setRenameInput(d.deviceName);
              }}
              onRevoke={handleRevoke}
              onReregister={handleReregister}
            />
          ))}
        </div>
      )}

      <PairingCodeDialog
        open={pairingOpen}
        onOpenChange={setPairingOpen}
        pairingData={pairingData}
      />

      <Dialog
        open={Boolean(editingDevice)}
        onOpenChange={(open) => !open && setEditingDevice(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Device</DialogTitle>
            <DialogDescription>
              Update the friendly name shown across your reports.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rename-device">Friendly Name</Label>
              <Input
                id="rename-device"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingDevice(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingRename}>
                {savingRename ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
