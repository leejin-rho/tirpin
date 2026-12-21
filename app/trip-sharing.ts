"use client";

import { createClient, type User } from "@supabase/supabase-js";
import { useEffect, useEffectEvent, useState } from "react";
import { withInvite } from "./invite-link";
import type { ShareState, Trip } from "./trip";

const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const sharingConfigured = Boolean(endpoint && publishableKey);
const client = endpoint && publishableKey ? createClient(endpoint, publishableKey, {
  auth: { flowType: "pkce", detectSessionInUrl: true },
}) : null;

type Snapshot = Omit<Trip, "id" | "shared" | "coverUpload" | "coverRevision">;
export type SharedData = Pick<ShareState, "id" | "invite" | "version" | "members"> & { snapshot: Snapshot };

export function useAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(sharingConfigured);
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, loading };
}

export async function signUpWithEmail(name: string, email: string, password: string) {
  if (!client) throw new Error("Supabase is unavailable");
  const invite = new URLSearchParams(window.location.search).get("invite");
  const redirect = new URL(withInvite("/", invite), window.location.origin);
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirect.toString(), data: { name } },
  });
  if (error) throw error;
  return Boolean(data.session);
}

export async function signInWithEmail(email: string, password: string) {
  if (!client) throw new Error("Supabase is unavailable");
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await client?.auth.signOut() ?? {};
  if (error) throw error;
}

export function tripSnapshot(trip: Trip): Snapshot {
  const { id, shared, coverUpload, coverRevision, ...snapshot } = trip;
  return snapshot;
}

async function rpc(name: string, args: Record<string, unknown>) {
  if (!client) throw new Error("Supabase is unavailable");
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data as SharedData;
}

export const createShare = (trip: Trip) => rpc("tirpin_create_trip", { local_key: trip.id, trip_data: tripSnapshot(trip) });
export const joinShare = (invite: string) => rpc("tirpin_join_trip", { invite_key: invite });
const readShare = (id: string) => rpc("tirpin_read_trip", { trip_key: id });
const saveShare = (trip: Trip, shared: ShareState) => rpc("tirpin_update_trip", {
  trip_key: shared.id, expected_version: shared.version, trip_data: tripSnapshot(trip),
});

export function mergeShared(trip: Trip, data: SharedData, accountId: string, keepLocal = false, dirty = false): Trip {
  return {
    ...(keepLocal ? trip : data.snapshot),
    id: trip.id,
    coverUpload: trip.coverUpload,
    coverRevision: trip.coverRevision,
    shared: { id: data.id, invite: data.invite, members: data.members, version: data.version, accountId, dirty },
  };
}

export function useSharedSync(trip: Trip | undefined, accountId: string | undefined, onData: (localId: string, data: SharedData, sent?: string) => void) {
  const [problem, setProblem] = useState<{ id: string; kind: "conflict" | "connection" }>();
  const [refreshing, setRefreshing] = useState(false);

  const tick = useEffectEvent(async () => {
    if (!trip?.shared || trip.shared.accountId !== accountId) return;
    const { shared } = trip;
    if (problem?.id === shared.id && problem?.kind === "conflict") return;
    try {
      if (shared.dirty) {
        const sent = JSON.stringify(tripSnapshot(trip));
        onData(trip.id, await saveShare(trip, shared), sent);
      } else {
        const data = await readShare(shared.id);
        if (data.version !== shared.version || JSON.stringify(data.members) !== JSON.stringify(shared.members)) {
          onData(trip.id, data);
        }
      }
      setProblem(undefined);
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      setProblem({ id: shared.id, kind: code === "40001" ? "conflict" : "connection" });
    }
  });

  const room = trip?.shared?.id;
  useEffect(() => {
    if (!room || !accountId) return;
    let busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      await tick();
      busy = false;
    };
    const timer = window.setInterval(() => void poll(), 2_000);
    void poll();
    return () => window.clearInterval(timer);
  }, [room, accountId]);

  async function reload() {
    if (!trip || !room || refreshing) return;
    setRefreshing(true);
    try {
      const data = await readShare(room);
      return data;
    } catch {
      setProblem({ id: room, kind: "connection" });
    } finally {
      setRefreshing(false);
    }
  }

  return { problem: problem?.id === room ? problem?.kind : undefined, reload, refreshing, clear: () => setProblem(undefined) };
}
