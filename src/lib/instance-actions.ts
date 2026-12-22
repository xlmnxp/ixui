import { instancesApi } from "../api";
import { toast } from "../components/toast";
import { waitForResult } from "./operation-result";

/** Request a state change, then report a failure even when it only shows up in the background operation. */
export async function requestInstanceState(name: string, action: "start" | "stop" | "restart", project?: string): Promise<void> {
  try {
    const response = await instancesApi.setState(name, action, false, project);
    toast("info", `Requested ${action} for ${name}`);
    await waitForResult(response, `${action} failed`);
  } catch (err) {
    toast("danger", `${name}: ${err instanceof Error ? err.message : `${action} failed`}`);
  }
}
