import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasPublicDatabase, supabaseKey, supabaseUrl } from "./supabase";
import type { Command } from "../admin-server";

const storageKey = "jupiter-admin-session";
let client: SupabaseClient | undefined;

// Never initialize admin Auth during SSR or mix it with the public site's requests.
export function adminAuth() {
  if (!hasPublicDatabase || typeof window === "undefined") throw new Error("Auth unavailable");
  client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { storageKey, storage: window.sessionStorage, detectSessionInUrl: false },
  });
  return client.auth;
}

export async function signOutAdmin() {
  try {
    await adminAuth().signOut({ scope: "local" });
  } finally {
    window.sessionStorage.removeItem(storageKey);
  }
}

export async function adminCall<T = unknown>(command: Command, token?: string): Promise<T> {
  const accessToken = token ?? (await adminAuth().getSession()).data.session?.access_token;
  if (!accessToken) throw new Error("Please sign in again.");
  const response = await fetch("/api/admin", {
    method: "POST", redirect: "error", cache: "no-store",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  if (response.status === 401 || response.status === 403) {
    if (command.action !== "session") window.dispatchEvent(new Event("admin-access-denied"));
    throw new Error("Administrator access required.");
  }
  if (!response.ok) throw new Error("Admin request failed. Please try again.");
  return (await response.json()).data;
}
