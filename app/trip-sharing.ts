"use client";

import { createClient, type User } from "@supabase/supabase-js";
import { type Dispatch, type SetStateAction, useEffect, useEffectEvent, useRef, useState } from "react";
import { withInvite } from "./invite-link";
import type { ShareState, Trip, Workspace } from "./trip";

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

async function rpc<Result>(name: string, args: Record<string, unknown>, accountId: string, signal?: AbortSignal) {
  if (!client) throw new Error("Supabase is unavailable");
  const { data: { session }, error: authError } = await client.auth.getSession();
  if (authError) throw authError;
  if (session?.user.id !== accountId) throw new Error("Trip account changed");

  const request = client.rpc(name, args).setHeader("Authorization", `Bearer ${session.access_token}`);
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw error;
  return data as Result;
}

type ListedTrip = SharedData & { local_key: string | null };

const joinShare = (invite: string, accountId: string) =>
  rpc<SharedData>("tirpin_join_trip", { invite_key: invite }, accountId);

export function mergeShared(trip: Pick<Trip, "id" | "coverUpload" | "coverRevision">, data: SharedData, accountId: string, draft?: Trip): Trip {
  return {
    ...(draft ?? data.snapshot),
    id: trip.id,
    coverUpload: trip.coverUpload,
    coverRevision: trip.coverRevision,
    shared: { id: data.id, invite: data.invite, members: data.members, version: data.version, accountId, dirty: Boolean(draft) },
  };
}

export function isGuest(trip: Trip | undefined) {
  return trip?.shared?.members.some((member) => member.me && member.role === "member") ?? false;
}

export function useAccountTrips(
  workspace: Workspace, setWorkspace: Dispatch<SetStateAction<Workspace>>,
  accountId: string, ready: boolean,
) {
  const creating = useRef(new Map<string, Promise<SharedData>>());
  const deleting = useRef(new Set<string>());
  const removed = useRef(new Set<string>());
  const removedLocalKeys = useRef(new Set<string>());
  const [conflicts, setConflicts] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<"setup" | "connection">();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  function acceptWrite(trip: Trip, data: SharedData, sent: string) {
    setWorkspace((current) => ({
      ...current,
      trips: current.trips.map((item) => {
        if (item.id !== trip.id || (item.shared && (
          item.shared.id !== data.id || item.shared.version > data.version
        ))) return item;
        const draft = JSON.stringify(tripSnapshot(item)) === sent ? undefined : item;
        return mergeShared(item, data, accountId, draft);
      }),
    }));
  }

  function publish(trip: Trip) {
    const pending = creating.current.get(trip.id);
    if (pending) return pending;
    if (deleting.current.has(trip.id)) return Promise.reject(new Error("Trip is being removed"));
    const snapshot = tripSnapshot(trip);
    const save = rpc<SharedData>("tirpin_create_trip", { local_key: trip.id, trip_data: snapshot }, accountId)
      .then((data) => {
        acceptWrite(trip, data, JSON.stringify(snapshot));
        return data;
      })
      .finally(() => creating.current.delete(trip.id));
    creating.current.set(trip.id, save);
    return save;
  }

  const synchronize = useEffectEvent(async (signal: AbortSignal) => {
    const trips = workspace.trips;
    const known = new Set(trips.flatMap((trip) => trip.shared ? [trip.shared.id] : []));
    let failure: "setup" | "connection" | undefined;
    try {
      const catalog = await rpc<ListedTrip[]>("tirpin_list_trips", {}, accountId, signal);
      if (signal.aborted) return;
      const knownOnServer = new Set(catalog.map((trip) => trip.id));
      const ownerKeys = new Set(catalog.map((trip) => trip.local_key));
      setWorkspace((current) => {
        const incoming = catalog.filter((row) => !removed.current.has(row.id) && !(
          row.local_key && (deleting.current.has(row.local_key) || removedLocalKeys.current.has(row.local_key))
        ));
        const byId = new Map(incoming.map((row) => [row.id, row]));
        const byLocalKey = new Map(incoming.flatMap((row) => row.local_key ? [[row.local_key, row] as const] : []));
        const reconciled = current.trips.flatMap((item) => {
          const row = (item.shared && byId.get(item.shared.id)) ?? byLocalKey.get(item.id);
          if (!row) return item.shared && known.has(item.shared.id) && !knownOnServer.has(item.shared.id) ? [] : [item];
          byId.delete(row.id);
          byLocalKey.delete(item.id);
          if (item.shared?.dirty || (item.shared && item.shared.version > row.version)) return [item];
          if (item.shared?.version === row.version && item.shared.invite === row.invite &&
            JSON.stringify(item.shared.members) === JSON.stringify(row.members)) return [item];
          return [mergeShared(item, row, accountId)];
        });
        for (const row of byId.values()) {
          const id = row.local_key ?? row.id;
          if (!deleting.current.has(id)) reconciled.push(mergeShared({ id }, row, accountId));
        }
        if (reconciled.length === current.trips.length && reconciled.every((item, index) => item === current.trips[index])) return current;
        return {
          trips: reconciled,
          recentId: reconciled.find((item) => item.id === current.recentId)?.id ?? reconciled[0]?.id ?? null,
        };
      });

      for (const trip of trips) {
        if (signal.aborted) return;
        if (deleting.current.has(trip.id)) continue;
        const shared = trip.shared;
        if (shared ? !shared.dirty || !knownOnServer.has(shared.id) || conflicts.has(shared.id) : ownerKeys.has(trip.id)) continue;
        try {
          if (shared) {
            const snapshot = tripSnapshot(trip);
            const data = await rpc<SharedData>("tirpin_update_trip", {
              trip_key: shared.id, expected_version: shared.version, trip_data: snapshot,
            }, accountId, signal);
            if (!signal.aborted) acceptWrite(trip, data, JSON.stringify(snapshot));
          } else {
            await publish(trip);
          }
        } catch (error) {
          if (shared && (error as { code?: string })?.code === "40001") {
            setConflicts((current) => new Set(current).add(shared.id));
          } else {
            failure = "connection";
          }
        }
      }
    } catch (error) {
      failure = (error as { code?: string })?.code === "PGRST202" ? "setup" : "connection";
    } finally {
      if (!signal.aborted) {
        setProblem(failure);
        setLoading(false);
      }
    }
  });

  useEffect(() => {
    if (!ready) return;
    const work = new AbortController();
    let busy = false;
    async function poll() {
      if (busy) return;
      busy = true;
      try {
        await synchronize(work.signal);
      } finally {
        busy = false;
      }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 2_000);
    window.addEventListener("focus", poll);
    return () => {
      work.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [ready, accountId]);

  async function reload(trip: Trip) {
    if (!trip.shared || refreshing) return;
    const id = trip.shared.id;
    setRefreshing(true);
    try {
      const data = await rpc<SharedData>("tirpin_read_trip", { trip_key: id }, accountId);
      setWorkspace((current) => ({
        ...current, trips: current.trips.map((item) => item.shared?.id === id ? mergeShared(item, data, accountId) : item),
      }));
      setConflicts((current) => new Set([...current].filter((conflict) => conflict !== id)));
    } catch {
      setProblem("connection");
    } finally {
      setRefreshing(false);
    }
  }

  async function remove(trip: Trip) {
    deleting.current.add(trip.id);
    try {
      const pending = await creating.current.get(trip.id)?.catch(() => undefined);
      const id = trip.shared?.id ?? pending?.id;
      await rpc<void>("tirpin_remove_trip", { trip_key: id ?? null, local_key: trip.id }, accountId);
      if (id) removed.current.add(id);
      if (!id) removedLocalKeys.current.add(trip.id);
      setWorkspace((current) => {
        const trips = current.trips.filter((item) => item.id !== trip.id);
        return { trips, recentId: trips.find((item) => item.id === current.recentId)?.id ?? trips[0]?.id ?? null };
      });
    } finally {
      deleting.current.delete(trip.id);
    }
  }

  async function join(invite: string) {
    const data = await joinShare(invite, accountId);
    removed.current.delete(data.id);
    return data;
  }

  return { conflicts, problem, loading, refreshing, publish, reload, remove, join };
}
