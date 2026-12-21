import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "./login-screen";

export const metadata: Metadata = { title: "로그인 · Tirpin" };

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-content" aria-labelledby="auth-brand">
        <h1 id="auth-brand" className="auth-brand">Tirpin</h1>
        <Suspense>
          <LoginScreen />
        </Suspense>
      </section>
    </main>
  );
}
