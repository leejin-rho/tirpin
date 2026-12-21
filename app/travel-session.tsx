"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { withInvite } from "./invite-link";
import { Itinerary } from "./itinerary";
import { useAccount } from "./trip-sharing";

export function TravelSession() {
  const router = useRouter();
  const { user, loading } = useAccount();

  useEffect(() => {
    if (!loading && !user) {
      const invite = new URLSearchParams(window.location.search).get("invite");
      router.replace(withInvite("/login", invite));
    }
  }, [loading, router, user]);

  return user ? <Itinerary key={user.id} user={user} /> : null;
}
