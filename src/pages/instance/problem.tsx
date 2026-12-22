import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FileText, TriangleAlert, X } from "lucide-react";
import { clusterApi } from "../../api";
import type { ClusterMember, Instance } from "../../api/types";
import { clearFailures, failuresStore, latestFailure } from "../../state/failures";
import { useStore } from "../../state/store";

/** Says what is wrong with an instance and where to look next; renders nothing when it is fine. */
export function InstanceProblem({ instance }: { instance: Instance }) {
  const failure = latestFailure(useStore(failuresStore), instance.name, instance.project);
  const [member, setMember] = useState<ClusterMember | null>(null);
  const [checked, setChecked] = useState(false);
  const errored = instance.status === "Error";

  // Incus reports every instance on an unreachable member as "Error".
  useEffect(() => {
    setMember(null);
    setChecked(false);
    if (!errored) return;
    let cancelled = false;
    void (async () => {
      const members = instance.location ? await clusterApi.listMembers().catch(() => []) : [];
      if (cancelled) return;
      setMember(members.find((m) => m.server_name === instance.location) ?? null);
      setChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [errored, instance.location]);

  const logs = (
    <Link to={`/instances/${encodeURIComponent(instance.name)}/logs?project=${encodeURIComponent(instance.project)}`} className="inline-flex items-center gap-1 text-accent-400 hover:underline">
      <FileText size={12} /> View logs
    </Link>
  );

  let title: ReactNode;
  let detail: ReactNode;
  let action: ReactNode = logs;
  if (errored && member?.status === "Offline") {
    title = `Cluster member ${member.server_name} is offline`;
    detail = member.message || "Its instances cannot be reached until it comes back.";
    action = <Link to={`/members/${encodeURIComponent(member.server_name)}`} className="text-accent-400 hover:underline">Open {member.server_name}</Link>;
  } else if (failure) {
    title = `Last failure: ${failure.description}`;
    detail = failure.err;
  } else if (errored && checked) {
    title = "This instance is in an error state";
    detail = "Incus did not give a reason. The logs are the best place to look.";
  } else {
    return null;
  }

  return (
    <div role="alert" data-testid="instance-problem" className="flex items-start gap-3 border-b border-border bg-danger/10 px-3 py-2">
      <TriangleAlert size={16} className="mt-0.5 shrink-0 text-danger" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-[13px] font-medium text-text-primary">{title}</p>
        <p className="break-words text-xs text-text-primary">{detail}</p>
        <p className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
          {failure && detail === failure.err && <span>{new Date(failure.at).toLocaleString()}</span>}
          {action}
        </p>
      </div>
      {failure && detail === failure.err && (
        <button type="button" data-testid="failure-dismiss" aria-label="Dismiss failure" onClick={() => clearFailures(instance.name, instance.project)} className="p-1 text-text-secondary hover:text-text-primary">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
