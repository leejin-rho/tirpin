export function validInvite(code: string | null): code is string {
  return code !== null && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(code);
}

export function withInvite(path: "/" | "/login", code: string | null) {
  return validInvite(code) ? `${path}?${new URLSearchParams({ invite: code })}` : path;
}
