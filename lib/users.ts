// Stand-in for Tarnfield's single sign-on. In production these come from the identity provider.
export type Role = "assistant" | "underwriter" | "senior_underwriter" | "cuo" | "compliance";
export type User = { id: string; name: string; role: Role; title: string };

export const USERS: User[] = [
  { id: "priya", name: "Priya Nair", role: "assistant", title: "Underwriting Assistant" },
  { id: "marcus", name: "Marcus Bell", role: "assistant", title: "Underwriting Assistant" },
  { id: "elena", name: "Elena Ortiz", role: "underwriter", title: "Underwriter" },
  { id: "tom", name: "Tom Aldridge", role: "underwriter", title: "Underwriter" },
  { id: "grace", name: "Grace Lindqvist", role: "senior_underwriter", title: "Senior Underwriter (referrals)" },
  { id: "robert", name: "Robert Hale", role: "cuo", title: "Chief Underwriting Officer" },
  { id: "anita", name: "Anita Rao", role: "compliance", title: "Compliance Lead (read only)" },
];

export const DEFAULT_USER = USERS[0];
export function getUser(id?: string | null): User {
  return USERS.find((u) => u.id === id) ?? DEFAULT_USER;
}
