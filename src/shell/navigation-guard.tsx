import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { UNSAFE_NavigationContext as NavigationContext, useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/confirm-dialog";
import { unsavedStore } from "../state/unsaved";

type Navigator = React.ContextType<typeof NavigationContext>["navigator"];

const skips = (state: unknown): boolean =>
  typeof state === "object" && state !== null && (state as { skipUnsavedGuard?: boolean }).skipUnsavedGuard === true;

/** Position React Router stores with each history entry; undefined outside BrowserRouter. */
const historyIndex = (): number | undefined => {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" ? idx : undefined;
};

/**
 * Ask before in-app navigation or a page unload discards unsaved edits.
 *
 * React Router's useBlocker needs a data router and this app uses BrowserRouter,
 * so the guard wraps the navigator that links and useNavigate go through. Back
 * and Forward skip the navigator: the browser moves first and reports it with
 * popstate, so those are undone, then repeated if the user chooses to leave.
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

  /** The history entry on screen, to tell how far a Back or Forward went. */
  const shown = useRef<{ index: number | undefined; pathname: string }>({ index: undefined, pathname: "" });
  useLayoutEffect(() => {
    shown.current = { index: historyIndex(), pathname: window.location.pathname };
  }, [location]);

  const asking = useRef(false);
  asking.current = pending !== null;
  const leaving = useRef(false);

  // A layout effect, because child effects run first: this listener has to be
  // registered before BrowserRouter's own to be able to hold an event back.
  useLayoutEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      if (leaving.current) {
        leaving.current = false;
        return;
      }
      const from = shown.current.index;
      const to = historyIndex();
      if (!unsavedStore.getState() || from === undefined || to === undefined) return;
      const delta = to - from;
      // Zero is our own undo arriving back at the page the router still shows.
      if (delta !== 0 && window.location.pathname === shown.current.pathname) return;
      e.stopImmediatePropagation();
      if (delta === 0) return;
      window.history.go(-delta);
      if (asking.current) return;
      asking.current = true;
      setPending(() => () => {
        leaving.current = true;
        window.history.go(delta);
      });
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, []);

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
