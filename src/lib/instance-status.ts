import type { BadgeTone } from "../components/badge";

const STATUS_TONES: Record<string, BadgeTone> = {
  Running: "success",
  Started: "success",
  Stopped: "neutral",
  Frozen: "info",
  Paused: "info",
  Starting: "info",
  Stopping: "warning",
  Freezing: "info",
  Unfreezing: "info",
  Restarting: "info",
  Migrating: "warning",
  Error: "danger",
};

/** Incus says "Running" in listings and "Started" in events; show and filter them as one. */
export function displayStatus(status: string): string {
  return status === "Started" ? "Running" : status;
}

export function instanceStatusTone(status: string): BadgeTone {
  return STATUS_TONES[status] ?? "neutral";
}

import type { InstanceStateInfo } from "../api/types";

export function instanceIps(state: InstanceStateInfo | null): string[] {
  if (!state?.network) return [];
  // Loopback (the "lo" interface, scope "local") isn't how anyone reaches the instance.
  return Object.entries(state.network)
    .filter(([name]) => name !== "lo")
    .flatMap(([, iface]) =>
      iface.addresses
        .filter((a) => (a.family === "inet" || a.family === "inet6") && a.scope !== "local")
        .map((a) => a.address)
    );
}

export function primaryIp(state: InstanceStateInfo | null): string | undefined {
  const ips = instanceIps(state);
  return ips.find((ip) => ip.includes(".")) ?? ips[0];
}

export interface PrimaryIps {
  ipv4?: string;
  ipv6?: string;
}

export interface IpSummary {
  ipv4?: string;
  ipv6?: string;
  extra: number;
}

export function ipSummary(state: InstanceStateInfo | null): IpSummary {
  const ips = instanceIps(state);
  const ipv4 = ips.find((ip) => ip.includes("."));
  const ipv6 = ips.find((ip) => ip.includes(":"));
  const shown = (ipv4 ? 1 : 0) + (ipv6 ? 1 : 0);
  return { ipv4, ipv6, extra: ips.length - shown };
}
