/**
 * Full-page records (Owner, December 17): a lead or booking opens its own page, and ← n / N → steps through the
 * records of the list it came from, in that list's order (Linked Leads and Bookings mockup). The list's filters ride
 * along in the page URL, so the page rebuilds the same list from the same cached queries, and Back returns to it.
 */

export type RecordStep = {
  /** 1-based position in the list, or null when the record is not in the loaded list. */
  position: number | null;
  /** The list's total when known exactly, else the number loaded so far. */
  total: number;
  /** True when more records may follow the loaded ones. */
  more: boolean;
  /** The total is the list's exact count (from the server), not just what has loaded. */
  exact: boolean;
  prevId: string | null;
  nextId: string | null;
  /** The record is the last one loaded but more exist: load the next page before stepping forward. */
  nextNeedsLoad: boolean;
};

/**
 * Where a record sits in its list and where ← and → lead. The first record has no ←; the last has no → unless
 * the list has another page to load, in which case → loads it first (crossing a page boundary).
 */
export function recordStep(
  ids: readonly string[],
  currentId: string,
  options: { total?: number | null; canLoadMore: boolean },
): RecordStep {
  const index = ids.indexOf(currentId);
  const loaded = ids.length;
  const exact = typeof options.total === "number" && options.total >= loaded;
  const total = exact ? options.total! : loaded;
  if (index === -1) {
    return { position: null, total, more: options.canLoadMore, exact, prevId: null, nextId: null, nextNeedsLoad: false };
  }
  const isLastLoaded = index === loaded - 1;
  return {
    position: index + 1,
    total,
    more: options.canLoadMore,
    exact,
    prevId: index > 0 ? ids[index - 1]! : null,
    nextId: isLastLoaded ? null : ids[index + 1]!,
    nextNeedsLoad: isLastLoaded && options.canLoadMore,
  };
}

/** "3 / 120", or "3 / 50+" while more records may still load. */
export function recordStepLabel(step: RecordStep): string {
  if (step.position === null) return "";
  return `${step.position} / ${step.total}${step.more && !step.exact ? "+" : ""}`;
}

/** Query keys that belong to the record page itself, never to the list it came from. */
const RECORD_KEYS = ["conflict", "lead", "lk", "record", "panel", "connect", "tab", "si_return"];

/** The list's own query string (its filters, sort and search), without any record or tab keys. */
export function listQuery(search: URLSearchParams | { toString(): string }): string {
  const params = new URLSearchParams(search.toString());
  for (const key of RECORD_KEYS) params.delete(key);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** Old drawer deep links (`panel=`) map to the page tabs. */
export function tabFromPanel(panel: string | null | undefined): string | null {
  switch (panel) {
    case "message":
      return "messages";
    case "source":
      return "source";
    case "production":
      return "edit";
    case "cancellation":
      return "cancellation";
    default:
      return null;
  }
}
