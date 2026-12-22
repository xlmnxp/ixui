import type { ApiClient } from "./client";

export interface Warning {
  uuid: string;
  /** Cluster member the warning occurred on. */
  location: string;
  project: string;
  /** API URL of the affected resource; empty when there is none. */
  entity_url: string;
  type: string;
  last_message: string;
  /** "new", "acknowledged" or "resolved". */
  status: string;
  /** "low", "moderate" or "high". */
  severity: string;
  count: number;
  first_seen_at: string;
  last_seen_at: string;
}

export class WarningsApi {
  constructor(private client: ApiClient) {}

  list(): Promise<Warning[]> {
    return this.client.list<Warning>("/warnings");
  }

  ack(id: string): Promise<void> {
    return this.client.put(`/warnings/${id}`, { status: "acknowledged" });
  }
}
