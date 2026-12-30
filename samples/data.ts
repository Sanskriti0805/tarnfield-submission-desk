// Invented sample submissions for the fictional client. Names follow the brief's own inbox.
// Each one is built to exercise a different path through the product.
export type Loc = { address: string; city: string; state: string; building: number; contents: number; bi: number; year: string; construction: string; sprinklered: string };
export type Claim = { date: string; type: string; amount: number; status: string; note?: string };
export type Sample = {
  id: string; hoursAgo: number; broker: string; brokerContact: string; brokerEmail: string; subject: string; note: string;
  insured: string; business: string; operations: string; revenue: string; employees: string; effective: string; coverages: string;
  priorCarrier: string; statedTiv: number | null; locs: Loc[]; claims: Claim[] | null; scheduleFormat: "xlsx" | "csv"; extraApp?: string[];
};

export const SAMPLES: Sample[] = [
  {
    id: "TCI-2701", hoursAgo: 30, broker: "Halden Brokerage", brokerContact: "Megan Shaw", brokerEmail: "megan.shaw@haldenbrokerage.example",
    subject: "New submission: Delmar Print Works",
    note: "Hi team,\nPlease find attached a new submission for Delmar Print Works, a commercial printer with three plants in Ohio. They want cover from March 1. One water damage claim in the last five years, details attached. We are also showing this to two other markets, so a quick turnaround would help.\nThanks,\nMegan",
    insured: "Delmar Print Works, Inc.", business: "Commercial printing", operations: "Offset and digital commercial printing, binding and mailing services for regional retailers.",
    revenue: "$31,400,000", employees: "142", effective: "March 1, 2027", coverages: "Property and General Liability", priorCarrier: "Meridian Mutual", statedTiv: 18_400_000,
    locs: [
      { address: "410 Linden Avenue", city: "Dayton", state: "OH", building: 3_900_000, contents: 2_400_000, bi: 900_000, year: "1988", construction: "Masonry non-combustible", sprinklered: "Yes" },
      { address: "2218 Maumee Road", city: "Toledo", state: "OH", building: 3_300_000, contents: 2_000_000, bi: 800_000, year: "1996", construction: "Masonry non-combustible", sprinklered: "Yes" },
      { address: "95 Canal Street", city: "Akron", state: "OH", building: 2_800_000, contents: 1_700_000, bi: 600_000, year: "", construction: "Masonry non-combustible", sprinklered: "Yes" },
    ],
    claims: [{ date: "2024-02-11", type: "Water damage", amount: 48_200, status: "Closed", note: "Burst sprinkler pipe in Toledo bindery, repaired and pipe insulation added." }],
    scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2702", hoursAgo: 52, broker: "Halden Brokerage", brokerContact: "Megan Shaw", brokerEmail: "megan.shaw@haldenbrokerage.example",
    subject: "New submission: Orrin Cold Storage",
    note: "Hello,\nNew business for Orrin Cold Storage in Columbus. Single location, purpose built in 2004, fully sprinklered. Clean loss history. Renewal date with the current carrier is April 15.\nRegards,\nMegan",
    insured: "Orrin Cold Storage LLC", business: "Refrigerated warehousing", operations: "Public refrigerated and frozen food warehousing. Ammonia refrigeration system, 60,000 lb charge, serviced quarterly.",
    revenue: "$9,800,000", employees: "38", effective: "April 15, 2027", coverages: "Property", priorCarrier: "Northfield Insurance", statedTiv: 14_600_000,
    locs: [{ address: "7700 Alum Creek Drive", city: "Columbus", state: "OH", building: 8_200_000, contents: 4_900_000, bi: 1_500_000, year: "2004", construction: "Insulated metal panel on steel frame", sprinklered: "Yes" }],
    claims: [], scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2703", hoursAgo: 6, broker: "Pike and Lowe", brokerContact: "Daniel Lowe", brokerEmail: "dlowe@pikeandlowe.example",
    subject: "Quote request, two warehouses",
    note: "Good morning,\nQuote request for Harlow Distribution Co. Two general merchandise warehouses, both tilt-up concrete and fully sprinklered. No claims in five years. Cover needed from February 15.\nDaniel Lowe",
    insured: "Harlow Distribution Co.", business: "General warehousing and distribution", operations: "Third-party storage and distribution of packaged consumer goods. No hazardous materials, no refrigeration.",
    revenue: "$22,100,000", employees: "96", effective: "February 15, 2027", coverages: "Property and General Liability", priorCarrier: "Castleton Insurance", statedTiv: 15_300_000,
    locs: [
      { address: "5100 Decatur Boulevard", city: "Indianapolis", state: "IN", building: 5_100_000, contents: 2_600_000, bi: 700_000, year: "2009", construction: "Tilt-up concrete", sprinklered: "Yes" },
      { address: "1890 Riverport Drive", city: "Louisville", state: "KY", building: 4_200_000, contents: 2_100_000, bi: 600_000, year: "2001", construction: "Tilt-up concrete", sprinklered: "Yes" },
    ],
    claims: [], scheduleFormat: "csv",
  },
  {
    id: "TCI-2704", hoursAgo: 20, broker: "Carrow Partners", brokerContact: "Ifeoma Carrow", brokerEmail: "icarrow@carrowpartners.example",
    subject: "Fwd: Benning Hotels, property and GL",
    note: "Forwarding the Benning Hotels package. Four full-service hotels in the Southeast, all fire resistive and sprinklered. Two claims in five years. They want property and GL together, effective May 1. Happy to set up a call with their CFO.\nIfeoma",
    insured: "Benning Hotels Group", business: "Hotels", operations: "Owner and operator of four full-service hotels with restaurants and meeting space. No nightclubs.",
    revenue: "$58,000,000", employees: "610", effective: "May 1, 2027", coverages: "Property and General Liability", priorCarrier: "Atlantic Specialty", statedTiv: 62_400_000,
    locs: [
      { address: "300 Broadway", city: "Nashville", state: "TN", building: 13_500_000, contents: 3_600_000, bi: 2_400_000, year: "2011", construction: "Fire resistive", sprinklered: "Yes" },
      { address: "48 Biltmore Avenue", city: "Asheville", state: "NC", building: 9_800_000, contents: 2_600_000, bi: 1_800_000, year: "1998", construction: "Fire resistive", sprinklered: "Yes" },
      { address: "901 East Cary Street", city: "Richmond", state: "VA", building: 11_600_000, contents: 3_100_000, bi: 2_100_000, year: "2006", construction: "Fire resistive", sprinklered: "Yes" },
      { address: "215 Peachtree Street", city: "Atlanta", state: "GA", building: 8_200_000, contents: 2_200_000, bi: 1_500_000, year: "2015", construction: "Fire resistive", sprinklered: "Yes" },
    ],
    claims: [
      { date: "2023-07-19", type: "General liability, slip and fall", amount: 36_400, status: "Closed" },
      { date: "2025-01-08", type: "Water damage", amount: 88_000, status: "Closed", note: "Frozen pipe at Asheville property." },
    ],
    scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2705", hoursAgo: 28, broker: "Westmere Insurance", brokerContact: "Paul Arden", brokerEmail: "paul.arden@westmereins.example",
    subject: "Submission: Lakefront Self Storage",
    note: "Hi,\nSubmission for Lakefront Self Storage, three sites in western Michigan. Total insured value is $9.6m. No losses. They added a second phase at Muskegon last year. Looking for terms by next week.\nPaul",
    insured: "Lakefront Self Storage LLC", business: "Self storage", operations: "Self-storage facilities, single storey steel buildings, gated access, no vehicle storage indoors.",
    revenue: "$4,200,000", employees: "17", effective: "March 15, 2027", coverages: "Property", priorCarrier: "Great Lakes Casualty", statedTiv: 9_600_000,
    locs: [
      { address: "1220 Plainfield Avenue", city: "Grand Rapids", state: "MI", building: 3_600_000, contents: 300_000, bi: 400_000, year: "2012", construction: "Steel", sprinklered: "No" },
      { address: "640 Chicago Drive", city: "Holland", state: "MI", building: 3_300_000, contents: 250_000, bi: 350_000, year: "2016", construction: "Steel", sprinklered: "No" },
      { address: "2905 Henry Street", city: "Muskegon", state: "MI", building: 3_150_000, contents: 250_000, bi: 300_000, year: "2019", construction: "Steel", sprinklered: "No" },
    ],
    claims: [], scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2706", hoursAgo: 44, broker: "Pike and Lowe", brokerContact: "Daniel Lowe", brokerEmail: "dlowe@pikeandlowe.example",
    subject: "New business: Tolland Furniture",
    note: "Hello,\nNew business for Tolland Furniture, a family-owned furniture maker in High Point. One plant. Two fire claims in the last five years, both small and both in the finishing area. Current carrier is non-renewing. Need terms for April 1.\nDaniel",
    insured: "Tolland Furniture Company", business: "Furniture manufacturing", operations: "Manufacture of hardwood residential furniture: milling, assembly, spray finishing and upholstery. Dust collection system installed 2019.",
    revenue: "$17,600,000", employees: "121", effective: "April 1, 2027", coverages: "Property and General Liability", priorCarrier: "Piedmont Mutual (non-renewing)", statedTiv: 12_800_000,
    locs: [{ address: "1400 West Green Drive", city: "High Point", state: "NC", building: 6_800_000, contents: 3_900_000, bi: 2_100_000, year: "1962", construction: "Frame (wood)", sprinklered: "Partial, finishing area only" }],
    claims: [
      { date: "2023-09-02", type: "Fire", amount: 182_000, status: "Closed", note: "Spray booth fire, finishing area." },
      { date: "2025-05-27", type: "Fire", amount: 64_500, status: "Closed", note: "Dust collector fire, contained by staff." },
    ],
    scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2707", hoursAgo: 3, broker: "Orchard Risk", brokerContact: "Sam Whitlock", brokerEmail: "sam@orchardrisk.example",
    subject: "Kessler Machine Shop, please quote",
    note: "Please quote Kessler Machine Shop. Two shops, Tampa and Cleveland. Loss runs to follow from the current carrier, I have asked for them. Effective March 1.\nSam Whitlock",
    insured: "Kessler Machine Shop Inc.", business: "Machine shop, metal fabrication", operations: "CNC machining and light metal fabrication for industrial customers. No plating, no welding of pressure vessels.",
    revenue: "$7,300,000", employees: "44", effective: "March 1, 2027", coverages: "Property and General Liability", priorCarrier: "Suncoast Commercial", statedTiv: 8_300_000,
    locs: [
      { address: "5512 West Hillsborough Avenue", city: "Tampa", state: "FL", building: 2_900_000, contents: 1_800_000, bi: 500_000, year: "1994", construction: "Masonry non-combustible", sprinklered: "No" },
      { address: "3301 Train Avenue", city: "Cleveland", state: "OH", building: 1_600_000, contents: 1_200_000, bi: 300_000, year: "1981", construction: "Masonry non-combustible", sprinklered: "No" },
    ],
    claims: null, scheduleFormat: "xlsx",
  },
  {
    id: "TCI-2708", hoursAgo: 70, broker: "Carrow Partners", brokerContact: "Ifeoma Carrow", brokerEmail: "icarrow@carrowpartners.example",
    subject: "New submission: Ridgeway Foods",
    note: "New submission for Ridgeway Foods, a frozen vegetable processor with plants in Madison and Des Moines. Four claims in five years, the largest an equipment breakdown in 2024. Both plants sprinklered. Effective June 1.\nIfeoma",
    insured: "Ridgeway Foods, Inc.", business: "Food processing", operations: "Processing, freezing and packing of vegetables. Ammonia refrigeration at both plants.",
    revenue: "$74,000,000", employees: "380", effective: "June 1, 2027", coverages: "Property and General Liability", priorCarrier: "Heartland Insurance", statedTiv: 31_100_000,
    locs: [
      { address: "4401 Packers Avenue", city: "Madison", state: "WI", building: 11_400_000, contents: 6_700_000, bi: 3_200_000, year: "1999", construction: "Masonry non-combustible", sprinklered: "Yes" },
      { address: "2200 Dean Avenue", city: "Des Moines", state: "IA", building: 5_300_000, contents: 3_100_000, bi: 1_400_000, year: "2008", construction: "Masonry non-combustible", sprinklered: "Yes" },
    ],
    claims: [
      { date: "2022-11-14", type: "Water damage", amount: 27_300, status: "Closed" },
      { date: "2023-06-30", type: "General liability, product", amount: 41_000, status: "Closed" },
      { date: "2024-08-21", type: "Equipment breakdown", amount: 310_000, status: "Closed", note: "Compressor failure and ammonia release, Madison plant." },
      { date: "2025-10-03", type: "Theft", amount: 12_900, status: "Open" },
    ],
    scheduleFormat: "xlsx",
  },
];
