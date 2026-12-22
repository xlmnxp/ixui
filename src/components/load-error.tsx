import { RefreshCw } from "lucide-react";
import { Button } from "./button";
import { EmptyState } from "./empty-state";

/** Shown when a list could not be loaded, so a failure never looks like an empty list. */
export function LoadError({ what, message, onRetry }: { what: string; message: string; onRetry: () => void }) {
  return (
    <EmptyState
      title={`Could not load ${what}`}
      description={message}
      action={<Button size="sm" variant="secondary" onClick={onRetry} data-testid="load-retry"><RefreshCw size={14} /> Try again</Button>}
    />
  );
}
