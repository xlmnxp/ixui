import { loadPoolUsage } from "./pool-usage";
import type { ClusterMember, StoragePool } from "../api/types";

vi.mock("../api", () => ({ resourcesApi: { getPoolResources: vi.fn() } }));
const pool = (name: string, driver: string, locations: string[]) => ({ name, driver, locations, description: "", status: "Created", used_by: [] }) as StoragePool;
const member = (server_name: string, status = "Online") => ({ server_name, status }) as ClusterMember;

describe("loadPoolUsage", () => {
  beforeEach(async () => {
    const { resourcesApi } = await import("../api");
    vi.mocked(resourcesApi.getPoolResources).mockReset().mockResolvedValue({ space: { used: 1, total: 2 } });
  });

  it("asks every online member for a local pool, and once for a shared one", async () => {
    const { resourcesApi } = await import("../api");
    const { usage, failed } = await loadPoolUsage([pool("local", "zfs", ["n1", "n2", "n3"]), pool("shared", "ceph", ["n1", "n2", "n3"]), pool("s3", "cephobject", ["n1"])], [member("n1"), member("n2"), member("n3", "Offline")]);
    expect(vi.mocked(resourcesApi.getPoolResources).mock.calls).toEqual([["local", "n1"], ["local", "n2"], ["shared", undefined]]);
    expect(usage[1]).toEqual({ pool: "local", member: "n2", used: 1, total: 2 });
    expect(failed).toBe(false);
  });

  it("reports what it could read when one member fails", async () => {
    const { resourcesApi } = await import("../api");
    vi.mocked(resourcesApi.getPoolResources).mockRejectedValueOnce(new Error("x"));
    const { usage, failed } = await loadPoolUsage([pool("local", "zfs", ["n1", "n2"])], [member("n1"), member("n2")]);
    expect(usage.map((u) => u.member)).toEqual(["n2"]);
    expect(failed).toBe(true);
  });

  it("needs no target on a standalone server", async () => {
    const { resourcesApi } = await import("../api");
    await loadPoolUsage([pool("local", "dir", ["none"])], []);
    expect(resourcesApi.getPoolResources).toHaveBeenCalledWith("local", undefined);
  });
});
