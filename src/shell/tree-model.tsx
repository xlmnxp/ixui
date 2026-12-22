import { Link } from "react-router-dom";
import { Activity, BookOpen, Boxes, Bug, Check, ExternalLink, Folder, KeyRound, ListTodo, Server, Gauge, History, Settings, SlidersHorizontal, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import type { TreeNode } from "../components/tree";
import { Tooltip } from "../components/tooltip";
import { CreateInstanceIcon } from "../components/create-instance-icon";
import { ALL_PROJECTS } from "../api/client";
import type { ClusterMember, Instance } from "../api/types";
import { InstanceIcon } from "./instance-icon";

export interface TreeParams {
  project: string;
  members: ClusterMember[];
  instancesByMember: Record<string, Instance[]>;
  unassigned: Instance[];
  onCreate?: (targetMember?: string) => void;
  onInstanceMenu?: (instance: Instance, e: ReactMouseEvent) => void;
  /** The identities API is not part of every server. */
  showIdentities?: boolean;
}

const instanceNode = (i: Instance, onMenu?: TreeParams["onInstanceMenu"]): TreeNode => ({
  id: `instance-${i.name}`,
  onContextMenu: onMenu
    ? (e) => {
        e.preventDefault();
        onMenu(i, e);
      }
    : undefined,
  label: (
    <span className="flex items-center gap-2">
      <InstanceIcon status={i.status} type={i.type} />
      <Link tabIndex={-1} to={`/instances/${i.name}?project=${encodeURIComponent(i.project)}`}>{i.name}</Link>
    </span>
  ),
});

export function buildTree({ project, members, instancesByMember, unassigned, onCreate, onInstanceMenu, showIdentities = false }: TreeParams): TreeNode[] {
  const isAll = project === ALL_PROJECTS;

  const createAction = (testId: string, target?: string): ReactNode => (
    <Tooltip label={target ? `New instance on ${target}` : "New instance"} side="top">
      <button
        tabIndex={-1}
        data-testid={testId}
        onClick={(e) => { e.stopPropagation(); onCreate?.(target); }}
        className="rounded p-0.5 text-text-tertiary hover:bg-surface-600 hover:text-text-primary"
        aria-label={target ? `New instance on ${target}` : "New instance"}
      >
        <CreateInstanceIcon size={13} />
      </button>
    </Tooltip>
  );

  const memberNodes: TreeNode[] = [...members]
    .sort((a, b) => a.server_name.localeCompare(b.server_name))
    .map((m) => ({
      id: `member-${m.server_name}`,
      action: createAction(`tree-create-${m.server_name}`, m.server_name),
      label: (
        <span className="flex items-center gap-2">
          <span className="relative inline-flex">
            <Server size={15} className={m.status !== "Online" && m.status !== "Evacuated" ? "text-text-tertiary/50" : "text-text-secondary"} />
            {m.status === "Online" && (
              <span className="absolute -right-1 bottom-0 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-success">
                <Check size={6} className="text-white" strokeWidth={3} />
              </span>
            )}
            {m.status === "Evacuated" && (
              <span className="absolute -right-1 bottom-0 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-warning">
                <TriangleAlert size={6} className="text-white" />
              </span>
            )}
          </span>
          <Link tabIndex={-1} to={`/members/${m.server_name}`}>{m.server_name}</Link>
        </span>
      ),
      children: (instancesByMember[m.server_name] ?? [])
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((i) => instanceNode(i, onInstanceMenu)),
    }));

  if (unassigned.length > 0) {
    const unassignedNodes = [...unassigned]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((i) => instanceNode(i, onInstanceMenu));
    // On a standalone server every instance is "unassigned"; skip the bucket
    // and list instances directly under the project.
    if (members.length === 0) {
      memberNodes.push(...unassignedNodes);
    } else {
      memberNodes.push({
        id: "unassigned",
        label: <span className="text-text-tertiary">unassigned</span>,
        children: unassignedNodes,
      });
    }
  }

  return [
    {
      id: "dashboard",
      label: (
        <span className="flex items-center gap-2">
          <Gauge size={14} className="text-text-secondary" />
          <Link tabIndex={-1} to="/dashboard">Dashboard</Link>
        </span>
      ),
    },
    {
      id: `project-${project}`,
      action: createAction("tree-create-project"),
      label: (
        <span className="flex items-center gap-2">
          <Folder size={14} className="text-text-secondary" />
          <Link tabIndex={-1} to="/">{isAll ? "All projects" : project}</Link>
        </span>
      ),
      children: memberNodes,
    },
    {
      id: "network-acls",
      label: (
        <span className="flex items-center gap-2">
          <ShieldCheck size={14} className="text-text-secondary" />
          <Link tabIndex={-1} to="/network-acls">Network ACLs</Link>
        </span>
      ),
    },
    {
      id: "system",
      label: (
        <span className="flex items-center gap-2">
          <SlidersHorizontal size={14} className="text-text-secondary" />
          <span>System</span>
        </span>
      ),
      children: [
        {
          id: "system-projects",
          label: (
            <span className="flex items-center gap-2">
              <Folder size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/projects">Projects</Link>
            </span>
          ),
        },
        {
          id: "admin-settings",
          label: (
            <span className="flex items-center gap-2">
              <Settings size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/settings">Server settings</Link>
            </span>
          ),
        },
        {
          id: "admin-cluster-groups",
          label: (
            <span className="flex items-center gap-2">
              <Boxes size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/cluster-groups">Cluster groups</Link>
            </span>
          ),
        },
        {
          id: "admin-certificates",
          label: (
            <span className="flex items-center gap-2">
              <KeyRound size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/certificates">Certificates</Link>
            </span>
          ),
        },
        ...(showIdentities ? [{
          id: "admin-identities",
          label: (
            <span className="flex items-center gap-2">
              <Users size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/identities">Identities & groups</Link>
            </span>
          ),
        }] : []),
      ],
    },
    {
      id: "administration",
      label: (
        <span className="flex items-center gap-2">
          <Activity size={14} className="text-text-secondary" />
          <span>Monitoring</span>
        </span>
      ),
      children: [
        {
          id: "admin-operations",
          label: (
            <span className="flex items-center gap-2">
              <ListTodo size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/operations">Operations</Link>
            </span>
          ),
        },
        {
          id: "admin-activity",
          label: (
            <span className="flex items-center gap-2">
              <History size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/activity">Activity</Link>
            </span>
          ),
        },
        {
          id: "admin-warnings",
          label: (
            <span className="flex items-center gap-2">
              <TriangleAlert size={14} className="text-text-secondary" />
              <Link tabIndex={-1} to="/warnings">Warnings</Link>
            </span>
          ),
        },
      ],
    },
    {
      id: "documentation",
      label: (
        <span className="flex items-center gap-2">
          <BookOpen size={14} className="text-text-secondary" />
          <a tabIndex={-1} href="/documentation/" target="_blank" rel="noreferrer">Documentation</a>
          <ExternalLink size={12} className="text-text-tertiary" />
        </span>
      ),
    },
    {
      id: "report-bug",
      label: (
        <span className="flex items-center gap-2">
          <Bug size={14} className="text-text-secondary" />
          <a tabIndex={-1} href="https://github.com/xlmnxp/ixui/issues" target="_blank" rel="noreferrer">Report a bug</a>
          <ExternalLink size={12} className="text-text-tertiary" />
        </span>
      ),
    },
  ];
}
