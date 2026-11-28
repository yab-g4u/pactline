"use client";

import { useEffect, useState } from "react";

export type ActivityKind = "inference" | "payment" | "guarantee";
export type ActivityStatus = "success" | "failure" | "verified" | "waived" | "pending";

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  at: string;
  status: ActivityStatus;
  providerId?: string;
  providerName?: string;
  modelId?: string;
  latencyMs?: number;
  tokens?: number;
  costUsd?: number;
  amountUsdc?: number;
  signature?: string;
  explorerUrl?: string;
  detail?: string;
}

export type NewActivityEvent = Omit<ActivityEvent, "id" | "at"> & { at?: string };

const EVENT_NAME = "pactline:activity";
const LIMIT = 500;

export function activityKey(scope: string): string {
  return `pactline.activity.v1:${scope}`;
}

export function readActivity(scope: string): ActivityEvent[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(activityKey(scope));
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ActivityEvent[]) : [];
  } catch {
    return [];
  }
}

function writeActivity(scope: string, events: ActivityEvent[]): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(activityKey(scope), JSON.stringify(events.slice(0, LIMIT)));
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function appendActivity(scope: string, event: NewActivityEvent): ActivityEvent {
  const full: ActivityEvent = {
    ...event,
    id:
      typeof window !== "undefined" && window.crypto?.randomUUID
        ? window.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: event.at ?? new Date().toISOString(),
  };
  writeActivity(scope, [full, ...readActivity(scope)]);
  return full;
}

export function clearActivity(scope: string): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(activityKey(scope));
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function useActivity(scope: string): ActivityEvent[] {
  const [events, setEvents] = useState<ActivityEvent[]>([]);

  useEffect(() => {
    const sync = () => setEvents(readActivity(scope));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(EVENT_NAME, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT_NAME, sync);
    };
  }, [scope]);

  return events;
}
