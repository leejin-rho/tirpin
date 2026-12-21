"use client";

import { Eye, EyeOff } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { signInWithEmail, signUpWithEmail } from "./trip-sharing";

type Mode = "login" | "signup";

function PasswordField({ label, name, autoComplete, disabled, errorId, onChange }: {
  label: string;
  name: string;
  autoComplete: "new-password" | "current-password";
  disabled: boolean;
  errorId?: string;
  onChange: () => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="dialog-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-control">
        <input id={id} type={visible ? "text" : "password"} name={name} autoComplete={autoComplete}
          required disabled={disabled} onChange={onChange} aria-invalid={errorId ? true : undefined}
          aria-describedby={errorId} autoCapitalize="off" spellCheck={false} />
        <button className="icon-button" type="button" aria-label={`${label} ${visible ? "숨기기" : "보기"}`}
          aria-controls={id} onClick={() => setVisible(!visible)}>
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function errorMessage(error: unknown, mode: Mode) {
  const code = (error as { code?: string } | null)?.code;
  switch (code) {
    case "invalid_credentials":
    case "user_already_exists":
    case "email_exists":
      return mode === "login" ? "이메일이나 비밀번호를 확인해 주세요." : "가입을 완료하지 못했어요. 이메일을 확인하거나 로그인해 주세요.";
    case "email_not_confirmed":
      return "받은 메일의 인증 링크를 연 뒤 다시 로그인해 주세요.";
    case "weak_password":
      return "더 긴 비밀번호를 사용하거나 문자와 숫자를 섞어 주세요.";
    case "signup_disabled":
    case "email_provider_disabled":
      return "현재 이메일 회원가입이 닫혀 있어요.";
    case "email_address_invalid":
      return "이메일 주소 형식을 확인해 주세요.";
    case "email_address_not_authorized":
      return "현재 프로젝트에서는 이 주소로 인증 메일을 보낼 수 없어요.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.";
    default:
      return mode === "login" ? "로그인하지 못했어요. 잠시 후 다시 시도해 주세요." : "가입을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}

export function EmailAuth({ initialMode = "login" }: { initialMode?: Mode }) {
  const id = useId();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [passwordMismatch, setPasswordMismatch] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const signingUp = mode === "signup";

  function changeMode(next: Mode) {
    setMode(next);
    setError("");
    setPasswordMismatch(false);
    setNeedsConfirmation(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    if (signingUp && !name) {
      setError("여행에서 사용할 이름을 입력해 주세요.");
      return;
    }
    if (signingUp && password !== form.get("passwordConfirmation")) {
      setPasswordMismatch(true);
      return;
    }
    setPending(true);
    try {
      if (signingUp) {
        if (!await signUpWithEmail(name, email.trim(), password)) setNeedsConfirmation(true);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (failure) {
      setError(errorMessage(failure, mode));
    } finally {
      setPending(false);
    }
  }

  if (needsConfirmation) {
    return (
      <div className="auth-confirmation">
        <p role="status">가입을 계속하려면 <strong>{email.trim()}</strong>의 인증 메일을 확인해 주세요.</p>
        <p className="muted">가입을 시작한 브라우저에서 메일의 인증 링크를 열어 주세요.</p>
        <button type="button" className="text-action" onClick={() => changeMode("login")}>로그인 화면으로</button>
      </div>
    );
  }

  return (
    <form className="email-auth" aria-label={signingUp ? "회원가입" : "로그인"} onSubmit={submit}>
      <div className="dialog-fields email-auth-fields" key={mode}>
        {signingUp && <label htmlFor={id + "-name"}>이름<input id={id + "-name"} name="name" autoComplete="name" maxLength={50} required disabled={pending} /></label>}
        <label htmlFor={id + "-email"}>이메일<input id={id + "-email"} type="email" name="email" autoComplete="email"
          required value={email} onChange={(event) => setEmail(event.target.value)} disabled={pending} /></label>
        <PasswordField label="비밀번호" name="password" autoComplete={signingUp ? "new-password" : "current-password"}
          disabled={pending} onChange={() => setPasswordMismatch(false)} />
        {signingUp && (
          <PasswordField label="비밀번호 확인" name="passwordConfirmation" autoComplete="new-password"
            disabled={pending} errorId={passwordMismatch ? id + "-password-mismatch" : undefined}
            onChange={() => setPasswordMismatch(false)} />
        )}
        {passwordMismatch && <p id={id + "-password-mismatch"} role="alert" className="muted">비밀번호가 일치하지 않아요.</p>}
        {error && <p role="alert" className="muted">{error}</p>}
      </div>
      <div className="auth-actions">
        <button className="text-action auth-submit" type="submit" disabled={pending}>
          {pending ? "처리 중…" : signingUp ? "가입하기" : "로그인"}
        </button>
        <button className="text-action" type="button" disabled={pending}
          onClick={() => changeMode(signingUp ? "login" : "signup")}>
          {signingUp ? "로그인으로 돌아가기" : "회원가입"}
        </button>
      </div>
    </form>
  );
}
