import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { clusterApi, infraApi, serverApi, warningsApi } from "../api";
import { ALL_PROJECTS, ApiError } from "../api/client";
import type { ClusterMember, ServerInfo } from "../api/types";
import type { Warning } from "../api/warnings";
import { Badge } from "../components/badge";
import { KeyValueTable } from "../components/key-value-table";
import { Loading } from "../components/loading";
import { PageBar } from "../components/page-bar";
import { ResourceLink } from "../components/resource-link";
import { buildAttention, usedPercent } from "../lib/attention";
import type { AttentionItem } from "../lib/attention";
import { formatBytes } from "../lib/format";
import { displayStatus } from "../lib/instance-status";
import { loadPoolUsage } from "../lib/pool-usage";
import type { PoolUsage } from "../lib/pool-usage";
import { operationTargets } from "../lib/resource-ref";
import { failuresStore } from "../state/failures";
import { instancesStore } from "../state/instances";
import { operationsStore } from "../state/operations";
import { currentProjectStore } from "../state/projects";
import { useStore } from "../state/store";

const REFRESH_MS = 60_000;

interface DashboardData {
  server: ServerInfo | null;
  members: ClusterMember[];
  warnings: Warning[];
  usage: PoolUsage[];
  counts: { images?: number; profiles?: number; networks?: number; pools?: number };
  /** Checks that could not run, so the page never reports "all fine" by mistake. */
  unchecked: string[];
}

async function loadDashboard(): Promise<DashboardData> {
  const unchecked: string[] = [];
  const attempt = async <T,>(what: string, work: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await work();
    } catch (err) {
      // A restricted user is not allowed to see everything; that is not a failure.
      if (!(err instanceof ApiError && err.status === 403)) unchecked.push(what);
      return undefined;
    }
  };
  const server = (await attempt("server", () => serverApi.info())) ?? null;
  const [members, warnings, pools, images, profiles, networks] = await Promise.all([
    server?.environment.server_clustered ? attempt("cluster members", () => clusterApi.listMembers()) : [],
    attempt("warnings", () => warningsApi.list()),
    attempt("storage", () => infraApi.listPools()),
    infraApi.listImages().catch(() => undefined),
    infraApi.listProfiles().catch(() => undefined),
    infraApi.listNetworks().catch(() => undefined),
  ]);
  const { usage, failed } = await loadPoolUsage(pools ?? [], members ?? []);
  if (failed) unchecked.push("some storage pools");
  return {
    server, members: members ?? [], warnings: warnings ?? [], usage, unchecked,
    counts: { images: images?.length, profiles: profiles?.length, networks: networks?.length, pools: pools?.length },
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-border">
      <h2 className="px-3 py-2 text-xs font-semibold text-text-secondary">{title}</h2>
      {children}
    </section>
  );
}

function AttentionRow({ item }: { item: AttentionItem }) {
  const Icon = item.tone === "danger" ? CircleAlert : TriangleAlert;
  return (
    <li className="flex items-start gap-2.5 px-3 py-2 text-[13px]">
      <Icon size={15} aria-hidden className={`mt-0.5 shrink-0 ${item.tone === "danger" ? "text-danger" : "text-warning"}`} />
      <div className="min-w-0">
        <Link to={item.to} className="font-medium text-text-primary hover:underline">{item.title}</Link>
        {item.detail && <p className="break-words text-xs text-text-secondary">{item.detail}</p>}
      </div>
    </li>
  );
}

function UsageRow({ usage }: { usage: PoolUsage }) {
  const percent = usedPercent(usage);
  const name = usage.member ? `${usage.pool} on ${usage.member}` : usage.pool;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 text-[13px]">
      <span className="w-56 truncate text-text-primary" title={name}>{name}</span>
      <div role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 w-40 overflow-hidden rounded-full bg-surface-600">
        <div className={`h-full ${percent >= 95 ? "bg-danger" : percent >= 85 ? "bg-warning" : "bg-success"}`} style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs text-text-secondary">{percent}% · {formatBytes(usage.used)} of {formatBytes(usage.total)}</span>
    </li>
  );
}

export function DashboardPage() {
  const project = useStore(currentProjectStore);
  const operations = useStore(operationsStore);
  const instances = useStore(instancesStore);
  const failures = useStore(failuresStore);
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => void loadDashboard().then((next) => { if (!cancelled) setData(next); });
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [project]);

  const inProject = (p: string) => project === ALL_PROJECTS || p === project;
  const scoped = Object.values(instances).filter((i) => inProject(i.project));
  const byStatus: Record<string, number> = {};
  for (const i of scoped) byStatus[displayStatus(i.status)] = (byStatus[displayStatus(i.status)] ?? 0) + 1;

  const attention = data
    ? buildAttention({
        members: data.members,
        instances: scoped,
        failures: failures.filter((f) => inProject(f.project)),
        warnings: data.warnings.filter((w) => !w.project || inProject(w.project)),
        usage: data.usage,
      })
    : [];

  const link = (to: string, text: ReactNode) => <Link to={to} className="text-accent-400 hover:underline">{text}</Link>;
  const count = (n: number | undefined, tab: string) => (n === undefined ? "—" : link(`/?tab=${tab}`, n));

  return (
    <div className="flex h-full flex-col" data-testid="dashboard-page">
      <PageBar title="Dashboard" />
      <div className="min-h-0 flex-1 overflow-auto">
        {!data ? (
          <Loading dataTestId="dashboard-loading" label="Loading dashboard…" />
        ) : (
          <>
            <Section title={attention.length > 0 ? `Needs attention (${attention.length})` : "Needs attention"}>
              {attention.length > 0 && (
                <ul className="divide-y divide-border bg-surface-800" data-testid="attention-list">
                  {attention.map((item) => <AttentionRow key={item.id} item={item} />)}
                </ul>
              )}
              {data.unchecked.length > 0 ? (
                <p className="px-3 py-2 text-xs text-text-secondary">Could not check: {data.unchecked.join(", ")}. Trying again every minute.</p>
              ) : attention.length === 0 && (
                <p className="flex items-center gap-2 px-3 pb-3 text-[13px] text-text-primary"><CircleCheck size={15} aria-hidden className="text-success" />Nothing needs attention.</p>
              )}
            </Section>
            <Section title="Overview">
              <KeyValueTable
                dataTestId="dashboard-overview-table"
                rows={[
                  { key: "Hostname", value: data.server?.environment.server ?? "—" },
                  { key: "Version", value: data.server ? `Version ${data.server.environment.server_version}` : "—" },
                  { key: "Project", value: project === ALL_PROJECTS ? "All projects" : project },
                  ...(data.members.length > 0
                    ? [{ key: "Cluster members", value: `${data.members.filter((m) => m.status === "Online").length} of ${data.members.length} online` }]
                    : []),
                  {
                    key: "Instances",
                    value: scoped.length === 0 ? "—" : (
                      <span className="flex flex-wrap gap-x-3">
                        {Object.entries(byStatus).sort(([a], [b]) => a.localeCompare(b)).map(([status, n]) => (
                          <span key={status}>{link(`/?tab=instances&status=${encodeURIComponent(status)}`, `${n} ${status.toLowerCase()}`)}</span>
                        ))}
                      </span>
                    ),
                  },
                  { key: "Images", value: count(data.counts.images, "images") },
                  { key: "Profiles", value: count(data.counts.profiles, "profiles") },
                  { key: "Networks", value: count(data.counts.networks, "networks") },
                  { key: "Storage pools", value: count(data.counts.pools, "storage") },
                ]}
              />
            </Section>
            {data.usage.some((u) => u.total > 0) && (
              <Section title="Storage usage">
                <ul className="divide-y divide-border bg-surface-800">
                  {data.usage.filter((u) => u.total > 0).map((u) => <UsageRow key={`${u.pool}/${u.member ?? ""}`} usage={u} />)}
                </ul>
              </Section>
            )}
          </>
        )}
        <Section title="Recent operations">
          {operations.length === 0 ? (
            <p className="px-3 pb-2 text-xs text-text-tertiary">No operations yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {operations.slice(0, 10).map((op) => {
                const target = operationTargets(op)[0];
                return (
                  <li key={op.id} className="flex items-center gap-3 px-3 py-1.5 text-xs">
                    <Badge tone={op.status === "Running" ? "info" : op.status === "Success" ? "success" : op.status === "Failure" ? "danger" : "warning"}>{op.status}</Badge>
                    <span className="text-text-primary">{op.description}</span>
                    {target && <ResourceLink resource={target} />}
                    {op.err && <span className="min-w-0 truncate text-red-300" title={op.err}>{op.err}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
