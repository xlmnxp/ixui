import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCheck } from "lucide-react";
import { warningsApi } from "../api";
import { ApiError } from "../api/client";
import type { Warning } from "../api/warnings";
import { Table } from "../components/table";
import type { Column } from "../components/table";
import { Badge } from "../components/badge";
import type { BadgeTone } from "../components/badge";
import { Button } from "../components/button";
import { EmptyState } from "../components/empty-state";
import { Loading } from "../components/loading";
import { PageBar } from "../components/page-bar";
import type { BarState } from "../components/page-bar";
import { toast } from "../components/toast";
import { ResourceLink } from "../components/resource-link";
import { LoadError } from "../components/load-error";
import { parseResource } from "../lib/resource-ref";

const severityTones: Record<string, BadgeTone> = {
  high: "danger",
  moderate: "warning",
  low: "neutral",
};

const statusTones: Record<string, BadgeTone> = { new: "warning", acknowledged: "neutral", resolved: "success" };

/** New warnings first, then the most recently seen. */
const byUrgency = (a: Warning, b: Warning): number =>
  Number(b.status === "new") - Number(a.status === "new") || b.last_seen_at.localeCompare(a.last_seen_at);

export function WarningsPage({ registerBar }: { registerBar?: (bar: BarState | null) => void } = {}) {
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [denied, setDenied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void warningsApi
      .list()
      .then((list) => {
        setWarnings([...list].sort(byUrgency));
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 403) setDenied(true);
        else setError(err instanceof Error ? err.message : "Unknown error");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(refresh, [refresh]);

  const ack = async (warning: Warning) => {
    try {
      await warningsApi.ack(warning.uuid);
      toast("success", "Warning acknowledged");
      refresh();
    } catch (err) {
      toast("danger", err instanceof Error ? err.message : "Ack failed");
    }
  };

  const columns: Column<Warning>[] = useMemo(
    () => [
      {
        key: "warning",
        header: "Warning",
        sortValue: (w) => w.type,
        render: (w) => (
          <span className="flex flex-col">
            <span className="font-medium">{w.type}</span>
            {w.last_message && <span className="break-words text-xs text-text-secondary">{w.last_message}</span>}
          </span>
        ),
      },
      {
        key: "severity",
        header: "Severity",
        sortValue: (w) => w.severity,
        render: (w) => <Badge tone={severityTones[w.severity] ?? "neutral"}>{w.severity}</Badge>,
      },
      {
        key: "entity",
        header: "Affects",
        render: (w) => {
          const resource = parseResource(w.entity_url);
          return resource ? <span className="text-text-secondary">{resource.kind} <ResourceLink resource={resource} /></span> : "—";
        },
      },
      { key: "location", header: "Member", sortValue: (w) => w.location, render: (w) => (w.location && w.location !== "none" ? w.location : "—") },
      { key: "count", header: "Count", sortValue: (w) => w.count, render: (w) => w.count },
      { key: "first_seen", header: "First seen", sortValue: (w) => w.first_seen_at, render: (w) => new Date(w.first_seen_at).toLocaleString() },
      { key: "last_seen", header: "Last seen", sortValue: (w) => w.last_seen_at, render: (w) => new Date(w.last_seen_at).toLocaleString() },
      {
        key: "status",
        header: "Status",
        sortValue: (w) => w.status,
        render: (w) => <Badge tone={statusTones[w.status] ?? "neutral"}>{w.status}</Badge>,
      },
      {
        key: "actions",
        header: "",
        align: "right",
        render: (w) =>
          w.status === "new" ? (
            <Button size="sm" variant="ghost" data-testid={`warning-ack-${w.uuid}`} onClick={() => void ack(w)}>
              <CheckCheck size={14} /> Acknowledge
            </Button>
          ) : null,
      },
    ],
    [ack]
  );

  useEffect(() => {
    registerBar?.({ title: "Warnings", actions: [] });
    return () => registerBar?.(null);
  }, [registerBar]);

  return (
    <div data-testid="warnings-page">
      {denied ? (
        <div data-testid="permission-denied">
          <EmptyState title="Permission denied" description="Your account does not have permission to view warnings." />
        </div>
      ) : (
        <>
          {!registerBar && <PageBar title="Warnings" />}
          {loading ? (
            <Loading dataTestId="warnings-loading" label="Loading warnings…" />
          ) : error !== null && warnings.length === 0 ? (
            <LoadError what="warnings" message={error} onRetry={refresh} />
          ) : warnings.length === 0 ? (
            <EmptyState title="No warnings" />
          ) : (
            <Table columns={columns} rows={warnings} rowKey={(w) => w.uuid} stickyHeaderOffset={40} />
          )}
        </>
      )}
    </div>
  );
}
