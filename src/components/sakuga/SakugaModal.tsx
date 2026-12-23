"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { fireSakugaMilestone } from "@/components/sakuga/loader";

interface SakugaModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  vfxKind?: "cutoff" | "reveal" | "freeze" | null;
  onClose?: () => void;
  children: React.ReactNode;
}

export function SakugaModal({
  open,
  title,
  subtitle,
  vfxKind = null,
  onClose,
  children,
}: SakugaModalProps) {
  useEffect(() => {
    if (!open) return;
    if (vfxKind) {
      fireSakugaMilestone(vfxKind);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, vfxKind]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(10, 11, 20, 0.72)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="kr-modal-title"
    >
      <div className="kr-card relative w-full max-w-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="kr-modal-title"
              className="font-display text-2xl tracking-tight"
              style={{ color: "var(--sk-ink)" }}
            >
              {title}
            </h2>
            {subtitle && (
              <p
                className="mt-1 text-sm"
                style={{ color: "var(--sk-dim)" }}
              >
                {subtitle}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="kr-btn-inline"
              aria-label="Tutup dialog"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
