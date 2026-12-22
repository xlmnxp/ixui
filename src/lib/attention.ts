import type { ClusterMember, Instance } from "../api/types";
import type { Warning } from "../api/warnings";
import type { OperationFailure } from "../state/failures";
import type { PoolUsage } from "./pool-usage";
import { parseResource } from "./resource-ref";

export interface AttentionItem {
  id: string;
  tone: "danger" | "warning";
  title: string;
  detail?: string;
  to: string;
}

export interface AttentionInput {
  members: ClusterMember[];
  instances: Instance[];
  failures: OperationFailure[];
  warnings: Warning[];
  usage: PoolUsage[];
}

const POOL_WARNING = 85;
const POOL_DANGER = 95;
const MAX_PER_KIND = 5;

export const usedPercent = (u: PoolUsage): number => (u.total > 0 ? Math.floor((u.used / u.total) * 100) : 0);

const plural = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? "" : "s"}`;
const instanceUrl = (name: string, project: string): string => `/instances/${encodeURIComponent(name)}?project=${encodeURIComponent(project)}`;

function capped(items: AttentionItem[], more: (n: number) => Omit<AttentionItem, "tone">): AttentionItem[] {
  if (items.length <= MAX_PER_KIND) return items;
  return [...items.slice(0, MAX_PER_KIND), { tone: items[0]!.tone, ...more(items.length - MAX_PER_KIND) }];
}

/** Everything an administrator should look at now, most serious first. */
export function buildAttention({ members, instances, failures, warnings, usage }: AttentionInput): AttentionItem[] {
  const offline = new Set(members.filter((m) => m.status === "Offline").map((m) => m.server_name));

  const memberItems = members.flatMap((m): AttentionItem[] => {
    const to = `/members/${encodeURIComponent(m.server_name)}`;
    if (offline.has(m.server_name)) {
      const affected = instances.filter((i) => i.location === m.server_name).length;
      const detail = [m.message, affected > 0 ? `${plural(affected, "instance")} on it cannot be reached` : ""].filter(Boolean).join(" · ");
      return [{ id: `member-${m.server_name}`, tone: "danger", title: `${m.server_name} is offline`, detail, to }];
    }
    if (m.status === "Online") return [];
    return [{ id: `member-${m.server_name}`, tone: "warning", title: `${m.server_name} is ${m.status.toLowerCase()}`, detail: m.message, to }];
  });

  // Instances on an offline member all report "Error"; the member entry covers them.
  const errored = instances.filter((i) => i.status === "Error" && !offline.has(i.location ?? ""));
  const failureOf = (i: Instance) => failures.find((f) => f.instance === i.name && f.project === i.project);
  const instanceItems = errored.map((i): AttentionItem => ({
    id: `instance-${i.project}/${i.name}`, tone: "danger", title: `${i.name} is in an error state`, detail: failureOf(i)?.err, to: instanceUrl(i.name, i.project),
  }));

  const explained = new Set(errored.map(failureOf));
  const failureItems = failures.filter((f) => !explained.has(f)).map((f): AttentionItem => ({
    id: `failure-${f.id}-${f.instance}`, tone: "warning", title: `${f.description} failed on ${f.instance}`, detail: f.err, to: instanceUrl(f.instance, f.project),
  }));

  const poolItems = usage.filter((u) => usedPercent(u) >= POOL_WARNING).map((u): AttentionItem => ({
    id: `pool-${u.pool}-${u.member ?? ""}`,
    tone: usedPercent(u) >= POOL_DANGER ? "danger" : "warning",
    title: `Storage pool ${u.pool} is ${usedPercent(u)}% full${u.member ? ` on ${u.member}` : ""}`,
    to: "/?tab=storage",
  }));

  const warningItems = warnings
    .filter((w) => w.status === "new" && !(offline.size > 0 && w.type === "Offline cluster member"))
    .map((w): AttentionItem => {
      const resource = parseResource(w.entity_url);
      return { id: `warning-${w.uuid}`, tone: w.severity === "high" ? "danger" : "warning", title: resource ? `${w.type}: ${resource.name}` : w.type, detail: w.last_message, to: "/warnings" };
    });

  const items = [
    ...memberItems,
    ...capped(instanceItems, (n) => ({ id: "instances-more", title: `${n} more ${n === 1 ? "instance" : "instances"} in an error state`, to: "/?tab=instances&status=Error" })),
    ...poolItems,
    ...capped(failureItems, (n) => ({ id: "failures-more", title: plural(n, "more failed action"), to: "/activity" })),
    ...capped(warningItems, (n) => ({ id: "warnings-more", title: plural(n, "more warning"), to: "/warnings" })),
  ];
  return [...items.filter((i) => i.tone === "danger"), ...items.filter((i) => i.tone === "warning")];
}
