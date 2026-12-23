"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Badge, NegativePointValue, PointValue } from "@/components/ui";
import { OfficerAvatar } from "@/components/officers/officer-avatar";
import { CappyEmptyState } from "@/components/mascot/cappy-mascot";
import { CappyPeek } from "@/components/mascot/cappy-peek";
import { TopRankPill } from "@/components/points/ranking-visuals";
import { getTopRankTier } from "@/lib/points-ranking";

export type RankingRow = {
  id: number;
  name: string;
  total_points: number;
  normal_points: number;
  negative_points: number;
};

const PODIUM_STYLES = {
  1: {
    wrapper: "sm:order-2 sm:-translate-y-1.5",
    card: "border-warning-border bg-gradient-to-b from-warning-bg/45 via-surface to-surface",
    avatarRing: "ring-2 ring-warning/70 ring-offset-2 ring-offset-surface",
    size: "xl" as const,
  },
  2: {
    wrapper: "sm:order-1",
    card: "border-info-border bg-gradient-to-b from-info-bg/35 via-surface to-surface",
    avatarRing: "ring-2 ring-info/60 ring-offset-2 ring-offset-surface",
    size: "lg" as const,
  },
  3: {
    wrapper: "sm:order-3",
    card: "border-teal-border bg-gradient-to-b from-teal-bg/35 via-surface to-surface",
    avatarRing: "ring-2 ring-teal/60 ring-offset-2 ring-offset-surface",
    size: "lg" as const,
  },
} as const;

export default function PointsRankingTableClient({
  rows,
  actorId,
  periodQuery,
}: {
  rows: RankingRow[];
  actorId: number;
  periodQuery?: string;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();

  const indexedRows = rows.map((officer, index) => ({
    officer,
    rank: index + 1,
  }));
  const filteredRows = normalized
    ? indexedRows.filter(({ officer }) =>
        officer.name.toLowerCase().includes(normalized),
      )
    : indexedRows;

  const showPodium =
    !normalized &&
    indexedRows.length >= 3 &&
    (indexedRows[0]?.officer.total_points ?? 0) > 0;
  const podiumEntries = showPodium ? indexedRows.slice(0, 3) : [];

  const officerHref = (officerId: number) =>
    `/officers/${officerId}${periodQuery ? `?period=${encodeURIComponent(periodQuery)}` : ""}` as Route;

  return (
    <div className="points-ranking-wrap space-y-4">
      {showPodium && (
        <section aria-label="Top 3 officers" className="pt-6 sm:pt-8">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            {podiumEntries.map(({ officer, rank }) => {
              const tier = rank as 1 | 2 | 3;
              const style = PODIUM_STYLES[tier];
              const isMe = officer.id === actorId;
              return (
                <div key={officer.id} className={`relative ${style.wrapper}`}>
                  {tier === 1 && (
                    <CappyPeek
                      height={40}
                      className="absolute -top-[36px] right-4 hidden sm:block"
                    />
                  )}
                  <Link
                    href={officerHref(officer.id)}
                    data-podium-rank={tier}
                    className={`group flex flex-col items-center gap-2.5 rounded-lg border px-4 py-4 text-center transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${style.card}`}
                  >
                    <TopRankPill tier={tier} />
                    <OfficerAvatar
                      officerId={officer.id}
                      name={officer.name}
                      size={style.size}
                      className={`${style.avatarRing} transition-transform group-hover:scale-105`}
                    />
                    <div className="min-w-0 max-w-full space-y-1">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {officer.name}
                        </span>
                        {isMe && <Badge tone="blue">You</Badge>}
                      </div>
                      <p className="m-0 text-lg font-bold tracking-tight tabular-nums">
                        <PointValue value={officer.total_points ?? 0} />{" "}
                        <span className="text-xs font-medium text-muted">
                          pts
                        </span>
                      </p>
                      {(officer.negative_points ?? 0) > 0 && (
                        <p className="m-0 text-[11px] tabular-nums text-muted">
                          <PointValue value={officer.normal_points ?? 0} />{" "}
                          normal{" · "}−
                          <NegativePointValue
                            value={officer.negative_points ?? 0}
                          />{" "}
                          neg
                        </p>
                      )}
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {rows.length > 5 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            placeholder="Find officer in ranking…"
            aria-label="Find officer in ranking"
            className="w-full max-w-xs text-sm"
          />
          {normalized && (
            <span className="text-xs font-medium tabular-nums text-muted">
              {filteredRows.length} of {rows.length} shown
            </span>
          )}
        </div>
      )}
      {filteredRows.length === 0 ? (
        <CappyEmptyState
          scene="detective"
          compact
          role="status"
          title={`No officers match “${query.trim()}”.`}
        />
      ) : (
        <>
          <ul
            aria-label="Officer ranking"
            className="m-0 list-none divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface p-0 md:hidden"
          >
            {filteredRows.map(({ officer, rank }) => {
              const points = officer.total_points ?? 0;
              const isMe = officer.id === actorId;
              const tier = getTopRankTier(rank);
              const rankAccent =
                tier === 1
                  ? "font-semibold text-warning"
                  : tier === 2
                    ? "font-semibold text-info"
                    : tier === 3
                      ? "font-semibold text-teal"
                      : isMe
                        ? "font-semibold text-brand"
                        : "text-muted";
              const rowClass = [
                tier ? `ranking-row-tier-${tier}` : null,
                isMe ? "bg-brand-bg/35" : null,
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <li
                  key={officer.id}
                  id={isMe ? "my-rank-mobile" : undefined}
                  className={`flex scroll-mt-4 items-center justify-between gap-3 px-3 py-2.5 ${rowClass}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`w-6 shrink-0 text-xs tabular-nums ${rankAccent}`}
                    >
                      {rank}
                    </span>
                    <OfficerAvatar
                      officerId={officer.id}
                      name={officer.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          className="points-officer-link truncate"
                          href={officerHref(officer.id)}
                        >
                          {officer.name}
                        </Link>
                        {tier && <TopRankPill tier={tier} />}
                        {isMe && <Badge tone="blue">You</Badge>}
                      </div>
                      {(officer.negative_points ?? 0) > 0 && (
                        <p className="m-0 text-[11px] tabular-nums text-muted">
                          <PointValue value={officer.normal_points ?? 0} />{" "}
                          normal · −
                          <NegativePointValue
                            value={officer.negative_points ?? 0}
                          />{" "}
                          neg
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm font-semibold tabular-nums">
                    <PointValue value={points} />
                  </div>
                </li>
              );
            })}
          </ul>

          <div
            className="table-frame table-frame--compact table-frame--keyboard-scroll hidden overflow-x-auto rounded-lg border border-border md:block"
            role="region"
            aria-label="Officer ranking"
            tabIndex={0}
          >
            <table className="points-ranking-table">
              <colgroup>
                <col className="w-20" />
                <col />
                <col className="w-40" />
                <col className="w-40" />
                <col className="w-40" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Officer</th>
                  <th scope="col" className="text-right">
                    Normal Points
                  </th>
                  <th scope="col" className="text-right">
                    Negative Points
                  </th>
                  <th scope="col" className="text-right">
                    Overall Points
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(({ officer, rank }) => {
                  const points = officer.total_points ?? 0;
                  const isMe = officer.id === actorId;
                  const tier = getTopRankTier(rank);
                  const rankAccent =
                    tier === 1
                      ? "font-semibold text-warning"
                      : tier === 2
                        ? "font-semibold text-info"
                        : tier === 3
                          ? "font-semibold text-teal"
                          : isMe
                            ? "font-semibold text-brand"
                            : "text-muted";
                  const rowClass = [
                    tier ? `ranking-row-tier-${tier}` : null,
                    isMe ? "bg-brand-bg/35" : null,
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <tr
                      key={officer.id}
                      id={isMe ? "my-rank" : undefined}
                      data-rank-tier={tier ?? undefined}
                      className={rowClass || undefined}
                    >
                      <td>
                        <span className={`tabular-nums ${rankAccent}`}>
                          {rank}
                        </span>
                      </td>
                      <td>
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <OfficerAvatar
                            officerId={officer.id}
                            name={officer.name}
                            size="xs"
                          />
                          <Link
                            className="points-officer-link"
                            href={officerHref(officer.id)}
                          >
                            {officer.name}
                          </Link>
                          {tier && <TopRankPill tier={tier} />}
                          {isMe && <Badge tone="blue">You</Badge>}
                        </span>
                      </td>
                      <td className="points-total text-right">
                        <PointValue value={officer.normal_points ?? 0} />
                      </td>
                      <td className="text-right text-sm font-semibold tabular-nums">
                        <NegativePointValue
                          value={officer.negative_points ?? 0}
                        />
                      </td>
                      <td className="points-total text-right">
                        <PointValue value={points} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
