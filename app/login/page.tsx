import { Suspense } from "react";
import { LoginScreen } from "./login-screen";

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-content" aria-labelledby="auth-brand">
        <h1 id="auth-brand" className="auth-brand">Tripin</h1>
        <Suspense>
          <LoginScreen />
        </Suspense>
      </section>
    </main>
  );
}
