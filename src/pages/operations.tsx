import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { operationsApi } from "../api";
import { ApiError } from "../api/client";
import { operationsStore } from "../state/operations";
import { useStore } from "../state/store";
import type { Operation, OperationStatus } from "../api/types";
import { Table } from "../components/table";
import type { Column } from "../components/table";
import { Badge } from "../components/badge";
import type { BadgeTone } from "../components/badge";
import { Button } from "../components/button";
import { EmptyState } from "../components/empty-state";
import { Loading } from "../components/loading";
import { Progress } from "../components/progress";
import { isOperationRunning, operationProgress, operationProgressText } from "../lib/operation-progress";
import { PageBar } from "../components/page-bar";
import type { BarState } from "../components/page-bar";
import { toast } from "../components/toast";
import { ResourceLink } from "../components/resource-link";
import { LoadError } from "../components/load-error";
import { operationTargets } from "../lib/resource-ref";

const statusTones: Record<OperationStatus, BadgeTone> = {
  Running: "info",
  Success: "success",
  Failure: "danger",
  Cancelled: "neutral",
  Unknown: "neutral",
};

export function OperationsPage({ registerBar }: { registerBar?: (bar: BarState | null) => void } = {}) {
  const [operations, setOperations] = useState<Operation[]>([]);
  const liveOperations = useStore(operationsStore);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Merge operations seen on the event stream (which the daemon prunes from the
  // REST list once finished) with the fetched list.
  const merged = useMemo(() => {
    const byId = new Map<string, Operation>();
    for (const op of operations) byId.set(op.id, op);
    for (const op of liveOperations) byId.set(op.id, op);
    return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [operations, liveOperations]);

  const refresh = useCallback(() => {
    void operationsApi
      .list()
      .then((list) => {
        setOperations(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 403) setDenied(true);
        else setError(err instanceof Error ? err.message : "Unknown error");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(refresh, [refresh]);

  // Progress lives on the operation, so poll while anything is still running.
  const runningIds = merged
    .filter((o) => isOperationRunning(o))
    .map((o) => o.id)
    .join(",");
  useEffect(() => {
    if (!runningIds) return;
    const timer = window.setInterval(refresh, 2_000);
    return () => window.clearInterval(timer);
  }, [runningIds, refresh]);

  const cancel = async (operation: Operation) => {
    try {
      await operationsApi.cancel(operation.id);
      toast("success", `Operation ${operation.description || operation.id} cancelled`);
      refresh();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Cancel failed");
    }
  };

  const columns: Column<Operation>[] = useMemo(
    () => [
      {
        key: "description",
        header: "Description",
        sortValue: (o) => o.description,
        render: (o) => <span className="font-medium">{o.description || o.id}</span>,
      },
      {
        key: "target",
        header: "Target",
        sortValue: (o) => operationTargets(o)[0]?.name ?? "",
        render: (o) => {
          const [target, ...others] = operationTargets(o);
          if (!target) return "—";
          return (
            <span title={`${target.kind} in project ${target.project}`}>
              <ResourceLink resource={target} />
              {others.length > 0 && <span className="text-text-tertiary"> +{others.length}</span>}
            </span>
          );
        },
      },
      { key: "location", header: "Member", sortValue: (o) => o.location ?? "", render: (o) => (o.location && o.location !== "none" ? o.location : "—") },
      { key: "class", header: "Class", render: (o) => o.class },
      {
        key: "status",
        header: "Status",
        sortValue: (o) => o.status,
        render: (o) => (
          <Badge tone={statusTones[o.status] ?? "neutral"}>{o.status}</Badge>
        ),
      },
      {
        key: "progress",
        header: "Progress",
        render: (o) => {
          if (!isOperationRunning(o)) return <span className="text-text-tertiary">—</span>;
          const percent = operationProgress(o);
          const detail = operationProgressText(o);
          return (
            <span
              className="flex w-44 flex-col gap-0.5"
              data-testid={`operation-progress-${o.id}`}
              title={detail}
            >
              <span className="flex items-center gap-2">
                <Progress value={percent} />
                <span className="w-8 shrink-0 text-right text-xs text-text-secondary">
                  {percent === undefined ? "…" : `${percent}%`}
                </span>
              </span>
              {detail && (
                <span className="truncate text-[11px] text-text-tertiary" data-testid={`operation-detail-${o.id}`}>
                  {detail}
                </span>
              )}
            </span>
          );
        },
      },
      { key: "created", header: "Created", sortValue: (o) => o.created_at, render: (o) => new Date(o.created_at).toLocaleString() },
      {
        key: "error",
        header: "Error",
        render: (o) =>
          o.status === "Failure" && o.err ? <span className="text-red-400" data-testid={`operation-error-${o.id}`}>{o.err}</span> : "—",
      },
      {
        key: "actions",
        header: "",
        align: "right",
        render: (o) =>
          o.may_cancel ? (
            <Button size="sm" variant="ghost" data-testid={`operation-cancel-${o.id}`} onClick={() => void cancel(o)}>
              <X size={14} /> Cancel
            </Button>
          ) : null,
      },
    ],
    [cancel]
  );

  const barActions: ReactNode[] = [];

  useEffect(() => {
    registerBar?.({ title: "Operations", actions: barActions });
    return () => registerBar?.(null);
  }, [registerBar, barActions]);

  return (
    <div data-testid="operations-page">
      {denied ? (
        <div data-testid="permission-denied">
          <EmptyState title="Permission denied" description="Your account does not have permission to view operations." />
        </div>
      ) : (
        <>
          {!registerBar && <PageBar title="Operations" actions={barActions} />}
          {loading ? (
            <Loading dataTestId="operations-loading" label="Loading operations…" />
          ) : error !== null && merged.length === 0 ? (
            <LoadError what="operations" message={error} onRetry={refresh} />
          ) : merged.length === 0 ? (
            <EmptyState title="No operations" description="Operations appear here while they run; finished ones are pruned by the server." />
          ) : (
            <Table columns={columns} rows={merged} rowKey={(o) => o.id} stickyHeaderOffset={40} />
          )}
        </>
      )}
    </div>
  );
}
