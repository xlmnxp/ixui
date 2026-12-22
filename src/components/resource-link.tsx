import { Link } from "react-router-dom";
import type { ResourceRef } from "../lib/resource-ref";

/** A resource name, linked to its page when ixui has one. */
export function ResourceLink({ resource }: { resource: ResourceRef }) {
  if (!resource.to) return <span>{resource.name}</span>;
  return <Link to={resource.to} className="text-accent-400 hover:underline">{resource.name}</Link>;
}
