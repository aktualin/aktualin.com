"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc";

export type DataTableColumn = {
  key: string;
  header: string;
  sortable?: boolean;
  align?: "left" | "center" | "right";
  className?: string;
};

export type DataTableRow = {
  id: string;
  /** Pre-rendered cell content, keyed by column key. */
  cells: Record<string, React.ReactNode>;
  /** Text used by the search box. Case-insensitive. */
  searchText: string;
  /** Raw values used for sorting. Missing values sort last. */
  sortValues?: Record<string, string | number | null | undefined>;
};

type DataTableProps = {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  searchPlaceholder?: string;
  emptyMessage?: string;
  initialQuery?: string;
  initialSort?: { key: string; direction: SortDirection };
  initialPageSize?: number;
  pageSizeOptions?: number[];
  /** Extra controls (filters, etc.) rendered before the search box. */
  toolbar?: React.ReactNode;
};

const ALIGN_CLASS: Record<NonNullable<DataTableColumn["align"]>, string> = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
};

function compareValues(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
) {
  if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "id", {
    numeric: true,
    sensitivity: "base",
  });
}

export function DataTable({
  columns,
  rows,
  searchPlaceholder = "Cari…",
  emptyMessage = "Tidak ada data.",
  initialQuery = "",
  initialSort,
  initialPageSize = 5,
  pageSizeOptions = [5, 10, 25, 50, 100],
  toolbar,
}: DataTableProps) {
  const [query, setQuery] = React.useState(initialQuery);
  const [sortKey, setSortKey] = React.useState(initialSort?.key ?? null);
  const [sortDirection, setSortDirection] = React.useState<SortDirection>(
    initialSort?.direction ?? "asc",
  );
  const [pageSize, setPageSize] = React.useState(initialPageSize);
  const [page, setPage] = React.useState(0);

  const filteredRows = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => row.searchText.toLowerCase().includes(needle));
  }, [rows, query]);

  const sortedRows = React.useMemo(() => {
    if (!sortKey) return filteredRows;
    const direction = sortDirection === "asc" ? 1 : -1;
    // Array.prototype.sort is stable, so equal values keep their source order.
    return [...filteredRows].sort(
      (a, b) =>
        compareValues(a.sortValues?.[sortKey], b.sortValues?.[sortKey]) * direction,
    );
  }, [filteredRows, sortKey, sortDirection]);

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const start = currentPage * pageSize;
  const visibleRows = sortedRows.slice(start, start + pageSize);

  function changeQuery(value: string) {
    setQuery(value);
    setPage(0);
  }

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
    setPage(0);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {toolbar}
        <div className="relative ml-auto w-full sm:w-64">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => changeQuery("")}
              aria-label="Bersihkan pencarian"
              className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded text-ink-muted transition-colors hover:text-ink"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => {
                const active = sortKey === column.key;
                return (
                  <TableHead
                    key={column.key}
                    aria-sort={
                      active
                        ? sortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      ALIGN_CLASS[column.align ?? "left"],
                      column.className,
                    )}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        className={cn(
                          "inline-flex items-center gap-1 transition-colors hover:text-ink",
                          active ? "text-ink" : "text-ink-soft",
                        )}
                      >
                        {column.header}
                        {active ? (
                          sortDirection === "asc" ? (
                            <ArrowUp className="size-3.5" />
                          ) : (
                            <ArrowDown className="size-3.5" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-50" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="py-10 text-center text-ink-muted"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
            {visibleRows.map((row) => (
              <TableRow key={row.id}>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      ALIGN_CLASS[column.align ?? "left"],
                      column.className,
                    )}
                  >
                    {row.cells[column.key]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="flex flex-col gap-3 border-t border-line px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm text-ink-soft">
            <span className="whitespace-nowrap">Baris per halaman</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                setPageSize(Number(value));
                setPage(0);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-[72px]"
                aria-label="Baris per halaman"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="hidden text-ink-muted sm:inline">
              {sortedRows.length === 0
                ? "0 baris"
                : `${start + 1}–${Math.min(start + pageSize, sortedRows.length)} dari ${sortedRows.length}`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <p className="text-sm text-ink-muted sm:hidden">
              Halaman {currentPage + 1} dari {pageCount}
            </p>
            <Pagination className="mx-0 w-auto justify-start">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    text="Sebelumnya"
                    role="button"
                    onClick={(event) => {
                      event.preventDefault();
                      setPage(Math.max(0, currentPage - 1));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setPage(Math.max(0, currentPage - 1));
                      }
                    }}
                    aria-disabled={currentPage === 0}
                    tabIndex={currentPage === 0 ? -1 : 0}
                    className={cn(
                      "cursor-pointer",
                      currentPage === 0 && "pointer-events-none opacity-50",
                    )}
                  />
                </PaginationItem>
                <PaginationItem className="hidden px-2 text-sm text-ink-soft sm:block">
                  Halaman {currentPage + 1} dari {pageCount}
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    text="Berikutnya"
                    role="button"
                    onClick={(event) => {
                      event.preventDefault();
                      setPage(Math.min(pageCount - 1, currentPage + 1));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setPage(Math.min(pageCount - 1, currentPage + 1));
                      }
                    }}
                    aria-disabled={currentPage >= pageCount - 1}
                    tabIndex={currentPage >= pageCount - 1 ? -1 : 0}
                    className={cn(
                      "cursor-pointer",
                      currentPage >= pageCount - 1 &&
                        "pointer-events-none opacity-50",
                    )}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </div>
      </div>
    </div>
  );
}
