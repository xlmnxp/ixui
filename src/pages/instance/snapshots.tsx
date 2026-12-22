import { useCallback, useEffect, useState } from "react";
import { Check, RotateCcw, Trash2, X } from "lucide-react";
import { instancesApi } from "../../api";
import type { Instance } from "../../api/types";
import { Table } from "../../components/table";
import type { Column } from "../../components/table";
import { Button } from "../../components/button";
import { Dialog } from "../../components/dialog";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { Input } from "../../components/input";
import { Switch } from "../../components/switch";
import { EmptyState } from "../../components/empty-state";
import { Loading } from "../../components/loading";
import { SnapshotSchedule } from "../../components/snapshot-schedule";
import { toast } from "../../components/toast";
import { waitForResult } from "../../lib/operation-result";

export interface SnapshotsTabProps {
  instanceName: string;
  project?: string;
  registerActions?: (actions: SnapshotsActions | null) => void;
}

export interface SnapshotsActions {
  create: () => void;
}

export function SnapshotsTab({ instanceName, project, registerActions }: SnapshotsTabProps) {
  const [snapshots, setSnapshots] = useState<Instance[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [restoreName, setRestoreName] = useState<string | null>(null);
  const [deleteName, setDeleteName] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [stateful, setStateful] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [schedule, setSchedule] = useState("");
  const [expiry, setExpiry] = useState("");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [hasConfig, setHasConfig] = useState(false);

  useEffect(() => {
    registerActions?.({ create: () => setCreateOpen(true) });
    return () => registerActions?.(null);
  }, [registerActions]);

  useEffect(() => {
    void instancesApi
      .get(instanceName, project)
      .then((i) => {
        setSchedule(i.config["snapshots.schedule"] ?? "");
        setExpiry(i.config["snapshots.expiry"] ?? "");
        setEnabled(Boolean(i.config["snapshots.schedule"] || i.config["snapshots.expiry"]));
        setHasConfig(true);
      })
      .catch(() => {});
  }, [instanceName, project]);

  const saveSchedule = async () => {
    setScheduleBusy(true);
    try {
      const current = await instancesApi.get(instanceName, project);
      const config = { ...current.config };
      if (enabled) {
        const s = schedule.trim();
        const e = expiry.trim();
        if (s) config["snapshots.schedule"] = s;
        else delete config["snapshots.schedule"];
        if (e) config["snapshots.expiry"] = e;
        else delete config["snapshots.expiry"];
      } else {
        delete config["snapshots.schedule"];
        delete config["snapshots.expiry"];
      }
      await waitForResult(await instancesApi.mergeUpdate(instanceName, { config }, project), "Save failed");
      toast("success", enabled ? "Snapshot schedule saved" : "Automatic snapshots disabled");
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Save failed");
    } finally {
      setScheduleBusy(false);
    }
  };

  const refresh = useCallback(() => {
    void instancesApi
      .listSnapshots(instanceName, project)
      .then((list) => setSnapshots(list))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [instanceName, project]);

  useEffect(refresh, [refresh]);

  const create = async () => {
    setBusy(true);
    try {
      await waitForResult(await instancesApi.createSnapshot(instanceName, name.trim(), stateful, project), "Create failed");
      toast("success", `Snapshot ${name} created`);
      setCreateOpen(false);
      setName("");
      refresh();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Create failed");
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!restoreName) return;
    setBusy(true);
    try {
      await waitForResult(await instancesApi.restoreSnapshot(instanceName, restoreName, project), "Restore failed");
      toast("success", `Restored ${restoreName}`);
      refresh();
      setRestoreName(null);
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Restore failed");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleteName) return;
    setBusy(true);
    try {
      await waitForResult(await instancesApi.deleteSnapshot(instanceName, deleteName, project), "Delete failed");
      toast("success", `Deleted snapshot ${deleteName}`);
      refresh();
      setDeleteName(null);
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<Instance>[] = [
    { key: "name", header: "Name", sortValue: (s) => s.name, render: (s) => s.name },
    { key: "created", header: "Created", render: (s) => new Date(s.created_at).toLocaleString() },
    {
      key: "actions", header: "", align: "right",
      render: (s) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" data-testid={`snap-restore-${s.name}`} onClick={() => setRestoreName(s.name)}><RotateCcw size={14} /> Restore</Button>
          <Button size="sm" variant="ghost" data-testid={`snap-delete-${s.name}`} onClick={() => setDeleteName(s.name)}><Trash2 size={14} /> Delete</Button>
        </div>
      ),
    },
  ];

  const restoreCreated = snapshots.find((s) => s.name === restoreName)?.created_at;

  if (!loaded) return <Loading dataTestId="snapshots-tab" label="Loading snapshots…" />;

  return (
    <div className="space-y-4" data-testid="snapshots-tab">
      {hasConfig && (
        <SnapshotSchedule
          schedule={schedule}
          expiry={expiry}
          enabled={enabled}
          busy={scheduleBusy}
          onScheduleChange={setSchedule}
          onExpiryChange={setExpiry}
          onEnabledChange={setEnabled}
          onSave={() => void saveSchedule()}
        />
      )}

      {snapshots.length === 0 ? (
        <EmptyState title="No snapshots" description="Snapshots let you roll back to a previous state." />
      ) : (
        <Table columns={columns} rows={snapshots} rowKey={(s) => s.name} />
      )}

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Create snapshot" footer={
        <>
          <Button variant="secondary" onClick={() => setCreateOpen(false)}><X size={14} /> Cancel</Button>
          <Button onClick={create} loading={busy} data-testid="snap-create-submit"><Check size={14} /> Create</Button>
        </>
      }>
        <div className="space-y-3">
          <Input label="Name" name="snap-name" placeholder="pre-upgrade" data-testid="snap-name" value={name} onChange={(e) => setName(e.target.value)} />
          <Switch checked={stateful} onChange={setStateful} label="Stateful (include running state)" />
        </div>
      </Dialog>

      <ConfirmDialog
        open={restoreName !== null}
        title={`Restore snapshot ${restoreName ?? ""}`}
        body={`${instanceName} will return to its state from ${restoreCreated ? new Date(restoreCreated).toLocaleString() : "this snapshot"}. Changes made since then will be lost. A running instance is stopped during the restore.`}
        confirmLabel="Restore"
        tone="danger"
        loading={busy}
        onConfirm={restore}
        onCancel={() => setRestoreName(null)}
      />

      <ConfirmDialog
        open={deleteName !== null}
        title={`Delete snapshot ${deleteName ?? ""}`}
        body={`This permanently deletes snapshot ${deleteName ?? ""} of ${instanceName}. This cannot be undone.`}
        confirmLabel="Delete"
        tone="danger"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleteName(null)}
      />
    </div>
  );
}
