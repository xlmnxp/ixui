import { createStore } from "./store";

/** True while an in-page editor holds edits that leaving the page would discard. */
export const unsavedStore = createStore(false);

/** Navigation state for leaving on purpose, e.g. after the edited instance was deleted. */
export const SKIP_UNSAVED_GUARD = { skipUnsavedGuard: true };
