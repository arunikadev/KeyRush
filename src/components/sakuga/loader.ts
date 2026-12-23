"use client";

import { useEffect, useState } from "react";

export type SakugaScriptName =
  | "button"
  | "hold-button"
  | "input"
  | "otp"
  | "select"
  | "toggle"
  | "stepper"
  | "slider"
  | "segmented"
  | "tabs"
  | "progress"
  | "dial"
  | "notify-stack"
  | "dialog"
  | "copy"
  | "command"
  | "agent-status"
  | "tooltip"
  | "accordion";

const loadedPromises = new Map<SakugaScriptName, Promise<void>>();

export function loadSakugaScript(name: SakugaScriptName): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }

  const existing = loadedPromises.get(name);
  if (existing) {
    return existing;
  }

  const tagName = `sakuga-${name}`;
  if (customElements.get(tagName)) {
    const resolved = Promise.resolve();
    loadedPromises.set(name, resolved);
    return resolved;
  }

  const promise = new Promise<void>((resolve) => {
    const src = `/sakuga-vfx/${name}.js`;
    const alreadyInDom = document.querySelector<HTMLScriptElement>(
      `script[data-sakuga="${name}"]`
    );
    if (alreadyInDom) {
      if (customElements.get(tagName)) {
        resolve();
        return;
      }
      alreadyInDom.addEventListener("load", () => resolve(), { once: true });
      alreadyInDom.addEventListener("error", () => resolve(), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.sakuga = name;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });

  loadedPromises.set(name, promise);
  return promise;
}

export function useSakugaScript(name: SakugaScriptName): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    loadSakugaScript(name).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [name]);

  return ready;
}

export function isVfxReduced(): boolean {
  if (typeof window === "undefined") return true;
  if (document.documentElement.dataset.vfx === "reduced") return true;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    return true;
  }
  return false;
}

export function fireSakugaMilestone(
  kind: "streak" | "personalBest" | "cutoff" | "reveal" | "freeze",
  anchor?: { x: number; y: number }
): void {
  if (isVfxReduced()) return;
  const fx = window.SakugaFX;
  if (!fx) return;

  const x = anchor?.x ?? window.innerWidth * 0.5;
  const y = anchor?.y ?? window.innerHeight * 0.24;

  try {
    if (kind === "streak") {
      fx.kira?.(x, y, { n: 4 });
      fx.ring?.(x, y, { r: 28 });
    } else if (kind === "personalBest") {
      fx.burst?.(x, y, { r: 58, n: 10 });
      fx.yutaponCubes?.(x, y, { n: 8 });
      fx.kira?.(x, y - 24, { n: 6 });
    } else if (kind === "cutoff") {
      fx.groundSlamSmoke?.(x, y + 60, { spread: 140 });
      fx.yutaponCubes?.(x, y, { n: 10 });
    } else if (kind === "reveal") {
      fx.focusLines?.(window.innerWidth * 0.5, window.innerHeight * 0.4, {
        life: 0.55,
      });
      fx.slash?.(window.innerWidth * 0.5, window.innerHeight * 0.35, {
        len: 260,
      });
      fx.yutaponCubes?.(window.innerWidth * 0.5, window.innerHeight * 0.35, {
        n: 12,
      });
    } else if (kind === "freeze") {
      fx.kutsunaBolt?.(
        window.innerWidth * 0.2,
        88,
        window.innerWidth * 0.8,
        88,
        {}
      );
      fx.burst?.(window.innerWidth * 0.5, 90, { r: 36 });
    }
  } catch {
    // Never let canvas VFX crash core typing gameplay
  }
}

export function injectShadowHideStyle(
  el: HTMLElement | null,
  cssRule: string,
  marker: string
): void {
  if (!el || !el.shadowRoot) return;
  if (el.shadowRoot.querySelector(`style[data-kr-patch="${marker}"]`)) return;
  const style = document.createElement("style");
  style.dataset.krPatch = marker;
  style.textContent = cssRule;
  el.shadowRoot.appendChild(style);
}
