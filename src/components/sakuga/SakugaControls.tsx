"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { injectShadowHideStyle, useSakugaScript } from "./loader";

/**
 * Waits until a Sakuga custom element is registered, connected to the DOM,
 * and has its Shadow DOM initialized before calling setters or DOM methods.
 * Prevents React 19 from invoking custom element setters before connectedCallback().
 */
function whenElementReady<T extends HTMLElement>(
  el: T | null,
  tagName: string,
  fn: (el: T) => void
): () => void {
  if (!el || typeof window === "undefined") return () => {};
  let cancelled = false;
  let rafId = 0;

  const tryRun = (attempt = 0) => {
    if (cancelled) return;
    if (el.isConnected && el.shadowRoot) {
      try {
        fn(el);
      } catch {
        // Ignore transient init errors during rapid unmount/HMR
      }
      return;
    }
    if (attempt < 30) {
      rafId = window.requestAnimationFrame(() => tryRun(attempt + 1));
    }
  };

  if (el.isConnected && el.shadowRoot && customElements.get(tagName)) {
    tryRun(0);
  } else if (customElements.get(tagName)) {
    rafId = window.requestAnimationFrame(() => tryRun(0));
  } else {
    customElements.whenDefined(tagName).then(() => {
      if (!cancelled) {
        tryRun(0);
      }
    });
  }

  return () => {
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
  };
}

/* -------------------------------------------------------------------------- */
/* SakugaButton                                                               */
/* -------------------------------------------------------------------------- */
export interface SakugaButtonHandle {
  done: () => void;
  impact: () => void;
}

export interface SakugaButtonProps {
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit";
  title?: string;
}

export const SakugaButton = forwardRef<SakugaButtonHandle, SakugaButtonProps>(
  function SakugaButton(
    {
      children,
      variant = "primary",
      disabled = false,
      onClick,
      className,
      type = "button",
      title,
    },
    ref
  ) {
    const ready = useSakugaScript("button");
    const elRef = useRef<
      | (HTMLElement & {
          disabled?: boolean;
          done?: (h?: number) => void;
          impact?: () => void;
        })
      | null
    >(null);

    useImperativeHandle(ref, () => ({
      done: () => elRef.current?.done?.(1.6),
      impact: () => elRef.current?.impact?.(),
    }));

    useEffect(() => {
      return whenElementReady(elRef.current, "sakuga-button", (el) => {
        el.disabled = disabled;
      });
    }, [disabled, ready]);

    useEffect(() => {
      const el = elRef.current;
      if (!el || !onClick) return;
      const handler = () => {
        if (!disabled) onClick();
      };
      el.addEventListener("click", handler);
      return () => el.removeEventListener("click", handler);
    }, [onClick, disabled, ready]);

    return (
      <sakuga-button
        ref={elRef}
        variant={variant === "secondary" ? "secondary" : undefined}
        type={type}
        className={className}
        title={title}
        style={{ display: "inline-block" }}
      >
        {children}
      </sakuga-button>
    );
  }
);

/* -------------------------------------------------------------------------- */
/* SakugaHoldButton (Power-Charge Hold to Confirm for critical actions)       */
/* -------------------------------------------------------------------------- */
export interface SakugaHoldButtonProps {
  label: string;
  doneLabel?: string;
  onConfirm: () => void;
  className?: string;
}

export function SakugaHoldButton({
  label,
  doneLabel = "Selesai!",
  onConfirm,
  className,
}: SakugaHoldButtonProps) {
  const ready = useSakugaScript("hold-button");
  const elRef = useRef<(HTMLElement & { reset?: () => void }) | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = () => {
      onConfirm();
      window.setTimeout(() => {
        el.reset?.();
      }, 1500);
    };
    el.addEventListener("confirm", handler);
    return () => el.removeEventListener("confirm", handler);
  }, [onConfirm, ready]);

  return (
    <sakuga-hold-button
      ref={elRef}
      label={label}
      done-label={doneLabel}
      className={className}
      style={{ display: "inline-block" }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaInput                                                                */
/* -------------------------------------------------------------------------- */
export interface SakugaInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  type?: "text" | "password" | "number";
  disabled?: boolean;
  onEnter?: () => void;
  className?: string;
  width?: string;
}

export function SakugaInput({
  value,
  onChange,
  placeholder,
  label,
  type = "text",
  disabled = false,
  onEnter,
  className,
  width = "100%",
}: SakugaInputProps) {
  const ready = useSakugaScript("input");
  const elRef = useRef<
    (HTMLElement & { value?: string; disabled?: boolean }) | null
  >(null);
  const onChangeRef = useRef(onChange);
  const onEnterRef = useRef(onEnter);
  const lastEmittedRef = useRef<string | null>(null);
  onChangeRef.current = onChange;
  onEnterRef.current = onEnter;

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-input", (el) => {
      if (value !== lastEmittedRef.current && el.value !== value) {
        el.value = value;
      }
      el.disabled = disabled;
    });
  }, [value, disabled, ready]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    const readVal = () => {
      const inner = el.shadowRoot?.querySelector<HTMLInputElement>("input");
      const next = inner ? inner.value : (el.value ?? "");
      lastEmittedRef.current = next;
      onChangeRef.current(next);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && onEnterRef.current) {
        e.preventDefault();
        readVal();
        onEnterRef.current();
      }
    };

    // Native input & keydown events are composed+bubbling across Shadow DOM
    el.addEventListener("input", readVal);
    el.addEventListener("change", readVal);
    el.addEventListener("keydown", onKeyDown);

    const cancelReady = whenElementReady(el, "sakuga-input", (readyEl) => {
      injectShadowHideStyle(
        readyEl,
        `:host { display: block; width: 100%; } input { color: var(--sk-ink); box-sizing: border-box; }`,
        "kr-input-color"
      );
      if (readyEl.value !== value) {
        readyEl.value = value;
      }
    });

    return () => {
      cancelReady();
      el.removeEventListener("input", readVal);
      el.removeEventListener("change", readVal);
      el.removeEventListener("keydown", onKeyDown);
    };
  }, [ready]);

  return (
    <sakuga-input
      ref={elRef}
      placeholder={placeholder}
      label={label}
      type={type}
      className={className}
      style={
        {
          display: "block",
          width,
          "--sk-input-width": width,
        } as React.CSSProperties
      }
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaOtp (4-digit PIN Combo-Chain input)                                  */
/* -------------------------------------------------------------------------- */
export interface SakugaOtpProps {
  onComplete: (code: string) => void;
  onChange?: (code: string) => void;
  className?: string;
}

export function SakugaOtp({ onComplete, onChange, className }: SakugaOtpProps) {
  const ready = useSakugaScript("otp");
  const elRef = useRef<HTMLElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  const onChangeRef = useRef(onChange);
  onCompleteRef.current = onComplete;
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;

    const handleComplete = (e: Event) => {
      const detail = (e as CustomEvent<{ code?: string }>).detail;
      if (detail?.code) {
        onCompleteRef.current(detail.code);
      }
    };

    const readCurrent = () => {
      const inputs = el.shadowRoot?.querySelectorAll<HTMLInputElement>("input");
      if (!inputs) return;
      const code = Array.from(inputs)
        .map((i) => i.value)
        .join("");
      onChangeRef.current?.(code);
    };

    let cleanupInputs = () => {};
    el.addEventListener("complete", handleComplete);

    const cancelReady = whenElementReady(el, "sakuga-otp", (readyEl) => {
      injectShadowHideStyle(
        readyEl,
        `.demo-btn { display: none !important; } .cell input { color: var(--sk-ink); }`,
        "kr-otp-clean"
      );
      const inputs = readyEl.shadowRoot?.querySelectorAll("input");
      if (inputs) {
        inputs.forEach((inp) => inp.addEventListener("input", readCurrent));
        cleanupInputs = () => {
          inputs.forEach((inp) => inp.removeEventListener("input", readCurrent));
        };
      }
    });

    return () => {
      cancelReady();
      el.removeEventListener("complete", handleComplete);
      cleanupInputs();
    };
  }, [ready]);

  return <sakuga-otp ref={elRef} className={className} />;
}

/* -------------------------------------------------------------------------- */
/* SakugaSelect (Katana Select Dropdown)                                      */
/* -------------------------------------------------------------------------- */
export interface SakugaSelectOption {
  value: string;
  label: string;
}

export interface SakugaSelectProps {
  value: string;
  options: SakugaSelectOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  className?: string;
}

export function SakugaSelect({
  value,
  options,
  placeholder = "Pilih opsi",
  onChange,
  className,
}: SakugaSelectProps) {
  const ready = useSakugaScript("select");
  const elRef = useRef<(HTMLElement & { value?: string }) | null>(null);
  const onChangeRef = useRef(onChange);
  const currentValueRef = useRef(value);
  const isSyncingRef = useRef(false);
  onChangeRef.current = onChange;
  currentValueRef.current = value;

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-select", (el) => {
      if (el.value !== value) {
        isSyncingRef.current = true;
        try {
          el.value = value;
        } finally {
          isSyncingRef.current = false;
        }
      }
    });
  }, [value, ready]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      if (isSyncingRef.current) return;
      const detail = (e as CustomEvent<{ value?: string }>).detail;
      if (detail?.value !== undefined && detail.value !== currentValueRef.current) {
        currentValueRef.current = detail.value;
        onChangeRef.current(detail.value);
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [ready]);

  return (
    <sakuga-select
      ref={elRef}
      placeholder={placeholder}
      className={className}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </sakuga-select>
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaToggle (43-frame sprite switch)                                      */
/* -------------------------------------------------------------------------- */
export interface SakugaToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}

export function SakugaToggle({
  checked,
  onChange,
  label,
  disabled = false,
  className,
}: SakugaToggleProps) {
  const ready = useSakugaScript("toggle");
  const elRef = useRef<
    (HTMLElement & { checked?: boolean; disabled?: boolean }) | null
  >(null);
  const onChangeRef = useRef(onChange);
  const currentCheckedRef = useRef(checked);
  const isSyncingRef = useRef(false);
  onChangeRef.current = onChange;
  currentCheckedRef.current = checked;

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-toggle", (el) => {
      isSyncingRef.current = true;
      try {
        if (typeof el.checked === "boolean" && el.checked !== checked) {
          el.checked = checked;
        }
        el.disabled = disabled;
      } finally {
        isSyncingRef.current = false;
      }
    });
  }, [checked, disabled, ready]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = () => {
      if (isSyncingRef.current) return;
      if (
        typeof el.checked === "boolean" &&
        el.checked !== currentCheckedRef.current
      ) {
        currentCheckedRef.current = el.checked;
        onChangeRef.current(el.checked);
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [ready]);

  return <sakuga-toggle ref={elRef} label={label} className={className} />;
}

/* -------------------------------------------------------------------------- */
/* SakugaStepper                                                              */
/* -------------------------------------------------------------------------- */
export interface SakugaStepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  className?: string;
}

export function SakugaStepper({
  value,
  min,
  max,
  onChange,
  className,
}: SakugaStepperProps) {
  const ready = useSakugaScript("stepper");
  const elRef = useRef<(HTMLElement & { value?: number }) | null>(null);
  const onChangeRef = useRef(onChange);
  const currentValueRef = useRef(value);
  const isSyncingRef = useRef(false);
  onChangeRef.current = onChange;
  currentValueRef.current = value;

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    // `min` and `max` are getter-only properties on SakugaStepper; must use setAttribute in React 19
    el.setAttribute("min", String(min));
    el.setAttribute("max", String(max));
    return whenElementReady(el, "sakuga-stepper", (readyEl) => {
      readyEl.setAttribute("min", String(min));
      readyEl.setAttribute("max", String(max));
      if (readyEl.value !== value) {
        isSyncingRef.current = true;
        try {
          readyEl.value = value;
        } finally {
          isSyncingRef.current = false;
        }
      }
    });
  }, [value, min, max, ready]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      if (isSyncingRef.current) return;
      const detail = (e as CustomEvent<{ value?: number }>).detail;
      if (
        typeof detail?.value === "number" &&
        detail.value !== currentValueRef.current
      ) {
        currentValueRef.current = detail.value;
        onChangeRef.current(detail.value);
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [ready]);

  return <sakuga-stepper ref={elRef} className={className} />;
}

/* -------------------------------------------------------------------------- */
/* SakugaSlider                                                               */
/* -------------------------------------------------------------------------- */
export interface SakugaSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  label?: string;
  onChange: (value: number) => void;
  className?: string;
}

export function SakugaSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = "%",
  label = "Slider",
  onChange,
  className,
}: SakugaSliderProps) {
  const ready = useSakugaScript("slider");
  const elRef = useRef<(HTMLElement & { value?: string }) | null>(null);
  const onChangeRef = useRef(onChange);
  const currentValueRef = useRef(value);
  const isSyncingRef = useRef(false);
  onChangeRef.current = onChange;
  currentValueRef.current = value;

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-slider", (el) => {
      if (Number(el.value) !== value) {
        isSyncingRef.current = true;
        try {
          el.value = String(value);
        } finally {
          isSyncingRef.current = false;
        }
      }
    });
  }, [value, ready]);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = () => {
      if (isSyncingRef.current) return;
      const next = Number(el.value);
      if (Number.isFinite(next) && next !== currentValueRef.current) {
        currentValueRef.current = next;
        onChangeRef.current(next);
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [ready]);

  return (
    <sakuga-slider
      ref={elRef}
      min={String(min)}
      max={String(max)}
      step={String(step)}
      unit={unit}
      label={label}
      className={className}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaSegmented (Flash-Step Segmented Bar)                                 */
/* -------------------------------------------------------------------------- */
export interface SakugaSegmentedProps {
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function SakugaSegmented({
  options,
  value,
  onChange,
  className,
}: SakugaSegmentedProps) {
  const ready = useSakugaScript("segmented");
  const elRef = useRef<
    | (HTMLElement & {
        idx?: number;
        btns?: HTMLElement[];
        select?: (i: number) => void;
        snapThumb?: (i: number) => void;
      })
    | null
  >(null);
  const optionsRef = useRef(options);
  const onChangeRef = useRef(onChange);
  const currentValueRef = useRef(value);
  const isSyncingRef = useRef(false);
  const hasInitializedRef = useRef(false);
  optionsRef.current = options;
  onChangeRef.current = onChange;
  currentValueRef.current = value;

  const labels = options.map((o) => o.label).join(",");
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      // Ignore change events triggered by programmatic prop sync
      if (isSyncingRef.current) return;
      const detail = (e as CustomEvent<{ index?: number }>).detail;
      if (
        typeof detail?.index === "number" &&
        optionsRef.current[detail.index]
      ) {
        const nextVal = optionsRef.current[detail.index].value;
        if (nextVal !== currentValueRef.current) {
          currentValueRef.current = nextVal;
          onChangeRef.current(nextVal);
        }
      }
    };
    el.addEventListener("change", handler);
    return () => el.removeEventListener("change", handler);
  }, [ready]);

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-segmented", (el) => {
      if (el.idx === activeIdx) {
        hasInitializedRef.current = true;
        return;
      }
      isSyncingRef.current = true;
      try {
        if (!hasInitializedRef.current && typeof el.snapThumb === "function") {
          // Silent snap on initial mount without firing flash-step SFX or change event
          el.idx = activeIdx;
          el.btns?.forEach((b, q) =>
            b.setAttribute("aria-pressed", String(q === activeIdx))
          );
          el.snapThumb(activeIdx);
          window.requestAnimationFrame(() => {
            if (el.idx === activeIdx) {
              el.snapThumb?.(activeIdx);
            }
          });
        } else {
          el.select?.(activeIdx);
        }
        hasInitializedRef.current = true;
      } finally {
        isSyncingRef.current = false;
      }
    });
  }, [activeIdx, ready]);

  return (
    <sakuga-segmented
      ref={elRef}
      options={labels}
      className={className}
      style={{ display: "inline-block" }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaProgress (0..1 storm cloud progress bar)                             */
/* -------------------------------------------------------------------------- */
export interface SakugaProgressProps {
  progress: number; // 0 to 1
  label?: string;
  doneLabel?: string;
  className?: string;
}

export function SakugaProgress({
  progress,
  label = "Progress",
  doneLabel = "Selesai",
  className,
}: SakugaProgressProps) {
  const ready = useSakugaScript("progress");
  const elRef = useRef<
    (HTMLElement & { set?: (n: number, instant?: boolean) => void }) | null
  >(null);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, progress));
    return whenElementReady(elRef.current, "sakuga-progress", (el) => {
      el.set?.(clamped, false);
    });
  }, [progress, ready]);

  return (
    <sakuga-progress
      ref={elRef}
      label={label}
      done-label={doneLabel}
      className={className}
      style={{ display: "block", width: "100%" }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaDial (Overdrive WPM Tachometer, value mapped 0..160 WPM -> 0..2)     */
/* -------------------------------------------------------------------------- */
export interface SakugaDialProps {
  wpm: number;
  className?: string;
}

export function SakugaDial({ wpm, className }: SakugaDialProps) {
  const ready = useSakugaScript("dial");
  const elRef = useRef<
    | (HTMLElement & {
        setValue?: (v: number, withFx?: boolean, scrubbing?: boolean) => void;
      })
    | null
  >(null);

  useEffect(() => {
    const mapped = Math.max(0, Math.min(2, wpm / 80));
    return whenElementReady(elRef.current, "sakuga-dial", (el) => {
      injectShadowHideStyle(
        el,
        `.presets { display: none !important; } .wrap { gap: 4px !important; }`,
        "kr-dial-clean"
      );
      el.setValue?.(mapped, true, false);
    });
  }, [wpm, ready]);

  return <sakuga-dial ref={elRef} className={className} />;
}

/* -------------------------------------------------------------------------- */
/* SakugaCopy (Impact Copy Pill)                                              */
/* -------------------------------------------------------------------------- */
export interface SakugaCopyProps {
  value: string;
  className?: string;
}

export function SakugaCopy({ value, className }: SakugaCopyProps) {
  const ready = useSakugaScript("copy");
  const elRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    // `value` is a getter-only property on SakugaCopy; must use setAttribute in React 19
    el.setAttribute("value", value);
    return whenElementReady(el, "sakuga-copy", (readyEl) => {
      readyEl.setAttribute("value", value);
      const codeEl = readyEl.shadowRoot?.querySelector(".code");
      if (codeEl && codeEl.textContent !== value) {
        codeEl.textContent = value;
      }
    });
  }, [value, ready]);

  return <sakuga-copy ref={elRef} className={className} />;
}

/* -------------------------------------------------------------------------- */
/* SakugaStatus (Event Status Pill using sakuga-agent-status aura engine)     */
/* -------------------------------------------------------------------------- */
export type SakugaStatusMode =
  | "idle"
  | "thinking"
  | "tool"
  | "streaming"
  | "done";

export interface SakugaStatusProps {
  state: SakugaStatusMode;
  text: string;
  className?: string;
}

export function SakugaStatus({ state, text, className }: SakugaStatusProps) {
  const ready = useSakugaScript("agent-status");
  const elRef = useRef<(HTMLElement & { setState?: (s: string) => void }) | null>(
    null
  );

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-agent-status", (el) => {
      injectShadowHideStyle(
        el,
        `.nav { display: none !important; } .box { gap: 0 !important; }`,
        "kr-status-clean"
      );
      el.setState?.(state);
      const txtEl = el.shadowRoot?.querySelector(".txt");
      if (txtEl) {
        txtEl.textContent = text;
      }
    });
  }, [state, text, ready]);

  return (
    <sakuga-agent-status
      ref={elRef}
      className={className}
      style={{ display: "inline-block" }}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SakugaNotifyStack (Itano Circus Notification Stack)                        */
/* -------------------------------------------------------------------------- */
export interface SakugaNotifyHandle {
  push: (message: string) => void;
  clear: () => void;
}

export const SakugaNotifyStack = forwardRef<
  SakugaNotifyHandle,
  { className?: string }
>(function SakugaNotifyStack({ className }, ref) {
  const ready = useSakugaScript("notify-stack");
  const elRef = useRef<
    | (HTMLElement & {
        incoming?: (label: string) => void;
        clearAll?: () => void;
      })
    | null
  >(null);

  useEffect(() => {
    return whenElementReady(elRef.current, "sakuga-notify-stack", (el) => {
      injectShadowHideStyle(
        el,
        `.add-btn { display: none !important; } .empty { display: none !important; } .stage { min-height: 0 !important; } .body { min-height: 0 !important; }`,
        "kr-notify-clean"
      );
    });
  }, [ready]);

  useImperativeHandle(ref, () => ({
    push: (msg: string) => {
      if (elRef.current?.shadowRoot) {
        elRef.current.incoming?.(msg);
      }
    },
    clear: () => {
      if (elRef.current?.shadowRoot) {
        elRef.current.clearAll?.();
      }
    },
  }));

  return (
    <div
      className={`fixed bottom-4 right-4 z-50 pointer-events-auto ${className ?? ""}`}
    >
      <sakuga-notify-stack ref={elRef} />
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* SakugaTooltip                                                              */
/* -------------------------------------------------------------------------- */
export function SakugaTooltip({
  text,
  label = "Info",
}: {
  text: string;
  label?: string;
}) {
  useSakugaScript("tooltip");
  return <sakuga-tooltip text={text} label={label} />;
}
