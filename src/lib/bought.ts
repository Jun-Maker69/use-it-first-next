// The "Bought" choice on the Review screen (BUILD_PLAN 4.4 #7). "2–3 days ago" counts as 3 (a shorter, safer date).
export const BOUGHT_CHOICES = { today: 0, days: 3, week: 7 } as const;
export type BoughtChoice = keyof typeof BOUGHT_CHOICES;
