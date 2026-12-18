"use client";

import { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function PairingCodeDialog({
  open,
  onOpenChange,
  pairingData,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pairingData: {
    code: string;
    formattedCode: string;
    expiresAt: string;
  } | null;
}) {
  const [copied, setCopied] = useState(false);

  async function copyCode() {
    if (!pairingData) return;
    await navigator.clipboard.writeText(pairingData.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-blue-600" />
            One-Time Device Pairing Code
          </DialogTitle>
          <DialogDescription>
            Enter this code in the FamilyWatch Windows Agent on your child&apos;s
            laptop. It can only be used once and expires in 15 minutes.
          </DialogDescription>
        </DialogHeader>

        {pairingData && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/30">
              <span className="font-mono text-2xl font-bold tracking-widest text-blue-700 dark:text-blue-300">
                {pairingData.formattedCode}
              </span>
              <Button variant="outline" size="sm" onClick={copyCode}>
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </Button>
            </div>

            <div className="rounded-lg bg-[var(--muted)] p-3 text-xs text-[var(--muted-foreground)] space-y-1">
              <p className="font-medium text-[var(--foreground)]">
                Next Steps on Windows:
              </p>
              <p>1. Open the FamilyWatch Windows Agent.</p>
              <p>2. Go to &ldquo;2. Pair Device&rdquo; and paste this code.</p>
              <p>
                Expires at{" "}
                {new Intl.DateTimeFormat("en-US", {
                  hour: "numeric",
                  minute: "2-digit",
                }).format(new Date(pairingData.expiresAt))}
                .
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
