"use client";

import { X } from "lucide-react";
import { Alert } from "@/components/ui";

export interface AdminNoticeData {
  tone: "success" | "error";
  text: string;
}

export function AdminNotice({
  notice,
  onDismiss,
}: {
  notice: AdminNoticeData | null;
  onDismiss: () => void;
}) {
  if (!notice) {
    return null;
  }
  return (
    <Alert tone={notice.tone} className="admin-notice">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">{notice.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="-mr-1 -mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-current/70 transition-colors hover:bg-[color:var(--admin-surface-hover)] hover:text-current focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </Alert>
  );
}
