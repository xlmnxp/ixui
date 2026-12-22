import { useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { UNSAFE_NavigationContext as NavigationContext, useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/confirm-dialog";
import { unsavedStore } from "../state/unsaved";

type Navigator = React.ContextType<typeof NavigationContext>["navigator"];

const skips = (state: unknown): boolean =>
  typeof state === "object" && state !== null && (state as { skipUnsavedGuard?: boolean }).skipUnsavedGuard === true;

/**
 * Ask before in-app navigation or a page unload discards unsaved edits.
 *
 * React Router's useBlocker needs a data router and this app uses BrowserRouter,
 * so the guard wraps the navigator that links and useNavigate go through. The
 * browser's own Back and Forward buttons bypass it.
 */
export function NavigationGuard({ children }: { children: ReactNode }) {
  const context = useContext(NavigationContext);
  const location = useLocation();
  const [pending, setPending] = useState<(() => void) | null>(null);
  const { navigator, basename } = context;
  const base = basename === "/" ? "" : basename.replace(/\/$/, "");
  const current = `${base}${location.pathname}`;

  const guarded = useMemo(() => {
    const guard = (to: Parameters<Navigator["push"]>[0], state: unknown, go: () => void) => {
      const target = (typeof to === "string" ? to.split(/[?#]/)[0] : to.pathname) || current;
      if (!unsavedStore.getState() || skips(state) || target === current) go();
      else setPending(() => go);
    };
    const wrapped: Navigator = {
      ...navigator,
      createHref: (to) => navigator.createHref(to),
      go: (delta) => navigator.go(delta),
      push: (to, state, opts) => guard(to, state, () => navigator.push(to, state, opts)),
      replace: (to, state, opts) => guard(to, state, () => navigator.replace(to, state, opts)),
    };
    return { ...context, navigator: wrapped };
  }, [context, navigator, current]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (unsavedStore.getState()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  return (
    <NavigationContext.Provider value={guarded}>
      {children}
      <ConfirmDialog
        open={pending !== null}
        title="Discard unsaved changes?"
        body="You have unsaved configuration changes. Leaving this page will discard them."
        confirmLabel="Discard changes"
        tone="danger"
        onConfirm={() => {
          setPending(null);
          pending?.();
        }}
        onCancel={() => setPending(null)}
      />
    </NavigationContext.Provider>
  );
}
