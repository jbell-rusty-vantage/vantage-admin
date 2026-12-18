/** The earlier Money view's strings (shown on Today › Finance until T2). Pulse copy lives in `pulse-model.ts`. */
export const todayCopy = {
  money: {
    ranges: { today: "Today", yesterday: "Yesterday", this_week: "This week", this_month: "This month" },
    rangeLabel: "Money range",
    fallbackRanges: { last_7_days: "Last 7 days", all_time: "All time" },
    fallbackRangeLabel: "Fallback range",
    waitingTitle: "Money is waiting on the server",
    waitingBody:
      "Lead spend per day and rep cost per lead need the Money endpoint and rep compensation in Setup → Money. Until then, this tab shows the 7-day and all-time lead cost from the Overview report.",
    cards: { leadSpend: "Lead spend", costPerLead: "Cost / lead", costPerBooked: "Cost / booked lead", repCostPerLead: "Rep cost / lead" },
    bySource: {
      title: "By source company",
      columns: { company: "Source Company", leads: "Leads", dup: "Dup", rate: "Rate", spend: "Spend", booked: "Booked", perBooked: "$ / booked", unpriced: "Unpriced" },
      unpricedHint: "Missing is not zero. Set the rate in Setup → Lead costs.",
      unpricedHref: "/setup/lead-costs",
      rateMissing: "missing",
      empty: "No Leads in this range.",
      total: "Total",
    },
    fallbackColumns: { company: "Source Company", leads: "Leads", spend: "Spend", unpriced: "Unpriced" },
    byRep: {
      title: "By rep",
      columns: { rep: "Rep", received: "Leads received", calls: "Calls", booked: "Booked", cost: "Rep cost", perLead: "Cost / lead", perBooked: "Cost / booked" },
      needsCompensation: "Needs rep compensation (server work)",
      compensationMissing: "no rate",
      empty: "No reps in this range.",
    },
    overviewError: "The Overview report could not load.",
    loadError: "The Money read failed.",
    generatedAt: (time: string) => `As of ${time}`,
    pending: "—",
  },
} as const;
