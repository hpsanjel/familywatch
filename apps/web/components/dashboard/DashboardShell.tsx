"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Laptop,
  AppWindow,
  MapPin,
  ShieldCheck,
  Settings,
} from "lucide-react";
import { DashboardSidebar } from "./DashboardSidebar";
import { DashboardHeader } from "./DashboardHeader";
import { ServiceWorkerRegistrar } from "@/components/pwa/PwaManager";
import { cn } from "@/lib/utils";

const MOBILE_NAV = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/dashboard/devices", label: "Devices", icon: Laptop },
  { href: "/dashboard/applications", label: "Apps", icon: AppWindow },
  { href: "/dashboard/location", label: "Map", icon: MapPin },
  { href: "/dashboard/rules", label: "Rules", icon: ShieldCheck },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({
  userName,
  userEmail,
  isDemo,
  children,
}: {
  userName: string;
  userEmail: string;
  isDemo: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <ServiceWorkerRegistrar />
      <DashboardSidebar
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          userName={userName}
          userEmail={userEmail}
          isDemo={isDemo}
          onMenuClick={() => setMobileOpen(true)}
        />
        {isDemo && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 sm:px-6">
            <strong>Demo Environment:</strong> You are viewing isolated
            sample monitoring data. Real parent accounts never mix with demo
            records.
          </div>
        )}
        <main className="flex-1 p-4 pb-20 sm:p-6 sm:pb-20 lg:p-8 lg:pb-8">
          {children}
        </main>
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md lg:hidden"
        >
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium",
                  active
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-[var(--muted-foreground)]"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
