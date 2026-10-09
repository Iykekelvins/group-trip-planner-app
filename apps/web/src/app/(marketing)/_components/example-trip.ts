// The one example trip the landing page follows, from group chat to boarding. All amounts in kobo,
// like the API's, and they add up: the budget is the total, split equally between four friends.
export const TRIP = {
  name: "Zanzibar or bust",
  code: "GT-2412",
  from: { code: "LOS", city: "Lagos" },
  to: { code: "ZNZ", city: "Zanzibar" },
  departs: "18 Dec",
  returns: "24 Dec",
};

export const BUDGET = [
  { label: "Flights", amount: 120_000_000 },
  { label: "Villa, 6 nights", amount: 84_000_000 },
  { label: "Tours and boats", amount: 36_000_000 },
];
export const TOTAL = BUDGET.reduce((sum, b) => sum + b.amount, 0);

export const MEMBERS = [
  { name: "Ada", paid: 60_000_000 },
  { name: "Bola", paid: 45_000_000 },
  { name: "Chidi", paid: 60_000_000 },
  { name: "Dayo", paid: 19_000_000 },
];
export const SHARE = TOTAL / MEMBERS.length;
export const RECEIVED = MEMBERS.reduce((sum, m) => sum + m.paid, 0);

export const SPENT = { label: "Villa deposit", amount: 48_000_000 };

export const MILESTONES = [
  { label: "Deposit", percent: 40, due: "1 Nov" },
  { label: "Balance", percent: 100, due: "1 Dec" },
];
