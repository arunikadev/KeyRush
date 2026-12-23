import type { DetailedHTMLProps, HTMLAttributes } from "react";

export interface SakugaFXGlobal {
  version?: number;
  paused?: boolean;
  sfx?: (
    word: string,
    x: number,
    y: number,
    opts?: Record<string, unknown>
  ) => void;
  burst?: (x: number, y: number, opts?: Record<string, unknown>) => void;
  impactFlash?: (opts?: Record<string, unknown>) => void;
  focusLines?: (x: number, y: number, opts?: Record<string, unknown>) => void;
  groundSlamSmoke?: (
    x: number,
    y: number,
    opts?: Record<string, unknown>
  ) => void;
  yutaponCubes?: (
    x: number,
    y: number,
    opts?: Record<string, unknown>
  ) => void;
  slash?: (x: number, y: number, opts?: Record<string, unknown>) => void;
  kutsunaBolt?: (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    opts?: Record<string, unknown>
  ) => void;
  kira?: (x: number, y: number, opts?: Record<string, unknown>) => void;
  puff?: (x: number, y: number, opts?: Record<string, unknown>) => void;
  ring?: (x: number, y: number, opts?: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    SakugaFX?: SakugaFXGlobal;
  }
}

type CustomElProps = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> &
  Record<string, unknown>;

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "sakuga-button": CustomElProps;
      "sakuga-hold-button": CustomElProps;
      "sakuga-input": CustomElProps;
      "sakuga-otp": CustomElProps;
      "sakuga-select": CustomElProps;
      "sakuga-toggle": CustomElProps;
      "sakuga-stepper": CustomElProps;
      "sakuga-slider": CustomElProps;
      "sakuga-segmented": CustomElProps;
      "sakuga-tabs": CustomElProps;
      "sakuga-progress": CustomElProps;
      "sakuga-dial": CustomElProps;
      "sakuga-notify-stack": CustomElProps;
      "sakuga-dialog": CustomElProps;
      "sakuga-copy": CustomElProps;
      "sakuga-command": CustomElProps;
      "sakuga-agent-status": CustomElProps;
      "sakuga-tooltip": CustomElProps;
      "sakuga-accordion": CustomElProps;
    }
  }
}
