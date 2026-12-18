import Link from "next/link";
import {
  Shield,
  Laptop,
  BarChart3,
  Clock,
  Lock,
  Eye,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <header className="border-b border-[var(--border)] bg-[var(--card)]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Shield className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">
              FamilyWatch
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
            <Eye className="h-3.5 w-3.5" />
            Transparent, Privacy-Conscious Windows Parental Monitoring
          </div>
          <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">
            Healthy screen habits built on{" "}
            <span className="text-blue-600">trust and clarity</span>
          </h1>
          <p className="mt-5 text-base text-[var(--muted-foreground)] sm:text-lg">
            FamilyWatch connects a lightweight, visible Windows desktop agent to
            a modern parent dashboard. Track daily screen time, active
            applications, and idle periods without covert surveillance.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" asChild>
              <Link href="/register">
                Create Parent Account
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/dashboard">Open Parent Dashboard</Link>
            </Button>
          </div>
        </div>

        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardContent className="p-6">
              <Laptop className="h-6 w-6 text-blue-600" />
              <h3 className="mt-4 text-base font-semibold">
                Windows 10/11 Agent
              </h3>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                Pairs via single-use code, detects foreground apps using
                official Windows APIs, and pauses automatically after 5 minutes
                of idle time.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <BarChart3 className="h-6 w-6 text-blue-600" />
              <h3 className="mt-4 text-base font-semibold">
                Daily & Weekly Insights
              </h3>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                View application usage breakdowns, activity timelines, and
                multi-day trends aggregated in your configured parent timezone.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <Clock className="h-6 w-6 text-blue-600" />
              <h3 className="mt-4 text-base font-semibold">
                Screen-Time Rules
              </h3>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                Set daily usage targets, warning thresholds, and allowed hours
                with real-time dashboard notifications.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="mt-12">
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <div className="flex items-center gap-2 text-sm font-semibold text-blue-600">
                  <Lock className="h-4 w-4" />
                  Privacy-First Commitment
                </div>
                <h2 className="mt-2 text-xl font-bold">
                  Never spyware. Always transparent.
                </h2>
                <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                  The Windows Agent stays visible in the system tray and
                  clearly displays when monitoring is active or paused.
                </p>
              </div>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {[
                  "No keylogging or password capture",
                  "No window titles or document names",
                  "No hidden screenshots or webcam",
                  "No clipboard or browser content scraping",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
