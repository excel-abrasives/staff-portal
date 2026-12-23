import { useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiErrorMessage, apiGet, apiPost } from "../lib/api";
import { formatIST } from "../lib/format";
import { useAuth } from "../lib/auth";
import type { NotificationRow, NotificationsResponse } from "../lib/types";
import { Button } from "./Button";
import { ConfirmDialog } from "./ConfirmDialog";
import { Drawer } from "./Drawer";
import { ErrorBanner } from "./ErrorBanner";
import { BellIcon } from "./Icons";
import { EmptyState, ErrorState, LoadingSkeleton } from "./States";

const TYPE_LABELS: Record<string, string> = {
  "payment.claim_raised": "Payment claim",
  "payment.approved": "Payment approved",
  "payment.rejected": "Payment rejected",
  "pi.gate_met": "PI gate met",
  "pi.overdue": "PI overdue",
  "pi.dispatched": "PI dispatched",
};

function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type.replace(/[._]+/g, " ").trim();
}

function notificationTarget(notification: NotificationRow, canApprovePayments: boolean): string | null {
  if (
    notification.type === "pi.gate_met" ||
    notification.type === "pi.overdue" ||
    notification.type === "pi.dispatched"
  ) {
    return notification.entityId ? `/proformas/${notification.entityId}` : null;
  }
  if (notification.type.startsWith("payment.")) {
    return canApprovePayments ? "/approvals" : "/proformas";
  }
  return null;
}

export function NotificationsBell() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: ({ signal }) => apiGet<NotificationsResponse>("/notifications?limit=10", signal),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  const unreadCount = query.data?.unreadCount ?? 0;
  const items = query.data?.items ?? [];

  const openPanel = () => {
    setActionError(null);
    setOpen(true);
  };

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setActionError(null);
    setMarkingAll(true);
    try {
      await apiPost("/notifications/read-all");
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    } catch (err) {
      setActionError(apiErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const canClear = unreadCount === 0 && items.length > 0;

  const handleClearAll = async () => {
    if (clearing) return;
    setClearError(null);
    setClearing(true);
    try {
      await apiDelete("/notifications");
      await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      setClearOpen(false);
    } catch (err) {
      setClearError(apiErrorMessage(err));
    } finally {
      setClearing(false);
    }
  };

  const handleOpenNotification = async (notification: NotificationRow) => {
    if (openingId) return;
    setActionError(null);
    const target = notificationTarget(notification, hasPermission("payments.approve"));
    if (notification.readAt === null) {
      setOpeningId(notification.id);
      try {
        await apiPost(`/notifications/${notification.id}/read`);
        await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      } catch (err) {
        setActionError(apiErrorMessage(err));
        setOpeningId(null);
        return;
      }
      setOpeningId(null);
    }
    if (target) navigate(target);
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={openPanel}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="notifications-drawer"
        title="Notifications"
        className="relative inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line text-chalk transition-colors duration-150 hover:border-signal hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <BellIcon className="h-5 w-5" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-sidebar bg-primary px-1 font-mono text-[10px] leading-none font-medium text-on-primary tabular-nums"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open
        ? createPortal(
            <Drawer
              open
              onClose={() => setOpen(false)}
              title="Notifications"
              id="notifications-drawer"
              width="md"
              footer={
                <>
                  {unreadCount === 0 ? (
                    <span id="notifications-all-read-hint" className="self-center text-xs text-muted">
                      All notifications are read
                    </span>
                  ) : (
                    <span id="notifications-clear-hint" className="self-center text-xs text-muted">
                      Mark all as read first
                    </span>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={markingAll}
                    disabled={unreadCount === 0 || openingId !== null}
                    disabledReason={unreadCount === 0 ? "All notifications are read" : undefined}
                    aria-describedby={unreadCount === 0 ? "notifications-all-read-hint" : undefined}
                    onClick={() => void handleMarkAll()}
                  >
                    Mark all read
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canClear || clearing || markingAll || openingId !== null}
                    disabledReason={
                      unreadCount > 0
                        ? "Mark all as read first"
                        : items.length === 0
                          ? "There are no notifications to clear"
                          : undefined
                    }
                    aria-describedby={unreadCount > 0 ? "notifications-clear-hint" : undefined}
                    onClick={() => {
                      setClearError(null);
                      setClearOpen(true);
                    }}
                  >
                    Clear all
                  </Button>
                </>
              }
            >
              <div className="flex flex-col gap-3">
                {actionError ? <ErrorBanner>{actionError}</ErrorBanner> : null}
                {query.isLoading ? (
                  <LoadingSkeleton label="Loading notifications…" />
                ) : query.isError ? (
                  <ErrorState
                    title="Couldn't load notifications"
                    message={apiErrorMessage(query.error)}
                    onRetry={() => void query.refetch()}
                  />
                ) : items.length === 0 ? (
                  <EmptyState
                    title="No notifications yet"
                    message="Payment, dispatch and overdue alerts will appear here."
                  />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {items.map((notification) => {
                      const unread = notification.readAt === null;
                      const pending = openingId === notification.id;
                      return (
                        <li key={notification.id}>
                          <button
                            type="button"
                            disabled={openingId !== null}
                            onClick={() => void handleOpenNotification(notification)}
                            className={`flex w-full cursor-pointer items-start gap-3 rounded-control border px-3 py-3 text-left transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-70 ${
                              unread ? "border-border bg-surface" : "border-transparent bg-transparent"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                unread ? "bg-ink" : "bg-transparent"
                              }`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-muted uppercase">
                                  {typeLabel(notification.type)}
                                </span>
                                <span className="font-mono text-[10px] text-muted tabular-nums">
                                  {formatIST(notification.createdAt)}
                                </span>
                              </span>
                              <span
                                className={`mt-1 block text-sm text-ink ${
                                  unread ? "font-semibold" : "font-medium"
                                }`}
                              >
                                {notification.title}
                              </span>
                              <span className="mt-0.5 block text-sm leading-relaxed text-muted">
                                {notification.body}
                              </span>
                              {pending ? (
                                <span className="mt-1 block font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
                                  Marking read…
                                </span>
                              ) : null}
                            </span>
                            {unread ? <span className="sr-only">Unread</span> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </Drawer>,
            document.body,
          )
        : null}

      {clearOpen
        ? createPortal(
            <ConfirmDialog
              open
              title="Clear all notifications?"
              message="This permanently removes all read notifications from your inbox. Unread notifications are never deleted."
              confirmLabel="Clear all"
              tone="danger"
              loading={clearing}
              error={clearError}
              onCancel={() => {
                if (clearing) return;
                setClearOpen(false);
                setClearError(null);
              }}
              onConfirm={() => void handleClearAll()}
            />,
            document.body,
          )
        : null}
    </>
  );
}
