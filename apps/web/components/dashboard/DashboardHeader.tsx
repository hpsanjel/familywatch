"use client";

import { useState, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Bell,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  User as UserIcon,
  CheckCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/utils";
import { InstallAppButton } from "@/components/pwa/PwaManager";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export function DashboardHeader({
  userName,
  userEmail,
  isDemo,
  onMenuClick,
}: {
  userName: string;
  userEmail: string;
  isDemo: boolean;
  onMenuClick: () => void;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    apiFetch<{ unreadCount: number; notifications: NotificationItem[] }>(
      "/api/notifications"
    )
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
  }, []);

  async function markAllRead() {
    await apiFetch("/api/notifications", { method: "PATCH" }).catch(() => {});
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const todayFormatted = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--card)]/90 px-4 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 lg:hidden">
          <Shield className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-semibold">FamilyWatch</span>
        </div>
        <span className="hidden text-xs font-medium text-[var(--muted-foreground)] sm:inline">
          {todayFormatted}
        </span>
        {isDemo && <Badge variant="warning">DEMO DATA</Badge>}
      </div>

      <div className="flex items-center gap-2">
        <InstallAppButton />
        {mounted && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            aria-label="Toggle theme"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </Button>
        )}

        <div className="relative">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowNotifs((v) => !v)}
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-blue-600" />
            )}
          </Button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold">Notifications</span>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllRead}
                    className="flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Mark read
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--muted-foreground)]">
                  No notifications yet.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[var(--border)] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{n.title}</span>
                        <span className="text-[10px] text-[var(--muted-foreground)]">
                          {formatRelativeTime(n.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--muted-foreground)]">
                        {n.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="hidden items-center gap-2 rounded-lg border border-[var(--border)] px-2.5 py-1.5 sm:flex">
          <UserIcon className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
          <div className="text-left">
            <p className="text-xs font-medium leading-none">{userName}</p>
            <p className="text-[10px] text-[var(--muted-foreground)]">
              {userEmail}
            </p>
          </div>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleLogout}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}
