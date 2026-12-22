import { useState } from "react";
import type { ReactNode } from "react";
import { ALL_PROJECTS } from "../api/client";
import { currentProjectStore, projectsStore } from "../state/projects";
import { useStore } from "../state/store";
import { Select } from "./select";

/**
 * Where a new resource goes. With one project selected that is the answer, so
 * `project` is undefined and there is no field. In "All projects" the user picks,
 * instead of everything landing in "default" unannounced.
 */
export function useTargetProject(label = "Project"): { project: string | undefined; field: ReactNode } {
  const all = useStore(currentProjectStore) === ALL_PROJECTS;
  const projects = useStore(projectsStore);
  const [chosen, setChosen] = useState("default");
  if (!all) return { project: undefined, field: null };
  const names = [...new Set(["default", ...projects.map((p) => p.name)])];
  return {
    project: chosen,
    field: (
      <Select label={label} data-testid="target-project" value={chosen} onChange={(e) => setChosen(e.target.value)}>
        {names.map((n) => <option key={n} value={n}>{n}</option>)}
      </Select>
    ),
  };
}
