import "server-only";
import { result } from "./auth";
type Suggestion = {
  placePrediction?: {
    placeId?: string;
    structuredFormat?: {
      mainText?: { text: string };
      secondaryText?: { text: string };
    };
  };
};
export async function suggestPlaces(input: string, airport: boolean) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  const unavailable = () =>
    result({ error: "Location search unavailable." }, 503);
  if (!key) return unavailable();
  try {
    const response = await fetch(
      "https://places.googleapis.com/v1/places:autocomplete",
      {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask":
            "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat",
        },
        body: JSON.stringify({
          input,
          ...(airport ? { includedPrimaryTypes: ["airport"] } : {}),
        }),
      },
    );
    if (!response.ok) return unavailable();
    const data: { suggestions?: Suggestion[] } = await response.json();
    return result({
      places: (data.suggestions ?? []).flatMap(({ placePrediction: p }) => {
        const name = p?.structuredFormat?.mainText?.text;
        return p?.placeId && name
          ? [
              {
                id: p.placeId,
                name,
                area: p.structuredFormat?.secondaryText?.text ?? "",
              },
            ]
          : [];
      }),
    });
  } catch {
    return unavailable();
  }
}
