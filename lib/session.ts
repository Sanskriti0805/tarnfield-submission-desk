import { cookies } from "next/headers";
import { getUser } from "./users";
export async function currentUser() {
  const c = await cookies();
  return getUser(c.get("tf_user")?.value);
}
