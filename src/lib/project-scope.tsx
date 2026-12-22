import type { Column } from "../components/table";
import { ALL_PROJECTS } from "../api/client";
import { currentProjectStore } from "../state/projects";
import { useStore } from "../state/store";

interface Scoped {
  name: string;
  project?: string;
}

/** Row key that stays unique when two projects hold something with the same name. */
export const scopedKey = (o: Scoped): string => (o.project ? `${o.project}/${o.name}` : o.name);

export interface ProjectScope {
  /** True in "All projects", where a name alone does not identify a resource. */
  all: boolean;
  /** " in project x" for confirmations; empty while a single project is selected. */
  inProject: (project: string | undefined) => string;
}

export function useProjectScope(): ProjectScope {
  const all = useStore(currentProjectStore) === ALL_PROJECTS;
  return { all, inProject: (project) => (all && project ? ` in project ${project}` : "") };
}

/** A Project column for "All projects"; no column otherwise. */
export function projectColumns<T extends { project?: string }>(scope: ProjectScope): Column<T>[] {
  if (!scope.all) return [];
  return [{ key: "project", header: "Project", sortValue: (o) => o.project ?? "", render: (o) => <span className="text-text-secondary">{o.project ?? "—"}</span> }];
}
