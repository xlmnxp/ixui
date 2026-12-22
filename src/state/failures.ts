import { createStore } from "./store";
import type { Operation } from "../api/types";
import { operationTargets } from "../lib/resource-ref";

/**
 * Failed instance operations, kept in this browser.
 *
 * incusd forgets a finished operation after a few seconds, so without this the
 * reason an instance failed would be gone by the time anyone looks. Only
 * failures that happen while ixui is open are seen.
 */
export interface OperationFailure {
  id: string;
  instance: string;
  project: string;
  description: string;
  err: string;
  at: string;
}

const STORAGE_KEY = "ixui.failures.v1";
const MAX_FAILURES = 100;

function isFailure(value: unknown): value is OperationFailure {
  if (typeof value !== "object" || value === null) return false;
  const f = value as Record<string, unknown>;
  return ["id", "instance", "project", "description", "err", "at"].every((key) => typeof f[key] === "string");
}

export function loadFailures(): OperationFailure[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isFailure).slice(0, MAX_FAILURES) : [];
  } catch {
    return [];
  }
}

export const failuresStore = createStore<OperationFailure[]>(loadFailures());

function update(next: (prev: OperationFailure[]) => OperationFailure[]): void {
  const prev = failuresStore.getState();
  const state = next(prev);
  if (state === prev) return;
  failuresStore.setState(state);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is full or blocked; the in-memory list still works.
  }
}

/** Remember a failure, or drop it once the same kind of operation succeeds on that instance. */
export function applyOperationResult(state: OperationFailure[], operation: Operation): OperationFailure[] {
  if (operation.class !== "task" || (operation.status !== "Failure" && operation.status !== "Success")) return state;
  let next = state;
  for (const target of operationTargets(operation)) {
    if (target.kind !== "Instance") continue;
    const others = next.filter((f) => f.instance !== target.name || f.project !== target.project || f.description !== operation.description);
    if (operation.status === "Failure") {
      next = [
        { id: operation.id, instance: target.name, project: target.project, description: operation.description, err: operation.err || "No reason given", at: operation.updated_at },
        ...others,
      ].slice(0, MAX_FAILURES);
    } else if (others.length !== next.length) {
      next = others;
    }
  }
  return next;
}

export function recordOperationResult(operation: Operation): void {
  update((prev) => applyOperationResult(prev, operation));
}

export function clearFailures(instance: string, project: string): void {
  update((prev) => (prev.some((f) => f.instance === instance && f.project === project) ? prev.filter((f) => f.instance !== instance || f.project !== project) : prev));
}

/** The newest failure of an instance; the list is kept newest first. */
export function latestFailure(state: OperationFailure[], instance: string, project: string): OperationFailure | undefined {
  return state.find((f) => f.instance === instance && f.project === project);
}
