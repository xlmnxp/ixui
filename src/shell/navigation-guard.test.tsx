import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, Link, MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { NavigationGuard } from "./navigation-guard";
import { SKIP_UNSAVED_GUARD, unsavedStore } from "../state/unsaved";

function Editor() {
  const navigate = useNavigate();
  return (
    <>
      <p>editor</p>
      <Link to="/other">leave</Link>
      <Link to="/">same page</Link>
      <button onClick={() => navigate("/other", { state: SKIP_UNSAVED_GUARD })}>forced</button>
    </>
  );
}

function renderGuard() {
  render(
    <MemoryRouter>
      <NavigationGuard>
        <Routes>
          <Route path="/" element={<Editor />} />
          <Route path="/other" element={<p>other</p>} />
        </Routes>
      </NavigationGuard>
    </MemoryRouter>
  );
}

describe("NavigationGuard", () => {
  beforeEach(() => unsavedStore.setState(false));
  afterEach(() => unsavedStore.setState(false));

  it("navigates freely with nothing unsaved", async () => {
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("stays on the page when the user keeps editing", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    expect(screen.getByText("editor")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-cancel"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("editor")).toBeInTheDocument();
  });

  it("continues to the requested page after discarding", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("leave"));
    await userEvent.click(screen.getByTestId("confirm-confirm"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("does not ask when the target is the current page", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("same page"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets a completed delete or rename leave without asking", async () => {
    unsavedStore.setState(true);
    renderGuard();
    await userEvent.click(screen.getByText("forced"));
    expect(screen.getByText("other")).toBeInTheDocument();
  });

  it("asks the browser to confirm closing the page only while dirty", () => {
    renderGuard();
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    unsavedStore.setState(true);
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});

describe("NavigationGuard with the browser's Back and Forward buttons", () => {
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const page = () => window.location.pathname;

  /** History: /first, /editor, /last, with the editor showing. */
  async function openEditor() {
    window.history.replaceState(null, "", "/first");
    render(
      <BrowserRouter>
        <NavigationGuard>
          <Routes>
            <Route path="/first" element={<Link to="/editor">to editor</Link>} />
            <Route path="/editor" element={<><p>editor</p><Link to="/last">to last</Link><Link to="/editor?tab=2">query</Link></>} />
            <Route path="/last" element={<p>last</p>} />
          </Routes>
        </NavigationGuard>
      </BrowserRouter>
    );
    await userEvent.click(screen.getByText("to editor"));
    await userEvent.click(screen.getByText("to last"));
    act(() => window.history.back());
    await screen.findByText("editor");
  }

  beforeEach(() => unsavedStore.setState(false));
  afterEach(() => unsavedStore.setState(false));

  it("does not ask with nothing unsaved", async () => {
    await openEditor();
    act(() => window.history.back());
    expect(await screen.findByText("to editor")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each([
    ["Back", -1, "/first", "to editor"],
    ["Forward", 1, "/last", "last"],
  ])("asks on %s, keeps page and address on cancel, and leaves on discard", async (_name, delta, path, text) => {
    await openEditor();
    act(() => unsavedStore.setState(true));
    act(() => window.history.go(delta));
    await screen.findByRole("dialog");
    await settle();
    expect(screen.getByText("editor")).toBeInTheDocument();
    expect(page()).toBe("/editor");

    await userEvent.click(screen.getByTestId("confirm-cancel"));
    await settle();
    expect(page()).toBe("/editor");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    act(() => window.history.go(delta));
    await screen.findByRole("dialog");
    await settle();
    await userEvent.click(screen.getByTestId("confirm-confirm"));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(page()).toBe(path);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stays put when Back is pressed again while asking", async () => {
    await openEditor();
    act(() => unsavedStore.setState(true));
    act(() => window.history.back());
    await screen.findByRole("dialog");
    await settle();
    act(() => window.history.back());
    await settle();
    expect(page()).toBe("/editor");
    expect(screen.getByText("editor")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("confirm-confirm"));
    await waitFor(() => expect(page()).toBe("/first"));
  });

  it("does not ask when only the query changes", async () => {
    await openEditor();
    await userEvent.click(screen.getByText("query"));
    act(() => unsavedStore.setState(true));
    act(() => window.history.back());
    await settle();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("asks again for the next edit after leaving once", async () => {
    await openEditor();
    act(() => unsavedStore.setState(true));
    act(() => window.history.back());
    await screen.findByRole("dialog");
    await settle();
    await userEvent.click(screen.getByTestId("confirm-confirm"));
    await screen.findByText("to editor");
    act(() => window.history.forward());
    await screen.findByRole("dialog");
    await settle();
    expect(page()).toBe("/first");
  });
});
