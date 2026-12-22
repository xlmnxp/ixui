import { operationsApi } from "../api";
import type { AsyncResponse, SyncResponse } from "../api/types";

/**
 * Wait for the background operation behind an API response, if there is one.
 *
 * incusd answers most writes with "operation created", which only means the
 * request was accepted. Await this before telling the user something worked:
 * it throws the daemon's error when the operation fails or is cancelled.
 */
export async function waitForResult(response: AsyncResponse | SyncResponse | null | void, fallback: string): Promise<void> {
  if (!response || response.type !== "async") return;
  const operation = await operationsApi.wait(response.operation);
  if (operation.status === "Success") return;
  if (operation.status === "Running") throw new Error("The operation is still running. Check Operations for the result.");
  throw new Error(operation.err || fallback);
}
