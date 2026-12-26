import { apiErrorMessage } from "../lib/api";
import { Button } from "./Button";
import { ErrorBanner } from "./ErrorBanner";

interface ListCountProps {
  loading: boolean;
  error: boolean;
  count: number;
  hasNextPage: boolean;
  /** Singular/plural noun for the count line; omit to show the bare number. */
  nouns?: { one: string; many: string };
  verb?: "Showing" | "Loaded";
  /** Hide the count until at least this many rows are loaded. */
  minCount?: number;
  className?: string;
}

/** "Showing/Loaded N <noun> — end of list" list count line. */
export function ListCount({
  loading,
  error,
  count,
  hasNextPage,
  nouns,
  verb = "Showing",
  minCount = 0,
  className = "",
}: ListCountProps) {
  if (loading || error || count < minCount) return null;
  return (
    <p className={`font-mono text-[11px] text-muted ${className}`.trim()}>
      {verb} <span className="tabular-nums">{count}</span>
      {nouns ? ` ${count === 1 ? nouns.one : nouns.many}` : null}
      {!hasNextPage && count > 0 ? " — end of list" : ""}
    </p>
  );
}

interface LoadMoreErrorProps {
  /** Plural subject in "Couldn't load more …" (e.g. "customers", "PIs"). */
  subject: string;
  error: unknown;
  onRetry: () => void;
}

/** "Couldn't load more …" banner with a Retry button. */
export function LoadMoreError({ subject, error, onRetry }: LoadMoreErrorProps) {
  return (
    <ErrorBanner
      action={
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      }
    >
      Couldn&apos;t load more {subject} — {apiErrorMessage(error)}
    </ErrorBanner>
  );
}

interface LoadMoreButtonProps {
  isFetchingNextPage: boolean;
  onFetchNextPage: () => void;
}

export function LoadMoreButton({ isFetchingNextPage, onFetchNextPage }: LoadMoreButtonProps) {
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={isFetchingNextPage}
      onClick={onFetchNextPage}
    >
      {isFetchingNextPage ? "Loading…" : "Load more"}
    </Button>
  );
}

interface PagedListFooterProps {
  isFetchNextPageError: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  /** Plural subject in "Couldn't load more …" (e.g. "customers", "PIs"). */
  subject: string;
}

/** Retry / Load-more footer for cursor-paginated `useInfiniteQuery` lists. */
export function PagedListFooter({
  isFetchNextPageError,
  error,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  subject,
}: PagedListFooterProps) {
  if (isFetchNextPageError) {
    return (
      <div className="mt-3">
        <LoadMoreError subject={subject} error={error} onRetry={fetchNextPage} />
      </div>
    );
  }
  if (!hasNextPage) return null;
  return (
    <div className="mt-3">
      <LoadMoreButton isFetchingNextPage={isFetchingNextPage} onFetchNextPage={fetchNextPage} />
    </div>
  );
}
