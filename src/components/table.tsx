import { usePersistedState } from "../lib/persist";
import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Checkbox } from "./checkbox";

export interface Column<T> {
  key: string;
  header: ReactNode;
  align?: "left" | "right";
  width?: string;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  selectedKeys?: string[];
  onSelectionChange?: (keys: string[]) => void;
  emptyMessage?: string;
  /** Custom node rendered in the empty state (e.g. a loading indicator). */
  emptyNode?: ReactNode;
  dataTestId?: string;
  /** Keep the header row pinned while the surrounding container scrolls (default true). */
  stickyHeader?: boolean;
  /** Distance in px from the scroll container's top for the pinned header (default 0). */
  stickyHeaderOffset?: number;
  /** When set, the sort column and direction are remembered across sessions. */
  persistKey?: string;
}

interface SortState {
  col: string | null;
  dir: "asc" | "desc";
}

const isSortState = (v: unknown): v is SortState =>
  typeof v === "object" && v !== null && "col" in v && "dir" in v && ((v as SortState).dir === "asc" || (v as SortState).dir === "desc");

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKeys,
  onSelectionChange,
  emptyMessage = "No data",
  emptyNode,
  dataTestId = "table",
  stickyHeader = true,
  stickyHeaderOffset = 0,
  persistKey,
}: TableProps<T>) {
  const [sort, setSort] = usePersistedState<SortState>(persistKey && `sort.${persistKey}`, { col: null, dir: "asc" }, isSortState);
  const { col: sortCol, dir: sortDir } = sort;

  const sorted = [...rows];
  if (sortCol) {
    const col = columns.find((c) => c.key === sortCol);
    if (col?.sortValue) {
      const sv = col.sortValue;
      sorted.sort((a, b) => {
        const av = sv(a);
        const bv = sv(b);
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
  }

  const allSelected = rows.length > 0 && (selectedKeys?.length ?? 0) === rows.length;
  const toggleAll = () => {
    if (!onSelectionChange || !selectedKeys) return;
    onSelectionChange(allSelected ? [] : rows.map(rowKey));
  };
  const toggle = (key: string) => {
    if (!onSelectionChange || !selectedKeys) return;
    onSelectionChange(
      selectedKeys.includes(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key]
    );
  };
  const headerClick = (col: Column<T>) => {
    if (!col.sortValue) return;
    if (sortCol === col.key) setSort({ col: col.key, dir: sortDir === "asc" ? "desc" : "asc" });
    else setSort({ col: col.key, dir: "asc" });
  };

  return (
    <table className="w-full border-separate border-spacing-0 text-[13px]" data-testid={dataTestId}>
        <thead className="border-b border-border bg-surface-700 text-left text-xs text-text-secondary">
          <tr>
            {onSelectionChange ? (
              <th
                className={`w-8 px-3 py-2 ${stickyHeader ? "sticky z-[5] border-b border-border bg-surface-700" : ""}`}
                style={stickyHeader ? { top: stickyHeaderOffset } : undefined}
              >
                <Checkbox data-testid="select-all" checked={allSelected} onChange={toggleAll} aria-label="Select all" />
              </th>
            ) : null}
            {columns.map((col) => (
              <th
                key={col.key}
                data-testid={`th-${col.key}`}
                aria-sort={!col.sortValue ? undefined : sortCol !== col.key ? "none" : sortDir === "asc" ? "ascending" : "descending"}
                onClick={() => headerClick(col)}
                className={`px-2 py-1 ${stickyHeader ? "sticky z-[5] border-b border-border bg-surface-700" : ""} ${col.align === "right" ? "text-right" : ""} ${col.sortValue ? "cursor-pointer select-none hover:text-text-primary" : ""}`}
                style={stickyHeader ? { top: stickyHeaderOffset, width: col.width } : { width: col.width }}
              >
                {col.sortValue ? (
                  // The click bubbles to the header cell, so the whole cell stays clickable.
                  <button type="button" className="rounded font-[inherit] focus-visible:outline-2 focus-visible:outline-accent-400">
                    {col.header}
                    {sortCol === col.key ? (sortDir === "asc" ? <ChevronUp size={12} className="inline" aria-hidden /> : <ChevronDown size={12} className="inline" aria-hidden />) : null}
                  </button>
                ) : col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-surface-800">
          {sorted.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (onSelectionChange ? 1 : 0)} className="px-2 py-2 text-text-tertiary">
                {emptyNode ?? emptyMessage}
              </td>
            </tr>
          ) : (
            sorted.map((row) => {
              const key = rowKey(row);
              const selected = selectedKeys?.includes(key) ?? false;
              return (
                <tr
                  key={key}
                  data-testid="row"
                  data-selected={selected}
                  onClick={() => onRowClick?.(row)}
                  className={`text-text-primary ${onRowClick ? "cursor-pointer" : ""} ${selected ? "bg-accent-600/10" : "hover:bg-surface-700"}`}
                >
                  {onSelectionChange ? (
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <Checkbox data-testid="row-select" checked={selected} onChange={() => toggle(key)} aria-label={`Select ${key}`} />
                    </td>
                  ) : null}
                  {columns.map((col) => (
                    <td key={col.key} className={`px-2 py-1 ${col.align === "right" ? "text-right" : ""}`} style={{ width: col.width }}>
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
  );
}
