"use client";

import { useEffect, useState, useCallback } from "react";
import { BellRing, Download, Smartphone, Send } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return null;
}

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (!deferredPrompt) return null;

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={async () => {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        setDeferredPrompt(null);
      }}
      className="hidden sm:inline-flex"
    >
      <Download className="h-3.5 w-3.5" />
      Install App
    </Button>
  );
}

interface PushStatusResponse {
  configured: boolean;
  publicKey: string | null;
  subscriptionCount: number;
}

export function PushNotificationsCard() {
  const [status, setStatus] = useState<PushStatusResponse | null>(null);
  const [isSubscribedHere, setIsSubscribedHere] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const fetchPushStatus = useCallback(async () => {
    const res = await apiFetch<PushStatusResponse>("/api/push/status");
    let subscribed = false;
    if ("serviceWorker" in navigator && "PushManager" in window) {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      subscribed = Boolean(sub);
    }
    return { res, subscribed };
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const { res, subscribed } = await fetchPushStatus();
      setStatus(res);
      setIsSubscribedHere(subscribed);
    } catch {
      // Ignore check failures
    }
  }, [fetchPushStatus]);

  useEffect(() => {
    let active = true;
    fetchPushStatus()
      .then(({ res, subscribed }) => {
        if (!active) return;
        setStatus(res);
        setIsSubscribedHere(subscribed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchPushStatus]);

  async function handleEnablePush() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error(
          "Push notifications require a supported browser (or installing as a Home Screen PWA on iOS 16.4+)."
        );
      }
      if (!status?.configured || !status.publicKey) {
        throw new Error(
          "VAPID keys are not configured on the server yet."
        );
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Notification permission was denied in this browser.");
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(status.publicKey),
      });

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("Browser returned an incomplete push subscription.");
      }

      await apiFetch("/api/push/subscribe", {
        method: "POST",
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        }),
      });

      setIsSubscribedHere(true);
      setMessage("Free Web Push notifications enabled on this device.");
      await refreshStatus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to enable push notifications."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDisablePush() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await apiFetch("/api/push/subscribe", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setIsSubscribedHere(false);
      setMessage("Push notifications disabled on this browser.");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unsubscribe.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPush() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const res = await apiFetch<{ sent: number; failed: number }>(
        "/api/push/test",
        { method: "POST" }
      );
      setMessage(`Test push dispatched (sent: ${res.sent}, failed: ${res.failed}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test push failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-blue-600" />
            Free Mobile PWA &amp; Web Push Alerts
          </CardTitle>
          <Badge variant={status?.configured ? "success" : "secondary"}>
            {status?.configured ? "VAPID Ready" : "VAPID Needed"}
          </Badge>
        </div>
        <CardDescription>
          Receive free real-time push alerts when screen-time limits are reached
          or devices pair/revoke.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 text-blue-600 shrink-0" />
            <div>
              <p className="font-medium">
                {isSubscribedHere
                  ? "This browser is subscribed"
                  : "Not subscribed on this browser"}
              </p>
              <p className="text-[var(--muted-foreground)]">
                Total subscribed parent devices: {status?.subscriptionCount ?? 0}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {isSubscribedHere ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleTestPush}
                  disabled={busy}
                >
                  <Send className="h-3.5 w-3.5" />
                  Test Push
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleDisablePush}
                  disabled={busy}
                >
                  Disable
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                onClick={handleEnablePush}
                disabled={busy || !status?.configured}
              >
                Enable Push Alerts
              </Button>
            )}
          </div>
        </div>

        {!status?.configured && (
          <div className="rounded-lg bg-[var(--muted)] p-3 text-[var(--muted-foreground)] space-y-1">
            <p className="font-medium text-[var(--foreground)]">
              One-time VAPID setup (free, no third-party account):
            </p>
            <p>
              Run{" "}
              <code className="rounded bg-[var(--card)] px-1 py-0.5">
                npm --workspace=apps/web run vapid:generate
              </code>{" "}
              and add <code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> and{" "}
              <code>VAPID_PRIVATE_KEY</code> to <code>.env.local</code>.
            </p>
          </div>
        )}

        <p className="text-[var(--muted-foreground)]">
          <strong>Mobile Tip:</strong> On Android Chrome, tap{" "}
          <em>Install app</em>. On iPhone/iPad Safari (iOS 16.4+), tap{" "}
          <em>Share → Add to Home Screen</em>, open FamilyWatch from your Home
          Screen, then tap <strong>Enable Push Alerts</strong>.
        </p>

        {message && <p className="text-emerald-600">{message}</p>}
        {error && <p className="text-red-600">{error}</p>}
      </CardContent>
    </Card>
  );
}
