import type { AsyncResponse, SyncResponse } from "../api/types";
import { toast } from "../components/toast";
import { waitForResult } from "./operation-result";

/** Delete every key, report the real outcome, and return the keys that are still there. */
export async function deleteEach(
  noun: string,
  keys: string[],
  remove: (key: string) => Promise<AsyncResponse | SyncResponse | null | void>,
  label: (key: string) => string = (key) => key,
): Promise<string[]> {
  const count = (n: number) => `${n} ${noun}${n === 1 ? "" : "s"}`;
  const results = await Promise.allSettled(keys.map(async (key) => waitForResult(await remove(key), "Delete failed")));
  const failed = keys.flatMap((key, i) => {
    const result = results[i]!;
    return result.status === "rejected" ? [{ key, reason: result.reason instanceof Error ? result.reason.message : "Delete failed" }] : [];
  });
  if (failed.length < keys.length) toast("success", `Deleted ${count(keys.length - failed.length)}`);
  if (failed.length > 0) {
    toast("danger", `Could not delete ${failed.length} of ${count(keys.length)} — ${failed.map((f) => `${label(f.key)}: ${f.reason}`).join("; ")}`);
  }
  return failed.map((f) => f.key);
}
