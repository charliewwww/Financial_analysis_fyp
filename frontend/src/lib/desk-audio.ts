"use client";

import { useSyncExternalStore } from "react";

export type DeskSoundCue = "tick" | "arm" | "complete" | "pass";

export const DESK_SOUND_STORAGE_KEY = "marketpulse-desk-sound-v1";
export const DESK_SOUND_CHANGE_EVENT = "mp-desk-sound-change";

type WebAudioContextConstructor = new () => AudioContext;

let memoryFallbackEnabled = false;
let sharedAudioCtx: AudioContext | null = null;
let sharedAudioCtor: WebAudioContextConstructor | null = null;

function parseEnabledValue(raw: string | null): boolean {
  return raw === "true" || raw === "1";
}

function getServerDeskSoundSnapshot(): boolean {
  return false;
}

/**
 * Returns whether opt-in tactile desk audio cues are enabled.
 * Always defaults to `false` (muted) during SSR or before explicit opt-in.
 */
export function isDeskSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DESK_SOUND_STORAGE_KEY);
    return parseEnabledValue(raw);
  } catch {
    return memoryFallbackEnabled;
  }
}

/**
 * Persists the user's opt-in desk audio preference and broadcasts a sync event.
 */
export function setDeskSoundEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  memoryFallbackEnabled = next;
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(DESK_SOUND_STORAGE_KEY, next ? "true" : "false");
  } catch {
    // Ignore storage quota or private browsing errors; keep in-memory fallback.
  }
  try {
    window.dispatchEvent(new Event(DESK_SOUND_CHANGE_EVENT));
  } catch {
    // Ignore dispatch errors in restricted contexts.
  }
  return next;
}

/**
 * Toggles the opt-in desk audio preference and returns the new enabled state.
 */
export function toggleDeskSound(): boolean {
  return setDeskSoundEnabled(!isDeskSoundEnabled());
}

function subscribeDeskSound(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === DESK_SOUND_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(DESK_SOUND_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DESK_SOUND_CHANGE_EVENT, handleCustom);
  };
}

/**
 * SSR-safe React hook subscribing to the opt-in desk audio preference.
 * Defaults to `false` (muted) on the server and on first visit.
 */
export function useDeskSoundEnabled(): boolean {
  return useSyncExternalStore(
    subscribeDeskSound,
    isDeskSoundEnabled,
    getServerDeskSoundSnapshot,
  );
}

function getAudioContextConstructor(): WebAudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    AudioContext?: WebAudioContextConstructor;
    webkitAudioContext?: WebAudioContextConstructor;
  };
  const ctor =
    typeof win.AudioContext === "function"
      ? win.AudioContext
      : typeof win.webkitAudioContext === "function"
        ? win.webkitAudioContext
        : null;
  return ctor;
}

function acquireAudioContext(): AudioContext | null {
  const Ctor = getAudioContextConstructor();
  if (!Ctor) {
    sharedAudioCtx = null;
    sharedAudioCtor = null;
    return null;
  }
  try {
    if (
      !sharedAudioCtx ||
      sharedAudioCtor !== Ctor ||
      sharedAudioCtx.state === "closed"
    ) {
      sharedAudioCtx = new Ctor();
      sharedAudioCtor = Ctor;
    }
    if (
      sharedAudioCtx.state === "suspended" &&
      typeof sharedAudioCtx.resume === "function"
    ) {
      void Promise.resolve(sharedAudioCtx.resume()).catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    sharedAudioCtx = null;
    sharedAudioCtor = null;
    return null;
  }
}

function safeExponentialRamp(
  param: AudioParam,
  value: number,
  endTime: number,
): void {
  const safeVal = Math.max(0.0001, value);
  if (typeof param.exponentialRampToValueAtTime === "function") {
    param.exponentialRampToValueAtTime(safeVal, endTime);
  } else if (typeof param.linearRampToValueAtTime === "function") {
    param.linearRampToValueAtTime(safeVal, endTime);
  } else if (typeof param.setValueAtTime === "function") {
    param.setValueAtTime(safeVal, endTime);
  }
}

function safeLinearRamp(
  param: AudioParam,
  value: number,
  endTime: number,
): void {
  if (typeof param.linearRampToValueAtTime === "function") {
    param.linearRampToValueAtTime(value, endTime);
  } else if (typeof param.setValueAtTime === "function") {
    param.setValueAtTime(value, endTime);
  }
}

function scheduleTone(
  ctx: AudioContext,
  destination: AudioNode,
  opts: {
    type: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    peakGain: number;
    attack?: number;
  },
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.003, opts.duration * 0.35);
  const stopTime = opts.startTime + opts.duration;

  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.startFreq, opts.startTime);
  if (opts.endFreq != null && opts.endFreq !== opts.startFreq) {
    safeExponentialRamp(osc.frequency, opts.endFreq, stopTime);
  }

  gain.gain.setValueAtTime(0.0001, opts.startTime);
  safeLinearRamp(gain.gain, opts.peakGain, opts.startTime + attack);
  safeExponentialRamp(gain.gain, 0.0001, stopTime);

  osc.connect(gain);
  gain.connect(destination);

  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // Ignore cleanup errors on already-disconnected nodes.
    }
  };

  osc.start(opts.startTime);
  osc.stop(stopTime + 0.005);
}

/**
 * Synthesizes an ultra-subtle, pure Web Audio institutional cue when the user
 * has explicitly enabled desk audio cues.
 *
 * Silently no-ops (never throws) when muted, during SSR, or when Web Audio API
 * is unavailable or blocked.
 */
export function playDeskSound(cue: DeskSoundCue): boolean {
  if (typeof window === "undefined" || !isDeskSoundEnabled()) {
    return false;
  }

  const ctx = acquireAudioContext();
  if (!ctx || typeof ctx.createOscillator !== "function" || typeof ctx.createGain !== "function") {
    return false;
  }

  try {
    const t0 =
      typeof ctx.currentTime === "number" && Number.isFinite(ctx.currentTime)
        ? ctx.currentTime
        : 0;

    switch (cue) {
      case "tick": {
        // Crisp 28ms soft wooden/mechanical click (880Hz -> 640Hz, gain 0.04)
        scheduleTone(ctx, ctx.destination, {
          type: "triangle",
          startFreq: 880,
          endFreq: 640,
          startTime: t0,
          duration: 0.028,
          peakGain: 0.04,
          attack: 0.002,
        });
        return true;
      }

      case "arm": {
        // Crisp two-note precision ping (660Hz -> 990Hz, 70ms total, gain 0.045)
        scheduleTone(ctx, ctx.destination, {
          type: "sine",
          startFreq: 660,
          startTime: t0,
          duration: 0.036,
          peakGain: 0.045,
          attack: 0.003,
        });
        scheduleTone(ctx, ctx.destination, {
          type: "sine",
          startFreq: 990,
          startTime: t0 + 0.03,
          duration: 0.04,
          peakGain: 0.045,
          attack: 0.003,
        });
        return true;
      }

      case "complete": {
        // Restrained warm brushed-brass triad chord (C5 -> E5 -> G5, 180ms decay, gain 0.05)
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.05, t0);
        master.connect(ctx.destination);

        const triad: readonly [number, number][] = [
          [523.25, 0], // C5
          [659.25, 0.022], // E5
          [783.99, 0.044], // G5
        ];

        for (const [freq, offset] of triad) {
          scheduleTone(ctx, master, {
            type: "triangle",
            startFreq: freq,
            startTime: t0 + offset,
            duration: 0.18,
            peakGain: 0.34,
            attack: 0.008,
          });
        }
        return true;
      }

      case "pass": {
        // Calm muted low tick (440Hz -> 360Hz, 35ms, gain 0.035)
        scheduleTone(ctx, ctx.destination, {
          type: "sine",
          startFreq: 440,
          endFreq: 360,
          startTime: t0,
          duration: 0.035,
          peakGain: 0.035,
          attack: 0.002,
        });
        return true;
      }

      default:
        return false;
    }
  } catch {
    return false;
  }
}
