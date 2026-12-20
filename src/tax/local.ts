export type Residency = "resident" | "nonresident";

export interface CityInfo {
  code: string;
  name: string;
  state: string;
  /** Percent rates, e.g. 1 for 1%. */
  residentRate: number;
  nonresidentRate: number;
  /** Personal exemption per person, in dollars. */
  exemption: number;
}

// Michigan cities that levy an income tax under the City Income Tax Act.
// Most use the standard 1% resident / 0.5% nonresident rates.
const mi = (name: string, residentRate = 1, nonresidentRate = 0.5): CityInfo => ({
  code: `MI-${name.toUpperCase().replace(/\s+/g, "-")}`,
  name,
  state: "MI",
  residentRate,
  nonresidentRate,
  exemption: 600,
});

export const CITIES: CityInfo[] = [
  mi("Albion"),
  mi("Battle Creek"),
  mi("Benton Harbor"),
  mi("Big Rapids"),
  mi("Detroit", 2.4, 1.2),
  mi("East Lansing"),
  mi("Flint"),
  mi("Grand Rapids", 1.5, 0.75),
  mi("Grayling"),
  mi("Hamtramck"),
  mi("Highland Park", 2, 1),
  mi("Hudson"),
  mi("Jackson"),
  mi("Lansing"),
  mi("Lapeer"),
  mi("Muskegon"),
  mi("Muskegon Heights"),
  mi("Pontiac"),
  mi("Port Huron"),
  mi("Portland"),
  mi("Saginaw", 1.5, 0.75),
  mi("Springfield"),
  mi("Walker"),
];

export function citiesForState(state: string): CityInfo[] {
  return CITIES.filter((c) => c.state === state);
}

export function getCity(code: string): CityInfo | undefined {
  return CITIES.find((c) => c.code === code);
}
