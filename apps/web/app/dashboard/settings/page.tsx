"use client";

import { useEffect, useState } from "react";
import { Shield, History, Cloud } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/utils";
import { PushNotificationsCard } from "@/components/pwa/PwaManager";

interface SessionResponse {
  user: {
    id: string;
    name: string;
    email: string;
    timezone: string;
    isDemo: boolean;
  } | null;
}

interface AuditItem {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
}

const COMMON_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Australia/Sydney",
];

export default function SettingsPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [isDemo, setIsDemo] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [auditEvents, setAuditEvents] = useState<AuditItem[]>([]);
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(false);

  useEffect(() => {
    apiFetch<SessionResponse>("/api/auth/session")
      .then((res) => {
        if (res.user) {
          setName(res.user.name);
          setEmail(res.user.email);
          setTimezone(res.user.timezone);
          setIsDemo(res.user.isDemo);
        }
      })
      .catch(() => {});

    apiFetch<{ events: AuditItem[] }>("/api/audit")
      .then((res) => setAuditEvents(res.events))
      .catch(() => {});

    apiFetch<{ cloudinaryConfigured: boolean }>("/api/health")
      .then((res) => setCloudinaryConfigured(res.cloudinaryConfigured))
      .catch(() => {});
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const payload: Record<string, string> = { name, timezone };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      await apiFetch("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setCurrentPassword("");
      setNewPassword("");
      setMessage("Settings updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Manage your parent profile, report timezone, and security audit log
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Parent Profile & Timezone</CardTitle>
            <CardDescription>
              Daily and weekly reports are aggregated using your configured
              timezone.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="settings-name">Full Name</Label>
                <Input
                  id="settings-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-email">Email</Label>
                <Input id="settings-email" value={email} disabled />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-tz">Report Timezone (IANA)</Label>
                <Input
                  id="settings-tz"
                  list="iana-timezones"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                />
                <datalist id="iana-timezones">
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz} />
                  ))}
                </datalist>
              </div>

              {!isDemo && (
                <div className="grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cur-pw">Current Password</Label>
                    <Input
                      id="cur-pw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="new-pw">New Password</Label>
                    <Input
                      id="new-pw"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {message && <p className="text-xs text-emerald-600">{message}</p>}
              {error && <p className="text-xs text-red-600">{error}</p>}

              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Profile"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <PushNotificationsCard />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cloud className="h-4 w-4 text-blue-600" />
                Integrations & Privacy
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
                <div>
                  <p className="font-medium">Cloudinary Optional Scaffold</p>
                  <p className="text-[var(--muted-foreground)]">
                    Not required for MVP. No screenshots or logs are uploaded.
                  </p>
                </div>
                <Badge
                  variant={cloudinaryConfigured ? "success" : "secondary"}
                >
                  {cloudinaryConfigured ? "Configured" : "Optional / Off"}
                </Badge>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-[var(--muted)] p-3 text-[var(--muted-foreground)]">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <p>
                  All device tokens and pairing codes are SHA-256 hashed before
                  storage in MongoDB. Passwords use bcryptjs (12 rounds).
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-600" />
                Security Audit Log
              </CardTitle>
            </CardHeader>
            <CardContent>
              {auditEvents.length === 0 ? (
                <p className="text-xs text-[var(--muted-foreground)]">
                  No audit events recorded yet.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {auditEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-2.5 text-xs"
                    >
                      <span className="truncate">{ev.summary}</span>
                      <span className="shrink-0 text-[10px] text-[var(--muted-foreground)]">
                        {formatRelativeTime(ev.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
