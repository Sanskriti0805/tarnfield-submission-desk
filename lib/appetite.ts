// Our own stand-in for Tarnfield's 22-page appetite guide. Dana Whitfield could not share the
// real entries, so every rule here is an assumption (listed in the README). Two rules are hers:
// any exception is referred, and anything above $50 million total insured value goes to the CUO.

export const GUIDE_VERSION = "Demo appetite guide, 2026 Q4 (written for this demo)";
export const CUO_TIV_LIMIT = 50_000_000;

export type Rule = {
  id: string;
  section: string;
  text: string;
  outcome: "accept" | "refer" | "outside";
};

export const ACCEPTED_STATES = [
  "OH", "PA", "MI", "IN", "IL", "WI", "MN", "IA", "MO", "KY", "TN", "NC", "VA", "MD", "NJ", "NY", "CT", "MA", "GA", "CO",
];

export const RULES: Rule[] = [
  { id: "ST-1", section: "States", outcome: "accept", text: `We write locations in: ${ACCEPTED_STATES.join(", ")}.` },
  { id: "ST-2", section: "States", outcome: "outside", text: "Locations in any other state are outside appetite. Coastal Florida, Louisiana and Texas wind exposure is not written." },
  { id: "IN-1", section: "Industries", outcome: "accept", text: "Accepted classes: commercial printing, general warehousing and distribution, self storage, light manufacturing and metal fabrication (machine shops), hotels and motels, office, retail, wholesale." },
  { id: "IN-2", section: "Industries", outcome: "refer", text: "Refer: refrigerated or cold storage (ammonia refrigeration), woodworking and furniture manufacturing, food processing, plastics, recycling, any class not listed as accepted." },
  { id: "IN-3", section: "Industries", outcome: "outside", text: "Outside appetite: fireworks or explosives, cannabis, nightclubs, vacant buildings, chemical manufacturing." },
  { id: "BL-1", section: "Buildings", outcome: "refer", text: "Refer any building built before 1970 unless the submission shows roof, wiring and plumbing updates since 2000." },
  { id: "BL-2", section: "Buildings", outcome: "refer", text: "Refer frame (wood) construction where the building value at one location is above $5 million." },
  { id: "BL-3", section: "Buildings", outcome: "refer", text: "Refer any location above $10 million total value that is not fully sprinklered." },
  { id: "BL-4", section: "Buildings", outcome: "accept", text: "Year built, construction type and sprinkler status are required for every location before a quote." },
  { id: "CL-1", section: "Claims", outcome: "accept", text: "A five-year claims history is required before a quote." },
  { id: "CL-2", section: "Claims", outcome: "refer", text: "Refer if there are more than three claims in five years, or any single claim above $250,000." },
  { id: "CL-3", section: "Claims", outcome: "refer", text: "Refer any fire claim in the last five years." },
  { id: "AU-1", section: "Authority", outcome: "refer", text: "Any exception to this guide is referred to a senior underwriter, whatever the size of the account." },
  { id: "AU-2", section: "Authority", outcome: "refer", text: "Any submission above $50 million total insured value goes to the Chief Underwriting Officer." },
  { id: "VL-1", section: "Values", outcome: "refer", text: "The total insured value must equal the sum of the location values. A difference must be resolved by a person before the value is sent to the policy system." },
];

export function guideAsText(): string {
  return RULES.map((r) => `[${r.id}] (${r.section}; ${r.outcome}) ${r.text}`).join("\n");
}
export function ruleById(id: string) {
  return RULES.find((r) => r.id === id);
}
