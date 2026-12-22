import { applyOperationResult, clearFailures, failuresStore, latestFailure, loadFailures, recordOperationResult } from "./failures";
import type { Operation } from "../api/types";

const op = (over: Partial<Operation> = {}): Operation => ({
  id: "op1", class: "task", description: "Starting instance", status: "Failure", status_code: 400, err: "pool offline",
  created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:01Z", may_cancel: false,
  resources: { instances: ["/1.0/instances/web1?project=prod"] }, ...over,
});

describe("operation failures", () => {
  beforeEach(() => { localStorage.clear(); failuresStore.setState([]); });

  it("remembers a failure for the right project across reloads", () => {
    recordOperationResult(op());
    expect(latestFailure(failuresStore.getState(), "web1", "prod")).toMatchObject({ err: "pool offline", description: "Starting instance" });
    expect(latestFailure(failuresStore.getState(), "web1", "default")).toBeUndefined();
    expect(loadFailures()).toHaveLength(1);
  });

  it("clears it when the same operation later succeeds, but not another one", () => {
    let state = applyOperationResult([], op());
    state = applyOperationResult(state, op({ id: "op2", description: "Snapshotting instance", status: "Success" }));
    expect(state).toHaveLength(1);
    state = applyOperationResult(state, op({ id: "op3", status: "Success" }));
    expect(state).toEqual([]);
  });

  it("keeps one entry per repeated failure, with the newest error", () => {
    const state = applyOperationResult(applyOperationResult([], op()), op({ id: "op2", err: "still offline" }));
    expect(state.map((f) => f.err)).toEqual(["still offline"]);
  });

  it("ignores running operations and terminal sessions", () => {
    expect(applyOperationResult([], op({ status: "Running" }))).toEqual([]);
    expect(applyOperationResult([], op({ class: "websocket" }))).toEqual([]);
  });

  it("forgets a deleted instance", () => {
    recordOperationResult(op());
    clearFailures("web1", "prod");
    expect(failuresStore.getState()).toEqual([]);
    expect(loadFailures()).toEqual([]);
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("ixui.failures.v1", '{"nope":1}');
    expect(loadFailures()).toEqual([]);
    localStorage.setItem("ixui.failures.v1", "{");
    expect(loadFailures()).toEqual([]);
  });
});
