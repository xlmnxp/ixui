import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { InstanceProblem } from "./instance/problem";
import { instancesApi, resourcesApi } from "../api";
import type { Instance, InstanceStateInfo } from "../api/types";
import { Badge } from "../components/badge";
import { CopyButton } from "../components/copy-button";
import { KeyValueTable } from "../components/key-value-table";
import { Sparkline } from "../components/sparkline";
import { instanceStatusTone, instanceIps } from "../lib/instance-status";
import { InstanceStatusIcon } from "../shell/instance-icon";
import { formatBytes } from "../lib/format";
import { useStore } from "../state/store";
import { metricsStore, startMetricsPolling, stopMetricsPolling } from "../state/metrics";

export interface OverviewTabProps {
  instance: Instance;
}

export function OverviewTab({ instance }: OverviewTabProps) {
  const [state, setState] = useState<InstanceStateInfo | null>(null);
  const [hostMemoryTotal, setHostMemoryTotal] = useState<number | null>(null);
  const metrics = useStore(metricsStore);
  const metricsKey = `${instance.project}/${instance.name}`;
  const live = metrics[metricsKey];

  useEffect(() => {
    void instancesApi.state(instance.name, instance.project).then(setState).catch(() => setState(null));
  }, [instance.name, instance.project]);

  useEffect(() => {
    startMetricsPolling(instance.name, instance.project);
    return () => stopMetricsPolling(instance.name, instance.project);
  }, [instance.name, instance.project]);

  useEffect(() => {
    const load = async () => {
      try {
        const res = instance.location
          ? await resourcesApi.getMemberResources(instance.location)
          : await resourcesApi.get();
        setHostMemoryTotal(typeof res.memory?.total === "number" ? res.memory.total : null);
      } catch {
        setHostMemoryTotal(null);
      }
    };
    void load();
  }, [instance.location]);

  // Stop pulsing once sampling has had a chance to produce something.
  const [graceOver, setGraceOver] = useState(false);
  useEffect(() => {
    setGraceOver(false);
    const timer = window.setTimeout(() => setGraceOver(true), 5_000);
    return () => window.clearTimeout(timer);
  }, [instance.name, instance.project, instance.status]);
  const metricsSettled = graceOver || instance.status !== "Running";

  const ips = instanceIps(state);

  /**
   * Chart rows render immediately. Until the first sample they pulse; once the
   * grace period lapses (or the instance is stopped) a series that never arrived
   * shows a dash instead of pretending to load — network counters and disk usage
   * are simply absent on some instances, and they would pulse forever.
   */
  const chartPending = (id: string, width = 160) =>
    metricsSettled ? (
      <span className="text-xs text-text-tertiary" data-testid={`chart-unavailable-${id}`}>
        —
      </span>
    ) : (
      <span className="flex items-center gap-2" data-testid={`chart-loading-${id}`}>
        <span className="h-7 animate-pulse rounded bg-surface-600/70" style={{ width }} />
        <span className="text-xs text-text-tertiary">Collecting…</span>
      </span>
    );

  const rows = [
    { key: "Status", value: <Badge tone={instanceStatusTone(instance.status)}><span className="inline-flex items-center gap-1"><InstanceStatusIcon status={instance.status} />{instance.status}</span></Badge> },
    { key: "Type", value: instance.type === "container" ? "Container" : "Virtual machine" },
    ...(instance.location && instance.location !== "none"
      ? [{ key: "Cluster member", value: <Link to={`/members/${encodeURIComponent(instance.location)}`} className="text-accent-400 hover:underline">{instance.location}</Link> }]
      : []),
    { key: "Created", value: new Date(instance.created_at).toLocaleString() },
    { key: "Last used", value: instance.last_used_at ? new Date(instance.last_used_at).toLocaleString() : "Never" },
    { key: "Profiles", value: instance.profiles.join(", ") || "—" },
    ...(ips.length > 0
      ? ips.map((ip) => ({
          id: `ip-${ip}`,
          key: "IP address",
          value: (
            <span className="inline-flex items-center gap-1.5">
              <span className="font-mono text-xs">{ip}</span>
              <CopyButton value={ip} label="IP address" dataTestId={`copy-ip-${ip}`} />
            </span>
          ),
        }))
      : [{ key: "IP addresses", value: "—" }]),
    { key: "Memory limit", value: instance.config["limits.memory"] ?? "—" },
    { key: "CPU limit", value: instance.config["limits.cpu"] ?? "—" },
    {
      id: "cpu-usage",
      key: "CPU usage",
      value:
        live && live.cpu.length > 0 ? (
          <span className="flex items-center gap-2">
            <Sparkline points={live.cpu.map((p) => p.value)} />
            <span className="text-xs text-text-secondary">{live.cpu[live.cpu.length - 1]!.value.toFixed(1)}%</span>
          </span>
        ) : (
          chartPending("cpu")
        ),
    },
    {
      id: "memory-usage",
      key: "Memory usage",
      value:
        live && live.memory.length > 0 ? (
          <span className="flex items-center gap-2">
            <Sparkline points={live.memory.map((p) => p.value)} color="#58a6ff" />
            <span className="text-xs text-text-secondary">
              {formatBytes(live.memory[live.memory.length - 1]!.value)}
              {instance.config["limits.memory"]
                ? ` / ${instance.config["limits.memory"]}`
                : hostMemoryTotal !== null
                  ? ` / ${formatBytes(hostMemoryTotal)}`
                  : ""}
            </span>
          </span>
        ) : (
          chartPending("memory")
        ),
    },
    {
      id: "network-usage",
      key: "Network",
      value:
        live && live.netRx.length > 0 ? (
          <span className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2">
              <Sparkline points={live.netRx.map((p) => p.value)} color="#d29922" width={100} />
              <span className="text-xs text-text-secondary">↓ {formatBytes(live.netRx[live.netRx.length - 1]!.value)}/s</span>
            </span>
            <span className="flex items-center gap-2">
              <Sparkline points={live.netTx.map((p) => p.value)} color="#bc8cff" width={100} />
              <span className="text-xs text-text-secondary">↑ {formatBytes(live.netTx[live.netTx.length - 1]!.value)}/s</span>
            </span>
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-3">
            {chartPending("net-rx", 100)}
            {chartPending("net-tx", 100)}
          </span>
        ),
    },
    {
      id: "disk-usage",
      key: "Disk usage",
      value: live?.disk ? (
        <span className="flex items-center gap-2">
          {live.disk.total !== undefined && (
            <span className="h-1.5 w-32 overflow-hidden rounded bg-surface-600">
              <span className="block h-full bg-accent-500" style={{ width: `${Math.min(100, (live.disk.usage / live.disk.total) * 100)}%` }} />
            </span>
          )}
          <span className="text-xs text-text-secondary">
            {formatBytes(live.disk.usage)}
            {live.disk.total !== undefined ? ` / ${formatBytes(live.disk.total)}` : " used"}
          </span>
        </span>
      ) : (
        chartPending("disk", 128)
      ),
    },
  ];

  return (
    <div data-testid="overview-tab">
      <InstanceProblem instance={instance} />
      <KeyValueTable rows={rows} />
      {instance.description && <p className="mt-2 border-t border-border px-3 py-2 text-sm text-text-secondary">{instance.description}</p>}
    </div>
  );
}
