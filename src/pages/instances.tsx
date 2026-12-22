import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { instancesApi } from "../api";
import { useStore } from "../state/store";
import { currentProjectStore } from "../state/projects";
import { instancesStore, instancesLoadingStore, loadInstances } from "../state/instances";
import { ALL_PROJECTS } from "../api/client";
import { Table } from "../components/table";
import type { Column } from "../components/table";
import { Badge } from "../components/badge";

import { displayStatus, instanceIps, instanceStatusTone, ipSummary } from "../lib/instance-status";
import { InstanceIcon, InstanceStatusIcon } from "../shell/instance-icon";
import { Button } from "../components/button";
import { Input } from "../components/input";
import { Select } from "../components/select";
import { ConfirmDialog } from "../components/confirm-dialog";
import { EmptyState } from "../components/empty-state";
import { Loading } from "../components/loading";
import { PageBar } from "../components/page-bar";
import type { BarState } from "../components/page-bar";
import { toast } from "../components/toast";
import { waitForResult } from "../lib/operation-result";
import { Camera, Copy as CopyIcon, Upload, Play, Square, RotateCw, Snowflake, Trash2, Eye, X } from "lucide-react";
import { CreateInstanceIcon } from "../components/create-instance-icon";
import type { AsyncResponse, Instance, InstanceStateInfo } from "../api/types";
import { CopyInstanceDialog } from "../components/instance-dialogs";
import { ImportBackupDialog } from "../components/import-backup-dialog";

type Action = "start" | "stop" | "restart" | "freeze" | "unfreeze";

type FilterKey = "q" | "status" | "type" | "member";

const instanceUrl = (i: Instance): string => `/instances/${encodeURIComponent(i.name)}?project=${encodeURIComponent(i.project)}`;

/** Problems first, then by name; a column sort chosen by the user overrides this. */
const byUrgency = (a: Instance, b: Instance): number =>
  Number(b.status === "Error") - Number(a.status === "Error") || a.name.localeCompare(b.name);

const keyOf = (i: Instance): string => `${i.project}/${i.name}`;

/** Run `fn` for every instance and wait for its operation. Reports failures in one toast and returns the instances that succeeded. */
async function runForEach(
  verb: string,
  targets: Instance[],
  fn: (i: Instance) => Promise<AsyncResponse | null>,
): Promise<Instance[]> {
  const results = await Promise.allSettled(targets.map(async (i) => waitForResult(await fn(i), "failed")));
  const failed = results.flatMap((r, idx) => (r.status === "rejected" ? [{ name: targets[idx]!.name, err: r.reason as unknown }] : []));
  const succeeded = targets.filter((_, idx) => results[idx]!.status === "fulfilled");
  if (failed.length === 0) return succeeded;
  const detail = failed.map((f) => `${f.name}: ${f.err instanceof Error ? f.err.message : "failed"}`).join("; ");
  toast("danger", `${verb} failed for ${failed.length} of ${targets.length} — ${detail}`);
  return succeeded;
}

const snapshotName = (): string => `snap-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`;

export function InstancesPage({ location, onCreate, registerBar }: { location?: string; onCreate?: () => void; registerBar?: (bar: BarState | null) => void } = {}) {
  const project = useStore(currentProjectStore);
  const instances = useStore(instancesStore);
  const instancesLoading = useStore(instancesLoadingStore);
  const navigate = useNavigate();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"stop" | "restart" | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [copySource, setCopySource] = useState<Instance | null>(null);
  const [ipMap, setIpMap] = useState<Record<string, { label: string; ips: string[] }>>({});

  // Filters live in the URL, so a filtered list can be bookmarked and shared.
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "";
  const type = searchParams.get("type") ?? "";
  const member = location === undefined ? (searchParams.get("member") ?? "") : "";
  const filtering = [urlQuery, status, type, member].some(Boolean);
  const setFilters = useCallback(
    (changes: Partial<Record<FilterKey, string>>) =>
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      }, { replace: true }),
    [setSearchParams],
  );

  // The text box keeps its own state, because the router may apply URL changes a moment later.
  const [query, setQuery] = useState(urlQuery);
  const sentQuery = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery === sentQuery.current) return;
    sentQuery.current = urlQuery;
    setQuery(urlQuery);
  }, [urlQuery]);
  const changeQuery = (value: string) => {
    setQuery(value);
    sentQuery.current = value.trim();
    setFilters({ q: value.trim() });
  };
  const clearFilters = () => {
    setQuery("");
    sentQuery.current = "";
    setFilters({ q: "", status: "", type: "", member: "" });
  };

  const scoped = useMemo(
    () => Object.values(instances).filter((i) => (project === ALL_PROJECTS || i.project === project) && (location === undefined || i.location === location)).sort(byUrgency),
    [instances, project, location]
  );

  useEffect(() => {
    void loadInstances(project);
  }, [project]);

  const instanceNames = useMemo(() => scoped.map((i) => i.name).sort().join(","), [scoped]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all(
      scoped.map(async (instance) => {
        try {
          const state = await instancesApi.state(instance.name, instance.project);
          const { ipv4, ipv6, extra } = ipSummary(state as InstanceStateInfo | null);
          const parts = [ipv4, ipv6].filter((ip): ip is string => ip !== undefined);
          const label = parts.length > 0 ? parts.join(", ") + (extra > 0 ? ` +${extra} more` : "") : "—";
          return [keyOf(instance), { label, ips: instanceIps(state as InstanceStateInfo | null) }] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: typeof ipMap = {};
      for (const e of entries) if (e) next[e[0]] = e[1];
      setIpMap(next);
    });
    return () => { cancelled = true; };
  }, [instanceNames]);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return scoped.filter((i) =>
      (!status || displayStatus(i.status) === status) &&
      (!type || i.type === type) &&
      (!member || i.location === member) &&
      (!text || i.name.toLowerCase().includes(text) || (ipMap[keyOf(i)]?.ips ?? []).some((ip) => ip.toLowerCase().includes(text))));
  }, [scoped, query, status, type, member, ipMap]);

  // Only rows on screen count as selected, so a bulk action never touches a hidden instance.
  const selected = useMemo(() => visible.filter((i) => selectedKeys.includes(keyOf(i))), [visible, selectedKeys]);

  const options = (values: (string | undefined)[], current: string): string[] =>
    [...new Set([...values, current])].filter((v): v is string => Boolean(v) && v !== "none").sort();
  const statuses = options(scoped.map((i) => displayStatus(i.status)), status);
  const memberNames = location === undefined ? options(scoped.map((i) => i.location), member) : [];

  const withBusy = useCallback(async (targets: Instance[], work: () => Promise<void>) => {
    const keys = targets.map(keyOf);
    setBusy((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, true])) }));
    try {
      await work();
    } finally {
      setBusy((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, false])) }));
    }
  }, []);

  const runAction = useCallback(
    (action: Action, targets: Instance[]) =>
      withBusy(targets, async () => {
        const verb = action[0]!.toUpperCase() + action.slice(1);
        const done = await runForEach(verb, targets, (i) => instancesApi.setState(i.name, action, false, i.project));
        if (done.length > 0) toast("success", `${verb} completed for ${done.length === 1 ? done[0]!.name : `${done.length} instances`}`);
      }),
    [withBusy],
  );

  const runSnapshot = useCallback(
    (targets: Instance[]) =>
      withBusy(targets, async () => {
        const snap = snapshotName();
        const done = await runForEach("Snapshot", targets, (i) => instancesApi.createSnapshot(i.name, snap, false, i.project));
        if (done.length > 0) toast("success", `Created snapshot ${snap} for ${done.length} instance(s)`);
      }),
    [withBusy],
  );

  // One instance stops on the first click; several at once need a confirmation.
  const requestAction = useCallback(
    (action: "stop" | "restart", targets: Instance[]) => {
      if (targets.length > 1) setConfirmAction(action);
      else void runAction(action, targets);
    },
    [runAction],
  );

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      const deleted = await runForEach("Delete", selected, (i) => instancesApi.delete(i.name, i.project));
      if (deleted.length > 0) toast("success", `Deleted ${deleted.length} instance(s)`);
      const gone = new Set(deleted.map(keyOf));
      setSelectedKeys((prev) => prev.filter((key) => !gone.has(key)));
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const columns: Column<Instance>[] = [
    ...(project === ALL_PROJECTS
      ? [{ key: "project", header: "Project", sortValue: (i: Instance) => i.project, render: (i: Instance) => <span className="text-text-secondary">{i.project}</span> }]
      : []),
    {
      key: "name", header: "Name", sortValue: (i) => i.name,
      render: (i) => (
        <span className="flex items-center gap-2 font-medium">
          <InstanceIcon status={i.status} type={i.type} />
          <Link to={instanceUrl(i)} onClick={(e) => e.stopPropagation()} className="hover:underline">{i.name}</Link>
        </span>
      ),
    },
    {
      key: "status", header: "Status", sortValue: (i) => displayStatus(i.status),
      render: (i) => (
        <Badge tone={instanceStatusTone(i.status)}>
          <span className="inline-flex items-center gap-1">
            <InstanceStatusIcon status={i.status} />
            {displayStatus(i.status)}
          </span>
        </Badge>
      ),
    },
    { key: "type", header: "Type", sortValue: (i) => i.type, render: (i) => (i.type === "container" ? "Container" : "VM") },
    ...(memberNames.length > 0
      ? [{ key: "member", header: "Member", sortValue: (i: Instance) => i.location ?? "", render: (i: Instance) => <span className="text-text-secondary">{i.location && i.location !== "none" ? i.location : "—"}</span> }]
      : []),
    {
      key: "ip", header: "IP addresses",
      render: (i) => <span className="text-xs text-text-secondary">{i.status === "Started" || i.status === "Running" ? (ipMap[keyOf(i)]?.label ?? "—") : "—"}</span>,
    },
    {
      key: "actions", header: "", align: "right",
      render: (i) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="ghost" data-testid={`row-overview-${i.name}`} onClick={() => navigate(instanceUrl(i))} aria-label={`Overview ${i.name}`}><Eye size={14} /></Button>
          <Button size="sm" variant="ghost" data-testid={`row-copy-${i.name}`} onClick={() => setCopySource(i)} aria-label={`Copy ${i.name}`}><CopyIcon size={14} /></Button>
          {i.status !== "Started" && i.status !== "Running" && (
            <Button size="sm" variant="ghost" disabled={busy[keyOf(i)] ?? false} data-testid={`row-start-${i.name}`} onClick={() => runAction("start", [i])}><Play size={14} /> Start</Button>
          )}
          {(i.status === "Started" || i.status === "Running" || i.status === "Frozen") && (
            <Button size="sm" variant="ghost" disabled={busy[keyOf(i)] ?? false} data-testid={`row-stop-${i.name}`} onClick={() => runAction("stop", [i])}><Square size={14} /> Stop</Button>
          )}
        </div>
      ),
    },
  ];

  const actionDisabled = selected.length === 0;
  const selectedNames = selected.map((i) => i.name).join(", ");
  const stillRunning = selected.filter((i) => i.status !== "Stopped" && i.status !== "Error").map((i) => i.name).join(", ");

  const barActions = useMemo(
    () => [
      ...(onCreate ? [<Button key="create" size="sm" onClick={onCreate} data-testid="action-create"><CreateInstanceIcon size={14} /> Create instance</Button>] : []),
      <Button key="import" size="sm" variant="secondary" data-testid="action-import" onClick={() => setImportOpen(true)}><Upload size={14} /> Import</Button>,
      <Button key="start" size="sm" variant="secondary" disabled={actionDisabled} data-testid="action-start" onClick={() => runAction("start", selected)}><Play size={14} /> Start</Button>,
      <Button key="stop" size="sm" variant="secondary" disabled={actionDisabled} data-testid="action-stop" onClick={() => requestAction("stop", selected)}><Square size={14} /> Stop</Button>,
      <Button key="restart" size="sm" variant="secondary" disabled={actionDisabled} data-testid="action-restart" onClick={() => requestAction("restart", selected)}><RotateCw size={14} /> Restart</Button>,
      <Button key="freeze" size="sm" variant="secondary" disabled={actionDisabled} data-testid="action-freeze" onClick={() => runAction("freeze", selected)}><Snowflake size={14} /> Freeze</Button>,
      <Button key="snapshot" size="sm" variant="secondary" disabled={actionDisabled} data-testid="action-snapshot" onClick={() => runSnapshot(selected)}><Camera size={14} /> Snapshot</Button>,
      <Button key="delete" size="sm" variant="danger" disabled={actionDisabled} data-testid="action-delete" onClick={() => setDeleteOpen(true)}><Trash2 size={14} /> Delete</Button>,
    ],
    [onCreate, actionDisabled, selected, runAction, requestAction, runSnapshot, setDeleteOpen]
  );

  useEffect(() => {
    registerBar?.({ title: "Instances", actions: barActions });
    return () => registerBar?.(null);
  }, [registerBar, barActions]);

  const filterBar = (
    <div role="search" className="sticky top-0 z-10 flex h-11 items-center gap-2 overflow-x-auto border-b border-border bg-surface-900 px-3" data-testid="instance-filters">
      <Input type="search" aria-label="Filter instances" placeholder="Name or IP address" className="w-56" data-testid="filter-q" value={query} onChange={(e) => changeQuery(e.target.value)} />
      <Select aria-label="Status" data-testid="filter-status" value={status} onChange={(e) => setFilters({ status: e.target.value })}>
        <option value="">Any status</option>
        {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
      </Select>
      <Select aria-label="Type" data-testid="filter-type" value={type} onChange={(e) => setFilters({ type: e.target.value })}>
        <option value="">Any type</option>
        <option value="container">Container</option>
        <option value="virtual-machine">VM</option>
      </Select>
      {memberNames.length > 0 && (
        <Select aria-label="Member" data-testid="filter-member" value={member} onChange={(e) => setFilters({ member: e.target.value })}>
          <option value="">Any member</option>
          {memberNames.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
      )}
      {filtering && <Button size="sm" variant="ghost" className="shrink-0" data-testid="filters-clear" onClick={clearFilters}><X size={14} /> Clear</Button>}
      <span role="status" className="ml-auto shrink-0 text-xs text-text-secondary" data-testid="instance-count">
        {filtering ? `${visible.length} of ${scoped.length}` : scoped.length} {scoped.length === 1 ? "instance" : "instances"}
      </span>
    </div>
  );

  return (
    <div data-testid="instances-page">
      {!registerBar && <PageBar title="Instances" actions={barActions} />}

      {instancesLoading && scoped.length === 0 ? (
        <Loading dataTestId="instances-loading" label="Loading instances…" />
      ) : scoped.length === 0 ? (
        <EmptyState
          title="No instances"
          description="Create your first instance to get started."
          action={onCreate && <Button size="sm" onClick={onCreate} data-testid="action-create-empty"><CreateInstanceIcon size={14} /> Create instance</Button>}
        />
      ) : visible.length === 0 ? (
        <>
          {filterBar}
          <EmptyState
            title="No instances match these filters"
            action={<Button size="sm" variant="secondary" data-testid="filters-clear-empty" onClick={clearFilters}><X size={14} /> Clear filters</Button>}
          />
        </>
      ) : (
        <>
        {filterBar}
        <Table
          persistKey="instances"
          stickyHeaderOffset={44}
          columns={columns}
          rows={visible}
          rowKey={keyOf}
          selectedKeys={selected.map(keyOf)}
          onSelectionChange={setSelectedKeys}
          onRowClick={(i) => navigate(instanceUrl(i))}
        />
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete instances"
        body={`This will permanently delete ${selected.length} instance(s): ${selectedNames}. This cannot be undone.${stillRunning ? ` Still running, so these must be stopped first: ${stillRunning}.` : ""}`}
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <ConfirmDialog
        open={confirmAction !== null}
        title={`${confirmAction === "restart" ? "Restart" : "Stop"} ${selected.length} instances`}
        body={`This will ${confirmAction ?? "stop"}: ${selectedNames}.`}
        confirmLabel={confirmAction === "restart" ? "Restart" : "Stop"}
        tone="danger"
        onConfirm={() => {
          if (confirmAction) void runAction(confirmAction, selected);
          setConfirmAction(null);
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ImportBackupDialog open={importOpen} onClose={() => setImportOpen(false)} />

      <CopyInstanceDialog open={copySource !== null} onClose={() => setCopySource(null)} name={copySource?.name ?? ""} project={copySource?.project} defaultPool={copySource?.devices.root?.pool} />
    </div>
  );
}
