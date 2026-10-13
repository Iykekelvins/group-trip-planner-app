import { Check } from "lucide-react";

// "Who's going": a chip per group member. Each chip is a real checkbox named participantIds, so
// the form sends one entry per ticked person, and it works by keyboard and without JavaScript.
export function PeoplePicker({
  id,
  members,
  picked,
  myId,
  errors,
}: {
  id: string; // for the error message's id; unique per form on the page
  members: { id: string; name: string }[];
  picked: string[];
  myId: string;
  errors?: string[];
}) {
  const going = new Set(picked);
  return (
    <fieldset aria-describedby={errors ? `${id}-error` : undefined} className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">Who&apos;s going</legend>
      <ul className="flex flex-wrap gap-2">
        {members.map((m) => (
          <li key={m.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-border px-4 py-1.5 font-semibold transition-colors has-checked:border-primary has-checked:bg-primary-soft has-checked:text-on-primary-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
              <input type="checkbox" name="participantIds" value={m.id} defaultChecked={going.has(m.id)} className="peer sr-only" />
              <Check size={16} className="hidden peer-checked:block" aria-hidden="true" />
              {m.id === myId ? `${m.name} (you)` : m.name}
            </label>
          </li>
        ))}
      </ul>
      {errors && (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {errors.join(". ")}
        </p>
      )}
    </fieldset>
  );
}
