import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  apiDownload,
  apiErrorMessage,
  apiGet,
  isApiErrorStatus,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatIST } from "../lib/format";
import type { Paged, VisitDetail, VisitListItem } from "../lib/types";
import { Button } from "../components/Button";
import { buttonClass } from "../components/buttonStyles";
import { DataTable, type Column } from "../components/DataTable";
import { Drawer } from "../components/Drawer";
import { ErrorBanner } from "../components/ErrorBanner";
import { fieldLabelClass, inputClass } from "../components/FormField";
import { DownloadIcon } from "../components/Icons";
import { GlassCard } from "../components/GlassCard";
import { PageHeader } from "../components/PageHeader";
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  QueryErrorState,
} from "../components/States";

const DEFAULT_CENTER: L.LatLngTuple = [22.0, 78.0];
const DEFAULT_ZOOM = 5;

function coordinateLabel(lat: number, lng: number, accuracyM: number | null): string {
  const base = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  return accuracyM !== null && accuracyM !== undefined ? `${base} ±${accuracyM} m` : base;
}

function buildPopup(visit: VisitListItem, onView: (id: string) => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "min-w-[180px] text-ink";

  const place = document.createElement("p");
  place.className = "text-sm font-semibold";
  place.textContent = visit.placeName;

  const exec = document.createElement("p");
  exec.className = "mt-0.5 text-xs text-muted";
  exec.textContent = visit.exec.name;

  const when = document.createElement("p");
  when.className = "mt-0.5 font-mono text-[11px] text-muted";
  when.textContent = formatIST(visit.checkedInAt);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "View details";
  button.className =
    "mt-2 inline-flex h-8 cursor-pointer items-center rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-2";
  L.DomEvent.disableClickPropagation(root);
  button.addEventListener("click", (event) => {
    L.DomEvent.stopPropagation(event);
    onView(visit.id);
  });

  root.append(place, exec, when, button);
  return root;
}

function DetailItem({
  label,
  children,
  mono = false,
  className = "",
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className={fieldLabelClass}>{label}</dt>
      <dd className={`mt-0.5 break-words text-sm text-ink ${mono ? "font-mono text-xs tabular-nums" : ""}`}>
        {children}
      </dd>
    </div>
  );
}

function VisitPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="flex h-40 w-full items-center justify-center rounded-xs border border-border bg-surface-2 px-3 text-center text-xs text-muted">
        Image could not be loaded
      </div>
    );
  }
  return (
    <img
      src={src}
      alt="Visit photo"
      onError={() => setFailed(true)}
      className="w-full rounded-xs border border-border"
    />
  );
}

function VisitDetailDrawer({ visitId, onClose }: { visitId: string; onClose: () => void }) {
  const query = useQuery({
    queryKey: ["visit", visitId],
    queryFn: ({ signal }) => apiGet<VisitDetail>(`/visits/${visitId}`, signal),
  });
  const visit = query.data;

  return (
    <Drawer open onClose={onClose} title={visit ? visit.placeName : "Visit details"} width="lg">
      {query.isLoading ? (
        <LoadingSkeleton label="Loading visit…" />
      ) : query.isError ? (
        isApiErrorStatus(query.error, 404) ? (
          <ErrorState
            title="Visit not available"
            message="This visit does not exist or is outside your scope."
          />
        ) : (
          <QueryErrorState
            title="Couldn't load this visit"
            error={query.error}
            permission="visits.view_all"
            onRetry={() => void query.refetch()}
          />
        )
      ) : visit ? (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
            <DetailItem label="Place">{visit.placeName}</DetailItem>
            <DetailItem label="Exec">{visit.exec.name}</DetailItem>
            <DetailItem label="Customer" mono>
              {visit.customerId ?? "—"}
            </DetailItem>
            <DetailItem label="Coordinates" mono>
              {coordinateLabel(visit.lat, visit.lng, visit.accuracyM)}
            </DetailItem>
            <DetailItem label="Checked in" mono>
              {formatIST(visit.checkedInAt)}
            </DetailItem>
            <DetailItem label="Checked out" mono>
              {formatIST(visit.checkedOutAt)}
            </DetailItem>
            <DetailItem label="Received" mono>
              {formatIST(visit.receivedAt)}
            </DetailItem>
            <DetailItem label="Notes" className="sm:col-span-2">
              {visit.notes || "—"}
            </DetailItem>
          </dl>

          <section aria-label="Visit photos">
            <h3 className="mb-2 text-[13px] font-semibold text-ink">
              Photos (<span className="font-mono tabular-nums">{visit.photos.length}</span>)
            </h3>
            {visit.photos.length === 0 ? (
              <div className="rounded-card border border-border bg-surface p-4">
                <EmptyState title="No photos" message="This visit has no photos attached." />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {visit.photos.map((photo) => (
                  <article
                    key={photo.id}
                    className="flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface p-3"
                  >
                    <VisitPhoto src={photo.fileUrl} />
                    <dl className="flex flex-col gap-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">Taken</dt>
                        <dd className="min-w-0 text-right font-mono text-ink tabular-nums">
                          {formatIST(photo.takenAtDevice)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">Location</dt>
                        <dd className="min-w-0 text-right font-mono text-ink tabular-nums">
                          {coordinateLabel(photo.lat, photo.lng, photo.accuracyM)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">Device</dt>
                        <dd className="min-w-0 text-right font-mono break-all text-ink">
                          {photo.deviceId}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">Dimensions</dt>
                        <dd className="min-w-0 text-right font-mono text-ink tabular-nums">
                          {photo.width}×{photo.height}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">File size</dt>
                        <dd className="min-w-0 text-right font-mono text-ink tabular-nums">
                          {(photo.bytes / 1024).toFixed(0)} KB
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">Received</dt>
                        <dd className="min-w-0 text-right font-mono text-ink tabular-nums">
                          {formatIST(photo.receivedAt)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="shrink-0 text-muted">SHA-256</dt>
                        <dd
                          title={photo.sha256}
                          className="min-w-0 text-right font-mono text-ink"
                        >
                          {photo.sha256.slice(0, 12)}…
                        </dd>
                      </div>
                    </dl>
                    <a
                      href={photo.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={buttonClass("secondary", "sm", "self-start")}
                    >
                      Open full size
                    </a>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}

export function VisitsPage() {
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";

  const [detailId, setDetailId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const fittedKeyRef = useRef<string | null>(null);
  const openDetailRef = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    openDetailRef.current = (id: string) => setDetailId(id);
  }, []);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("from");
    next.delete("to");
    setSearchParams(next, { replace: true });
  };

  const query = useInfiniteQuery({
    queryKey: ["visits", { from, to }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "20" });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (pageParam) params.set("cursor", pageParam);
      return apiGet<Paged<VisitListItem>>(`/visits?${params.toString()}`, signal);
    },
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    refetchOnWindowFocus: true,
  });

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  // Initialise the Leaflet map once and keep it in sync with the loaded visits.
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    const map = L.map(container, { scrollWheelZoom: false });
    map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markerLayerRef.current = layer;
    return () => {
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const points: L.LatLngTuple[] = [];
    for (const visit of items) {
      if (!Number.isFinite(visit.lat) || !Number.isFinite(visit.lng)) continue;
      const point: L.LatLngTuple = [visit.lat, visit.lng];
      points.push(point);
      const marker = L.circleMarker(point, {
        radius: 7,
        weight: 2,
        color: "#ffffff",
        fillColor: "#0e0f13",
        fillOpacity: 0.9,
      });
      marker.bindPopup(buildPopup(visit, (id) => openDetailRef.current(id)));
      marker.addTo(layer);
    }
    const filterKey = `${from}|${to}`;
    if (points.length > 0) {
      // Fit only on the first successful load for a filter set; "Load more" keeps the current view.
      if (fittedKeyRef.current !== filterKey) {
        map.fitBounds(L.latLngBounds(points), { padding: [32, 32], maxZoom: 12 });
        fittedKeyRef.current = filterKey;
      }
    } else {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      fittedKeyRef.current = null;
    }
  }, [items, from, to]);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString();
    try {
      await apiDownload(`/exports/visits.csv${qs ? `?${qs}` : ""}`, "visits.csv");
    } catch (err) {
      setExportError(apiErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const hasFilters = from !== "" || to !== "";

  const columns: Column<VisitListItem>[] = [
    {
      key: "placeName",
      header: "Place",
      cell: (visit) => <span className="font-medium text-ink">{visit.placeName}</span>,
    },
    {
      key: "exec",
      header: "Exec",
      cell: (visit) => <span className="text-sm text-ink">{visit.exec.name}</span>,
    },
    {
      key: "checkedInAt",
      header: "Checked in",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (visit) => formatIST(visit.checkedInAt),
    },
    {
      key: "checkedOutAt",
      header: "Checked out",
      className: "whitespace-nowrap font-mono text-xs text-muted tabular-nums",
      cell: (visit) => formatIST(visit.checkedOutAt),
    },
    {
      key: "photoCount",
      header: "Photos",
      className: "whitespace-nowrap font-mono text-xs text-ink tabular-nums",
      cell: (visit) => visit.photoCount,
    },
    {
      key: "customerId",
      header: "Customer",
      className: "whitespace-nowrap font-mono text-xs text-muted",
      cell: (visit) =>
        visit.customerId ? (
          <span title={visit.customerId}>{visit.customerId.slice(0, 8)}</span>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Visits"
        subtitle="Field visits from the Android app within your scope. Click a row or map pin to see photos and metadata."
        actions={
          hasPermission("reports.export") ? (
            <Button
              variant="secondary"
              icon={<DownloadIcon className="h-4 w-4 shrink-0" />}
              loading={exporting}
              onClick={() => void handleExport()}
            >
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          ) : undefined
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor="visits-from" className="shrink-0 text-[11px] font-medium text-muted">
            From
          </label>
          <div className="w-36 max-w-full">
            <input
              id="visits-from"
              type="date"
              value={from}
              onChange={(event) => updateParam("from", event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="visits-to" className="shrink-0 text-[11px] font-medium text-muted">
            To
          </label>
          <div className="w-36 max-w-full">
            <input
              id="visits-to"
              type="date"
              value={to}
              onChange={(event) => updateParam("to", event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : null}
        {!query.isLoading && !query.isError ? (
          <p className="font-mono text-[11px] text-muted">
            Showing <span className="tabular-nums">{items.length}</span> visit
            {items.length === 1 ? "" : "s"}
            {!query.hasNextPage && items.length > 0 ? " — end of list" : ""}
          </p>
        ) : null}
      </div>

      {exportError ? <ErrorBanner className="mb-4">{exportError}</ErrorBanner> : null}

      <GlassCard as="section" padding="sm" className="mb-4">
        <div
          ref={mapContainerRef}
          role="region"
          aria-label="Visits map"
          className="h-[380px] w-full overflow-hidden rounded-card border border-border"
        />
      </GlassCard>

      {query.isLoading ? (
        <LoadingSkeleton label="Loading visits…" />
      ) : query.isError && !query.isFetchNextPageError ? (
        <QueryErrorState
          title="Couldn't load visits"
          error={query.error}
          permission="visits.view_all"
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(visit) => visit.id}
            caption="Field visits"
            rowLabel={(visit) => `View visit at ${visit.placeName}`}
            onRowClick={(visit) => setDetailId(visit.id)}
            minWidthClass="min-w-[760px]"
            empty={
              <EmptyState
                title={hasFilters ? "No visits in this range" : "No visits yet"}
                message={
                  hasFilters
                    ? "Try another date range or clear the filters."
                    : "Field visits captured in the Android app will appear here."
                }
                action={
                  hasFilters ? (
                    <Button variant="secondary" size="sm" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            }
          />
          {query.isFetchNextPageError ? (
            <div className="mt-3">
              <ErrorBanner
                action={
                  <Button variant="secondary" size="sm" onClick={() => void query.fetchNextPage()}>
                    Retry
                  </Button>
                }
              >
                Couldn&apos;t load more visits — {apiErrorMessage(query.error)}
              </ErrorBanner>
            </div>
          ) : query.hasNextPage ? (
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}

      {detailId ? <VisitDetailDrawer visitId={detailId} onClose={() => setDetailId(null)} /> : null}
    </div>
  );
}
