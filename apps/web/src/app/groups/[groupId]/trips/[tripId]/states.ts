// What the trip page's forms show after a submit. Lives outside actions.ts because a
// "use server" file may only export async functions.

export type AddOptionState = {
  values?: Record<string, string>; // kept on errors, so nothing has to be typed again
  message?: string;
  issues?: Record<string, string[]>;
  added?: number; // bumps on each success, to announce it and reset the form
};

export type ActionResult = { message?: string };

export type ConfirmState = {
  values?: { destination: string; startsOn: string; endsOn: string; participantIds: string[] };
  message?: string;
  issues?: Record<string, string[]>;
};

export type GoingState = { values?: string[]; message?: string; issues?: Record<string, string[]> };

export type BudgetItemState = {
  values?: Record<string, string>;
  message?: string;
  issues?: Record<string, string[]>;
  added?: number; // bumps on each success, to announce it and reset the form
};

export type SplitState = {
  values?: { type: string; amounts: Record<string, string> }; // amounts keyed by user id
  message?: string;
  issues?: Record<string, string[]>;
};

export type DeadlineRow = { label: string; dueOn: string; percent: string };

export type DeadlinesState = {
  rows?: DeadlineRow[]; // as typed (sorted by date), kept on errors
  message?: string;
  issues?: Record<string, string[]>; // "milestones" for the whole list, "milestones.<i>.<field>" per row
};

export type PayState = { values?: { amount: string }; message?: string; issues?: Record<string, string[]> };

export type SpendState = {
  values?: { description: string; amount: string; milestoneId: string };
  message?: string;
  issues?: Record<string, string[]>;
  recorded?: number; // bumps on each success, to reset the form and announce it
};

export type ItineraryState = {
  values?: { day: string; time: string; title: string; location: string; notes: string };
  message?: string;
  issues?: Record<string, string[]>;
  added?: number; // bumps on each success, to reset the form and announce it
};

export type RefundState = {
  values?: { userId: string; amount: string; note: string };
  message?: string;
  issues?: Record<string, string[]>;
  recorded?: number; // bumps on each success, to reset the form and announce it
};
