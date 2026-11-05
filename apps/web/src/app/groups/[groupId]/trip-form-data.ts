import type { TripFieldValues } from "./trip-fields";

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
