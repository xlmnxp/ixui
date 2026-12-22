import { resourcesApi } from "../api";
import type { ClusterMember, StoragePool } from "../api/types";

export interface PoolUsage {
  pool: string;
  /** Set for pools whose space is separate on every member. */
  member?: string;
  used: number;
  total: number;
}

/** Drivers whose space is shared by the whole cluster, so one answer covers every member. */
const SHARED_DRIVERS = new Set(["ceph", "cephfs", "linstor", "lvmcluster", "truenas"]);

export async function loadPoolUsage(pools: StoragePool[], members: ClusterMember[]): Promise<{ usage: PoolUsage[]; failed: boolean }> {
  const online = new Set(members.filter((m) => m.status !== "Offline").map((m) => m.server_name));
  const targets = pools
    .filter((p) => p.driver !== "cephobject") // object storage reports no space
    .flatMap((p): { pool: string; member?: string }[] =>
      members.length === 0 || SHARED_DRIVERS.has(p.driver)
        ? [{ pool: p.name }]
        : (p.locations ?? []).filter((l) => online.has(l)).map((member) => ({ pool: p.name, member })));
  const results = await Promise.allSettled(
    targets.map(async ({ pool, member }): Promise<PoolUsage> => {
      const { space } = await resourcesApi.getPoolResources(pool, member);
      return { pool, ...(member ? { member } : {}), used: space?.used ?? 0, total: space?.total ?? 0 };
    }),
  );
  return {
    usage: results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    failed: results.some((r) => r.status === "rejected"),
  };
}
