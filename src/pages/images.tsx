import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, List, Plus, Trash2, X } from "lucide-react";
import { infraApi } from "../api";
import type { Image, ImageAlias } from "../api/types";
import { Table } from "../components/table";
import type { Column } from "../components/table";
import { Button } from "../components/button";
import { Dialog } from "../components/dialog";
import { ConfirmDialog } from "../components/confirm-dialog";
import { Input } from "../components/input";
import { PullImageDialog } from "../components/pull-image-dialog";
import { EmptyState } from "../components/empty-state";
import { Loading } from "../components/loading";
import { Window } from "../components/window";
import { PageBar } from "../components/page-bar";
import type { BarState } from "../components/page-bar";
import { toast } from "../components/toast";
import { useTargetProject } from "../components/use-target-project";
import { projectColumns, useProjectScope } from "../lib/project-scope";
import { waitForResult } from "../lib/operation-result";
import { deleteEach } from "../lib/bulk-delete";
import { formatBytes } from "../lib/format";

const imageKey = (i: Image): string => (i.project ? `${i.project}/${i.fingerprint}` : i.fingerprint);

export function ImagesPage({ registerBar }: { registerBar?: (bar: BarState | null) => void } = {}) {
  const scope = useProjectScope();
  const aliasProject = useTargetProject();
  const [images, setImages] = useState<Image[]>([]);
  const [pullOpen, setPullOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Image | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [deleteManyOpen, setDeleteManyOpen] = useState(false);
  const [deletingMany, setDeletingMany] = useState(false);
  const [aliasesOpen, setAliasesOpen] = useState(false);
  const [aliases, setAliases] = useState<ImageAlias[]>([]);
  const [aliasCreateOpen, setAliasCreateOpen] = useState(false);
  const [aliasName, setAliasName] = useState("");
  const [aliasTarget, setAliasTarget] = useState("");
  const [aliasBusy, setAliasBusy] = useState(false);
  const [aliasDelete, setAliasDelete] = useState<ImageAlias | null>(null);
  const [loading, setLoading] = useState(true);
  const [aliasesLoading, setAliasesLoading] = useState(false);

  const refresh = useCallback(() => {
    void infraApi.listImages().then(setImages).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const refreshAliases = useCallback(() => {
    setAliasesLoading(true);
    void infraApi.listAliases(aliasProject.project).then(setAliases).catch(() => {}).finally(() => setAliasesLoading(false));
  }, [aliasProject.project]);

  useEffect(refresh, [refresh]);

  useEffect(() => {
    if (aliasesOpen) refreshAliases();
  }, [aliasesOpen, refreshAliases]);

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await waitForResult(await infraApi.deleteImage(deleteTarget.fingerprint, deleteTarget.project), "Delete failed");
      toast("success", "Image deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Delete failed");
    }
  };

  const removeMany = async () => {
    setDeletingMany(true);
    try {
      const targets = new Map(images.map((o) => [imageKey(o), o]));
      const left = await deleteEach("image", selectedKeys.filter((key) => targets.has(key)), (key) => infraApi.deleteImage(targets.get(key)!.fingerprint, targets.get(key)!.project), (key) => targets.get(key)!.fingerprint.slice(0, 12));
      setSelectedKeys(left);
      refresh();
    } finally {
      setDeletingMany(false);
      setDeleteManyOpen(false);
    }
  };

  const createAlias = async () => {
    setAliasBusy(true);
    try {
      await infraApi.createAlias({ name: aliasName.trim(), target: aliasTarget.trim() }, aliasProject.project);
      toast("success", `Alias ${aliasName.trim()} created`);
      setAliasCreateOpen(false);
      setAliasName("");
      setAliasTarget("");
      refreshAliases();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Create failed");
    } finally {
      setAliasBusy(false);
    }
  };

  const removeAlias = async () => {
    if (!aliasDelete) return;
    try {
      await infraApi.deleteAlias(aliasDelete.name, aliasProject.project);
      toast("success", "Alias deleted");
      setAliasDelete(null);
      refreshAliases();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Delete failed");
    }
  };

  const aliasValid = aliasName.trim() !== "" && aliasTarget.trim() !== "";

  const columns: Column<Image>[] = [
    ...projectColumns<Image>(scope),
    { key: "name", header: "Description", sortValue: (i) => i.description, render: (i) => i.description || i.filename },
    { key: "fingerprint", header: "Fingerprint", render: (i) => <span className="font-mono text-xs">{i.fingerprint.slice(0, 12)}</span> },
    { key: "type", header: "Type", render: (i) => (i.type === "container" ? "Container" : "VM") },
    { key: "size", header: "Size", align: "right", sortValue: (i) => i.size, render: (i) => formatBytes(i.size) },
    { key: "created", header: "Created", render: (i) => new Date(i.created_at).toLocaleDateString() },
    {
      key: "actions", header: "", align: "right",
      render: (i) => (
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" data-testid={`image-delete-${i.fingerprint}`} onClick={() => setDeleteTarget(i)}><Trash2 size={14} /> Delete</Button>
        </div>
      ),
    },
  ];

  const aliasColumns: Column<ImageAlias>[] = [
    { key: "name", header: "Name", sortValue: (a) => a.name, render: (a) => <span className="font-mono text-xs">{a.name}</span> },
    { key: "target", header: "Target", render: (a) => <span className="font-mono text-xs text-text-secondary">{a.target}</span> },
    { key: "description", header: "Description", render: (a) => a.description || "—" },
    {
      key: "actions", header: "", align: "right",
      render: (a) => (
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" data-testid={`alias-delete-${a.name}`} onClick={() => setAliasDelete(a)}><Trash2 size={14} /> Delete</Button>
        </div>
      ),
    },
  ];

  const barActions = useMemo(
    () => [
      <Button key="aliases" size="sm" variant="secondary" data-testid="aliases-open" onClick={() => setAliasesOpen((o) => !o)}><List size={14} /> Aliases</Button>,
      <Button key="delete" size="sm" variant="danger" data-testid="action-delete" disabled={selectedKeys.length === 0} onClick={() => setDeleteManyOpen(true)}><Trash2 size={14} /> Delete</Button>,
      <Button key="pull" size="sm" data-testid="pull-open" onClick={() => setPullOpen(true)}><Download size={14} /> Pull image</Button>,
    ],
    [selectedKeys, aliasesOpen, setDeleteManyOpen, setPullOpen, setAliasesOpen]
  );

  useEffect(() => {
    registerBar?.({ title: "Images", actions: barActions });
    return () => registerBar?.(null);
  }, [registerBar, barActions]);

  return (
    <div data-testid="images-page">
      {!registerBar && <PageBar title="Images" actions={barActions} />}

      {loading ? (
        <Loading dataTestId="images-loading" label="Loading images…" />
      ) : images.length === 0 ? (
        <EmptyState title="No images" description="Pull an image from a remote to get started." />
      ) : (
        <Table persistKey="images" columns={columns} rows={images} rowKey={imageKey} selectedKeys={selectedKeys} onSelectionChange={setSelectedKeys} />
      )}

      <Window
        open={aliasesOpen}
        onClose={() => setAliasesOpen(false)}
        title="Image aliases"
        subtitle="Aliases map friendly names to image fingerprints."
        icon={<List size={15} />}
        width={900}
        bodyMaxHeight={520}
        footer={
          <Button variant="secondary" onClick={() => setAliasesOpen(false)}><X size={14} /> Close</Button>
        }
      >
        <div className="space-y-3" data-testid="aliases-section">
          <div className="flex items-end justify-between gap-3">
            <div>{aliasProject.field}</div>
            <Button size="sm" data-testid="alias-create-open" onClick={() => setAliasCreateOpen(true)}><Plus size={14} /> New alias</Button>
          </div>
          {aliasesLoading ? (
            <Loading dataTestId="aliases-loading" label="Loading aliases…" />
          ) : (
            <Table columns={aliasColumns} rows={aliases} rowKey={(a) => a.name} dataTestId="aliases-table" emptyMessage="No aliases" />
          )}
        </div>
      </Window>

      <PullImageDialog open={pullOpen} onClose={() => setPullOpen(false)} onPulled={refresh} />

      <Dialog open={aliasCreateOpen} onClose={() => setAliasCreateOpen(false)} title="Create alias" footer={
        <>
          <Button variant="secondary" onClick={() => setAliasCreateOpen(false)}><X size={14} /> Cancel</Button>
          <Button onClick={createAlias} loading={aliasBusy} disabled={!aliasValid} data-testid="alias-create-submit"><Plus size={14} /> Create</Button>
        </>
      }>
        <div className="space-y-3">
          <Input label="Name" name="alias-name" data-testid="alias-name" value={aliasName} onChange={(e) => setAliasName(e.target.value)} placeholder="ubuntu/24.04" />
          <Input label="Target" name="alias-target" data-testid="alias-target" value={aliasTarget} onChange={(e) => setAliasTarget(e.target.value)} placeholder="ubuntu-24.04-default-amd64" />
        </div>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete image"
        body={`Delete image ${deleteTarget?.description || deleteTarget?.fingerprint.slice(0, 12)}${scope.inProject(deleteTarget?.project)}? This does not affect existing instances.`}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={remove}
        onCancel={() => setDeleteTarget(null)}
      />
      <ConfirmDialog
        open={deleteManyOpen}
        title="Delete images"
        body={`Delete ${selectedKeys.length} selected image(s)?`}
        confirmLabel="Delete"
        tone="danger"
        loading={deletingMany}
        onConfirm={removeMany}
        onCancel={() => setDeleteManyOpen(false)}
      />
      <ConfirmDialog
        open={aliasDelete !== null}
        title="Delete alias"
        body={`Delete alias ${aliasDelete?.name}${scope.inProject(aliasProject.project)}?`}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={removeAlias}
        onCancel={() => setAliasDelete(null)}
      />
    </div>
  );
}
