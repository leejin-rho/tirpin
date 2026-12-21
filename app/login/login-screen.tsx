"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { EmailAuth } from "../email-auth";
import { validInvite, withInvite } from "../invite-link";
import { sharingConfigured, useAccount } from "../trip-sharing";

export function LoginScreen() {
  const router = useRouter();
  const invite = useSearchParams().get("invite");
  const { user, loading } = useAccount();

  useEffect(() => {
    if (user) router.replace(withInvite("/", invite));
  }, [invite, router, user]);

  if (user || loading) return null;
  if (!sharingConfigured) return <p className="muted">계정 연결은 Supabase를 설정한 뒤 사용할 수 있어요.</p>;
  return <EmailAuth key={invite} initialMode={validInvite(invite) ? "signup" : "login"} />;
}
