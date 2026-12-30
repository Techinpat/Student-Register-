type DashboardRecentItem = {
  date?: unknown;
  createdAt?: unknown;
};

export function formatDashboardApplicationDate(item: DashboardRecentItem): string {
  for (const value of [item.date, item.createdAt]) {
    if (!(typeof value === "string" || value instanceof Date) || !value) continue;

    const date = value instanceof Date ? value : new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("th-TH");
    }
  }

  return "-";
}
