import { Field } from "@/components/field";

export type TripFieldValues = { title: string; destination: string; startsOn: string; endsOn: string };

// Name, where and when: the same fields for creating a trip and changing it later.
// `id` keeps the inputs' ids unique when both forms could be on one page.
export function TripFields({ id, values, issues }: { id: string; values: Partial<TripFieldValues>; issues?: Record<string, string[]> }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${id}-title`}
          label="Trip name"
          name="title"
          placeholder="Zanzibar at Easter"
          maxLength={80}
          required
          autoComplete="off"
          defaultValue={values.title}
          errors={issues?.title}
        />
        <Field
          id={`${id}-destination`}
          label="Where"
          name="destination"
          placeholder="Zanzibar"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={values.destination}
          errors={issues?.destination}
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">When</legend>
        <p className="text-sm text-muted">Not fixed yet? Leave the dates empty and add them before funding starts.</p>
        <div className="mt-1 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-startsOn`}
            label="First day"
            name="startsOn"
            type="date"
            defaultValue={values.startsOn}
            errors={issues?.startsOn}
          />
          <Field id={`${id}-endsOn`} label="Last day" name="endsOn" type="date" defaultValue={values.endsOn} errors={issues?.endsOn} />
        </div>
      </fieldset>
    </>
  );
}

// The form's fields as the shared schema wants them: empty dates mean "not fixed yet".
export function readTripFields(form: FormData): TripFieldValues {
  const get = (key: string) => String(form.get(key) ?? "");
  return { title: get("title"), destination: get("destination"), startsOn: get("startsOn"), endsOn: get("endsOn") };
}

export const tripFieldsBody = (v: TripFieldValues) => ({
  title: v.title,
  destination: v.destination,
  startsOn: v.startsOn || undefined,
  endsOn: v.endsOn || undefined,
});
