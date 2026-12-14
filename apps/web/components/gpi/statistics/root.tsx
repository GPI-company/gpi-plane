/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

// GPI: statistics of one project board: tasks by column, by member, overdue tasks.

import { useEffect, useMemo, useState } from "react";
import { observer } from "mobx-react";
import Link from "next/link";
import { EUserPermissions, EUserPermissionsLevel } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import { generateWorkItemLink } from "@plane/utils";
import { PageHead } from "@/components/core/page-title";
import { useMember } from "@/hooks/store/use-member";
import { useProject } from "@/hooks/store/use-project";
import { useProjectState } from "@/hooks/store/use-project-state";
import { useUserPermissions } from "@/hooks/store/user";
import { IssueService } from "@/services/issue";
import { GPI_BRAND_NAME } from "../branding";
import type { TStatsIssue } from "../logic";
import { computeProjectStatistics, toLocalDateKey } from "../logic";

const issueService = new IssueService();

type TIssuePage = { results?: TStatsIssue[]; next_cursor?: string; next_page_results?: boolean };

/** Every task of the project (not archived, not drafts), read page by page. */
const fetchAllProjectIssues = async (workspaceSlug: string, projectId: string): Promise<TStatsIssue[]> => {
  const issues: TStatsIssue[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 100; page++) {
    // pages follow a cursor, so they are read one after another
    // oxlint-disable-next-line no-await-in-loop
    const response = (await issueService.getIssuesWithParams(workspaceSlug, projectId, {
      per_page: 1000,
      ...(cursor ? { cursor } : {}),
    })) as TIssuePage;
    issues.push(...(response?.results ?? []));
    if (!response?.next_page_results || !response.next_cursor) break;
    cursor = response.next_cursor;
  }
  return issues;
};

type Props = {
  workspaceSlug: string;
  projectId: string;
};

export const ProjectStatisticsRoot = observer(function ProjectStatisticsRoot(props: Props) {
  const { workspaceSlug, projectId } = props;
  const { t } = useTranslation();
  const { allowPermissions } = useUserPermissions();
  const { getProjectById } = useProject();
  const { getProjectStates, fetchProjectStates } = useProjectState();
  const { getUserDetails } = useMember();
  const [issues, setIssues] = useState<TStatsIssue[] | undefined>(undefined);
  const [hasError, setHasError] = useState(false);

  const isAdmin = allowPermissions([EUserPermissions.ADMIN], EUserPermissionsLevel.PROJECT, workspaceSlug, projectId);
  const project = getProjectById(projectId);
  const states = getProjectStates(projectId);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setIssues(undefined);
    setHasError(false);
    const load = async () => {
      try {
        const [result] = await Promise.all([
          fetchAllProjectIssues(workspaceSlug, projectId),
          fetchProjectStates(workspaceSlug, projectId),
        ]);
        if (!cancelled) setIssues(result);
      } catch {
        if (!cancelled) setHasError(true);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, workspaceSlug, projectId, fetchProjectStates]);

  const stats = useMemo(
    () => (issues && states ? computeProjectStatistics(issues, states, toLocalDateKey(new Date())) : undefined),
    [issues, states]
  );

  const pageTitle = t("gpi.stats.page_title", { project: project?.name ?? GPI_BRAND_NAME });
  const memberName = (memberId: string | null) =>
    memberId === null ? t("gpi.stats.unassigned") : (getUserDetails(memberId)?.display_name ?? "—");
  const stateName = (stateId: string | null) => states?.find((state) => state.id === stateId)?.name ?? "—";

  if (!isAdmin)
    return (
      <div className="grid h-full w-full place-items-center text-body-sm-regular text-tertiary">
        <PageHead title={pageTitle} />
        {t("gpi.stats.no_access")}
      </div>
    );

  if (hasError || !stats)
    return (
      <div className="grid h-full w-full place-items-center text-body-sm-regular text-tertiary">
        <PageHead title={pageTitle} />
        {hasError ? t("gpi.stats.error") : t("gpi.stats.loading")}
      </div>
    );

  const maxColumnCount = Math.max(1, ...stats.byColumn.map((column) => column.count));

  return (
    <div className="h-full w-full overflow-y-auto">
      <PageHead title={pageTitle} />
      <div className="mx-auto flex max-w-[1100px] flex-col gap-6 p-6">
        {/* summary */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <SummaryTile label={t("gpi.stats.total")} value={stats.total} />
          <SummaryTile label={t("gpi.stats.done")} value={stats.done} />
          <SummaryTile label={t("gpi.stats.open")} value={stats.open} />
          <SummaryTile
            label={t("gpi.stats.overdue")}
            value={stats.overdue}
            tone={stats.overdue > 0 ? "danger" : undefined}
          />
        </div>

        {stats.total === 0 ? (
          <p className="text-body-sm-regular text-tertiary">{t("gpi.stats.no_tasks")}</p>
        ) : (
          <>
            {/* by column */}
            <Section title={t("gpi.stats.by_column")}>
              <ul className="flex flex-col gap-2.5">
                {stats.byColumn.map(({ state, count }) => (
                  <li key={state.id} className="grid grid-cols-[minmax(120px,220px)_1fr_48px] items-center gap-3">
                    <span className="flex min-w-0 items-center gap-2 text-body-sm-regular text-primary">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: state.color }} />
                      <span className="truncate">{state.name}</span>
                    </span>
                    <span className="h-2 overflow-hidden rounded-full bg-layer-2">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${(count / maxColumnCount) * 100}%`, backgroundColor: state.color }}
                      />
                    </span>
                    <span className="text-right text-body-sm-medium text-primary tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-body-xs-regular text-tertiary">{t("gpi.stats.done_column_hint")}</p>
            </Section>

            {/* by member */}
            <Section title={t("gpi.stats.by_member")}>
              <table className="w-full text-body-sm-regular">
                <thead>
                  <tr className="border-b border-subtle text-left text-body-xs-medium text-tertiary">
                    <th className="py-2 pr-3 font-medium">{t("gpi.stats.member")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("gpi.stats.total")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("gpi.stats.open")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("gpi.stats.done")}</th>
                    <th className="py-2 pl-3 text-right font-medium">{t("gpi.stats.overdue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byMember.map((member) => (
                    <tr key={member.memberId ?? "unassigned"} className="border-b border-subtle last:border-0">
                      <td className="py-2 pr-3 text-primary">{memberName(member.memberId)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{member.total}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{member.open}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{member.done}</td>
                      <td
                        className={`py-2 pl-3 text-right tabular-nums ${member.overdue > 0 ? "text-danger-primary" : ""}`}
                      >
                        {member.overdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            {/* overdue */}
            <Section title={`${t("gpi.stats.overdue_list")} (${stats.overdueIssues.length})`}>
              {stats.overdueIssues.length === 0 ? (
                <p className="text-body-sm-regular text-tertiary">{t("gpi.stats.no_overdue")}</p>
              ) : (
                <table className="w-full text-body-sm-regular">
                  <thead>
                    <tr className="border-b border-subtle text-left text-body-xs-medium text-tertiary">
                      <th className="py-2 pr-3 font-medium">{t("gpi.stats.task")}</th>
                      <th className="px-3 py-2 font-medium">{t("gpi.stats.column")}</th>
                      <th className="px-3 py-2 font-medium">{t("gpi.stats.assignees")}</th>
                      <th className="px-3 py-2 font-medium">{t("gpi.stats.due")}</th>
                      <th className="py-2 pl-3 text-right font-medium">{t("gpi.stats.days_overdue")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.overdueIssues.map((issue) => (
                      <tr key={issue.id} className="border-b border-subtle last:border-0">
                        <td className="max-w-[360px] py-2 pr-3">
                          <Link
                            href={generateWorkItemLink({
                              workspaceSlug,
                              projectId,
                              issueId: issue.id,
                              projectIdentifier: project?.identifier,
                              sequenceId: issue.sequence_id,
                            })}
                            className="flex min-w-0 gap-2 text-primary hover:underline"
                          >
                            <span className="shrink-0 text-tertiary">
                              {project?.identifier}-{issue.sequence_id}
                            </span>
                            <span className="truncate">{issue.name}</span>
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-secondary">{stateName(issue.state_id)}</td>
                        <td className="px-3 py-2 text-secondary">
                          {issue.assignee_ids?.length
                            ? issue.assignee_ids.map((id) => memberName(id)).join(", ")
                            : t("gpi.stats.unassigned")}
                        </td>
                        <td className="px-3 py-2 text-secondary tabular-nums">{issue.target_date?.slice(0, 10)}</td>
                        <td className="py-2 pl-3 text-right text-danger-primary tabular-nums">{issue.daysOverdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Section>
          </>
        )}
      </div>
    </div>
  );
});

function SummaryTile(props: { label: string; value: number; tone?: "danger" }) {
  const { label, value, tone } = props;
  return (
    <div className="rounded-lg border border-subtle bg-layer-1 p-4">
      <div className="text-body-xs-medium text-tertiary">{label}</div>
      <div
        className={`mt-1 text-h3-semibold tabular-nums ${tone === "danger" ? "text-danger-primary" : "text-primary"}`}
      >
        {value}
      </div>
    </div>
  );
}

function Section(props: { title: string; children: React.ReactNode }) {
  const { title, children } = props;
  return (
    <section className="rounded-lg border border-subtle bg-layer-1 p-4">
      <h2 className="mb-3 text-body-md-medium text-primary">{title}</h2>
      {children}
    </section>
  );
}
