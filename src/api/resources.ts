import type { ApiClient } from "./client";

export interface HostResources {
  cpu: { total: number; sockets?: unknown[] };
  memory: { total: number; used: number };
  disk?: unknown;
  gpu?: unknown;
}

export class ResourcesApi {
  constructor(private client: ApiClient) {}

  get(): Promise<HostResources> {
    return this.client.get<HostResources>("/resources");
  }

  /** Space used on a pool; local pools differ per member, so pass which one to ask. */
  getPoolResources(pool: string, member?: string): Promise<{ space?: { used?: number; total?: number } }> {
    const target = member === undefined ? "" : `?target=${encodeURIComponent(member)}`;
    return this.client.get(`/storage-pools/${encodeURIComponent(pool)}/resources${target}`);
  }

  getMemberResources(member: string): Promise<HostResources> {
    return this.client.get<HostResources>(`/resources?target=${encodeURIComponent(member)}`);
  }
}
