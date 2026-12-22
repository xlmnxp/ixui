import type { Operation } from "../api/types";

export interface ResourceRef {
  /** Human name of the resource type, e.g. "Instance". */
  kind: string;
  name: string;
  project: string;
  /** Route of the page that shows it, when ixui has one. */
  to?: string;
}

const PROJECT_TABS: Record<string, [kind: string, tab: string]> = {
  images: ["Image", "images"],
  networks: ["Network", "networks"],
  "network-zones": ["Network zone", "zones"],
  profiles: ["Profile", "profiles"],
  "storage-pools": ["Storage pool", "storage"],
};

function humanize(type: string): string {
  const words = type.replace(/[-_]/g, " ").replace(/s$/, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Turn an API URL such as "/1.0/instances/web1?project=prod" into something to show and link to. */
export function parseResource(url: string | null | undefined): ResourceRef | null {
  if (!url) return null;
  const [path = "", query = ""] = url.split("?");
  let segments: string[];
  try {
    segments = path.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments[0] === "1.0") segments.shift();
  const [type, name, sub, ...rest] = segments;
  if (!type || !name) return null;
  // The daemon leaves the project out of the URL for the default project.
  const project = new URLSearchParams(query).get("project") ?? "default";
  const search = `?project=${encodeURIComponent(project)}`;

  if (type === "instances" || type === "containers" || type === "virtual-machines") {
    const base = `/instances/${encodeURIComponent(name)}`;
    if (sub === "snapshots" && rest[0]) return { kind: "Snapshot", name: `${name}/${rest[0]}`, project, to: `${base}/snapshots${search}` };
    return { kind: "Instance", name, project, to: `${base}${search}` };
  }
  if (type === "cluster" && name === "members" && sub) {
    return { kind: "Cluster member", name: sub, project, to: `/members/${encodeURIComponent(sub)}` };
  }
  if (type === "storage-pools" && sub === "volumes" && rest[1]) {
    return { kind: "Volume", name: rest[1], project, to: "/?tab=storage" };
  }
  if (type === "projects") return { kind: "Project", name, project, to: "/projects" };
  if (type === "network-acls") return { kind: "Network ACL", name, project, to: "/network-acls" };
  const tab = PROJECT_TABS[type];
  if (tab) return { kind: tab[0], name: type === "images" ? name.slice(0, 12) : name, project, to: `/?tab=${tab[1]}` };
  return { kind: humanize(type), name, project };
}

/** The resources an operation affects, instances first, without duplicates. */
export function operationTargets(operation: Operation): ResourceRef[] {
  const resources = operation.resources ?? {};
  const urls = [...(resources.instances ?? []), ...Object.values(resources).flatMap((list) => list ?? [])];
  const targets = new Map<string, ResourceRef>();
  for (const url of urls) {
    const ref = parseResource(url);
    if (ref) targets.set(`${ref.kind}/${ref.project}/${ref.name}`, ref);
  }
  return [...targets.values()];
}
