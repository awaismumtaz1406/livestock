import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Eye, EyeOff, MailCheck } from "lucide-react";
import { api } from "../services/api";
import "./account.css";

export const accountPages = {
  "/signup": "Sign up",
  "/login": "Log in",
  "/verify-email": "Verify email",
  "/admin": "Admin review",
  "/seller": "Seller center",
  "/account": "My account",
};

function Password({ creating }) {
  const [visible, show] = useState(false);
  const [caps, setCaps] = useState(false);
  const [length, setLength] = useState(0);
  const checkCaps = event => setCaps(event.getModifierState("CapsLock"));
  return <>
    <div className="password-field">
    <label htmlFor="password">{creating ? "Create password" : "Password"}</label>
    <input onKeyUp={checkCaps} onKeyDown={checkCaps} onBlur={() => setCaps(false)}
      onChange={event => setLength(Array.from(event.target.value).length)}
      aria-describedby={creating ? "password-help" : undefined}
      id="password" name="password" required maxLength={128}
      minLength={creating ? 15 : 1} type={visible ? "text" : "password"}
      autoComplete={creating ? "new-password" : "current-password"} />
    <button type="button" aria-label={visible ? "Hide password" : "Show password"}
      onClick={() => show(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
    </div>
    {caps && <p role="status">Caps Lock is on.</p>}
    {creating && <p id="password-help">
      Use a unique passphrase of 15 to 128 characters. {length > 0 && length < 15
        ? `Add ${15 - length} more character${length === 14 ? "" : "s"}.`
        : length >= 15 && "Minimum length reached."}
    </p>}
  </>;
}

export default function Account({ path, user }) {
  const admin = path === "/admin";
  const listing = new URLSearchParams(location.search).get("listing");
  const backToListing = /^[a-f0-9]{24}$/.test(listing) ? "?listing=" + listing : "";
  const [activate, setActivate] = useState(false);
  const [byCode, setByCode] = useState(false);
  const creating = path === "/verify-email" || byCode;
  const signup = path === "/signup";
  const [verified, setVerified] = useState("");
  const [recipient, setRecipient] = useState("");
  const [delivery, setDelivery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get("token"));
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (creating && !byCode && token) history.replaceState(null, "", "/verify-email");
  }, [creating, byCode, token]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(seconds => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const [retry, setRetry] = useState(false);
  const blocked = cooldown > 0 && (retry || !byCode);
  async function submit(event) {
    event.preventDefault();
    if (busy || blocked) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (signup && !byCode) {
        setRetry(false);
        const result = await api.auth(recipient ? "resend" : "signup", { email: recipient || values.email });
        setDelivery(result.delivery);
        setCooldown(60);
        if (recipient) setNotice("Request received. Allow a minute between emails.");
        setRecipient(recipient || values.email);
      } else if (creating && !verified) {
        const result = byCode
          ? await api.auth("verify-code", { ...values, email: recipient })
          : await api.auth("verify-email", { ...values, token });
        history.replaceState(null, "", "/login");
        document.title = "Log in | Online Airtel";
        setCooldown(0);
        setVerified(result.email);
      } else {
        await api.auth(admin ? (activate ? "admin/activate" : "admin/login") : "login", values);
        location.replace(["/seller", "/admin"].includes(path) ? path : backToListing ? "/" + backToListing :
          location.pathname === "/" ? location.href : "/account");
      }
    } catch (err) {
      if (err.code === "CHANGE_REQUIRED") {
        setActivate(true);
        return;
      }
      if (admin && err.code === "INVALID_LOGIN") {
        setError("Check your email, password and current authenticator code.");
        return;
      }
      if (err.code === "RATE_LIMITED") {
        setRetry(true);
        setCooldown(Math.min(900, Math.max(1, err.retryAfter || 60)));
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (user === undefined && !creating) {
    content = <p role="status">Checking your session…</p>;
  } else if (recipient && !byCode) {
    content = <>
      <MailCheck className="mail-icon" />
      <h1>Check your email</h1>
      <p>If <strong>{recipient}</strong> is new, use the code or link within 30 minutes to finish setting up your account.</p>
      {delivery === "local" && <p className="confirmed">Local preview. Open the latest message in backend/.mail on this computer. No external email was sent.</p>}
      <button type="button" className="solid" disabled={busy} onClick={() => {
        setByCode(true);
        setError("");
        setNotice("");
      }}>Enter verification code</button>
      <button disabled={busy || blocked}>Resend verification link</button>
      <a href="/signup">Use another email</a>
      <a href={"/login" + backToListing}>Already verified? Log in</a>
    </>;
  } else if (signup && !byCode) {
    content = <>
      <h1>Sign up</h1>
      <p>Verify your email first. Then choose a password and a buyer or seller account.</p>
      <label>Email address<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <button className="solid" disabled={busy || blocked}>{busy ? "Sending…" : "Send verification link"} <ArrowRight /></button>
      <p>Already have an account? <a href={"/login" + backToListing}>Log in</a></p>
    </>;
  } else if (creating && !verified) {
    content = token || byCode ? <>
      <h1>Finish signup</h1>
      {byCode && <label>6-digit verification code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
      </label>}
      <label>Full name<input name="name" autoComplete="name" maxLength={80} required /></label>
      <label>Account type<select name="role"><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>
      <Password creating />
      <button className="solid" disabled={busy || blocked}>Verify and create account <ArrowRight /></button>
      {byCode ? <button type="button" disabled={busy} onClick={() => {
        setByCode(false);
        setError("");
      }}>Back to resend options</button> : <a href="/signup">Request a new link</a>}
    </> : <><h1>Link missing</h1><a href="/signup">Request a new verification link</a></>;
  } else {
    content = <>
      <h1>{admin ? "Admin login" : "Log in"}</h1>
      {admin ? <p>Only authorized administrators can review seller applications.</p> : verified ? <p className="confirmed"><BadgeCheck />Email verified. Log in to continue.</p>
        : <p>{path === "/seller" ? "Log in to register your farm or manage your listings." : "Welcome back. Enter your account details."}</p>}
      <label>Email address<input type="email" name="email" defaultValue={verified} autoComplete="username" required maxLength={254} /></label>
      <Password />
      {admin && <label>Authenticator code
        <input name="otp" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} />
      </label>}
      {activate && <>
        <p className="confirmed">Replace your temporary password before opening the admin portal.</p>
        <label>New password<input name="newPassword" type="password" autoComplete="new-password"
          required minLength={15} maxLength={128} placeholder="At least 15 characters" /></label>
      </>}
      <button className="solid" disabled={busy || blocked}>{busy ? "Signing in…" : activate ? "Set password and log in" : "Log in"} <ArrowRight /></button>
      {admin ? <a href="/login">User login</a> : <>
      <p>New to Online Airtel? <a href={"/signup" + backToListing}>Sign up</a></p>
      <a href="/signup">Resend verification email</a>
      <a href="/admin">Admin portal</a></>}
    </>;
  }
  return <section className="wrap account">
    <div className="account-photo" aria-hidden="true">
      <div><span>{admin ? "Administration" : "Pakistan’s livestock marketplace"}</span>
      <strong>{admin ? <>Seller review<br />and approvals.</> : <>From the farm<br />to your herd.</>}</strong></div>
    </div>
    <form key={verified || (byCode ? "code" : recipient) || path} onSubmit={submit}>
      <div className="eyebrow">Online Airtel</div>
      {content}
      {error && <p role="alert">{error} {creating && !verified &&
        <a href="/login">If you already finished signup, log in</a>}</p>}
      {blocked && <p className="wait-time" role="timer">
        {recipient && !retry ? "Resend available" : "Try again"} in {Math.floor(cooldown / 60)}:{String(cooldown % 60).padStart(2, "0")}
      </p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  </section>;
}
