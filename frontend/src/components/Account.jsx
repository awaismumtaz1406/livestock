import { useState } from "react";
import { ArrowRight, BadgeCheck, Eye, EyeOff, MailCheck, LogOut } from "lucide-react";
import { api } from "../services/api";
import "./account.css";

export const accountPages = {
  "/signup": "Sign up",
  "/login": "Log in",
  "/verify-email": "Verify email",
  "/account": "My account",
};

function Password({ creating }) {
  const [visible, show] = useState(false);
  return <div className="password-field">
    <label htmlFor="password">{creating ? "Create password" : "Password"}</label>
    <input id="password" name="password" required maxLength={128}
      minLength={creating ? 15 : 1} type={visible ? "text" : "password"}
      autoComplete={creating ? "new-password" : "current-password"} />
    <button type="button" aria-label={visible ? "Hide password" : "Show password"}
      onClick={() => show(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
  </div>;
}

export default function Account({ path, user }) {
  const creating = path === "/verify-email";
  const signup = path === "/signup";
  const [verified, setVerified] = useState("");
  const [recipient, setRecipient] = useState("");
  const [delivery, setDelivery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const token = new URLSearchParams(location.hash.slice(1)).get("token");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (user && !creating) {
        await api.auth("logout", {});
        location.replace("/login");
      } else if (signup) {
        const result = await api.auth(recipient ? "resend" : "signup", { email: recipient || values.email });
        setDelivery(result.delivery);
        if (recipient) setNotice("Request received. Allow a minute between emails.");
        setRecipient(recipient || values.email);
      } else if (creating && !verified) {
        const result = await api.auth("verify-email", { ...values, token });
        history.replaceState(null, "", "/login");
        document.title = "Log in | Online Airtel";
        setVerified(result.email);
      } else {
        await api.auth("login", values);
        location.replace("/account");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (user === undefined && !creating) {
    content = <p role="status">Checking your session…</p>;
  } else if (user && !creating) {
    content = <>
      <h1>My account</h1>
      <dl>
        <dt>Name</dt><dd>{user.name}</dd>
        <dt>Email</dt><dd>{user.email}</dd>
        <dt>Account type</dt><dd>{user.role === "seller" ? "Seller" : "Buyer"}</dd>
      </dl>
      <p className="confirmed"><BadgeCheck />Email verified</p>
      <a href="/#explore">Explore livestock <ArrowRight /></a>
      <button disabled={busy}><LogOut />Log out</button>
    </>;
  } else if (recipient) {
    content = <>
      <MailCheck className="mail-icon" />
      <h1>Check your email</h1>
      <p>If <strong>{recipient}</strong> is new, use the link within 30 minutes to finish setting up your account.</p>
      {delivery === "local" && <p className="confirmed">Local preview. Open the latest message in backend/.mail on this computer. No external email was sent.</p>}
      <button className="solid" disabled={busy}>Resend verification link</button>
      <a href="/signup">Use another email</a>
      <a href="/login">Already verified? Log in</a>
    </>;
  } else if (signup) {
    content = <>
      <h1>Sign up</h1>
      <p>Verify your email first. Then choose a password and a buyer or seller account.</p>
      <label>Email address<input type="email" name="email" autoComplete="email" required maxLength={254} /></label>
      <button className="solid" disabled={busy}>{busy ? "Sending…" : "Send verification link"} <ArrowRight /></button>
      <p>Already have an account? <a href="/login">Log in</a></p>
    </>;
  } else if (creating && !verified) {
    content = token ? <>
      <h1>Finish signup</h1>
      <label>Full name<input name="name" autoComplete="name" maxLength={80} required /></label>
      <label>Account type<select name="role"><option value="buyer">Buyer</option><option value="seller">Seller</option></select></label>
      <Password creating />
      <p>Use 15 to 128 characters. A phrase of several words works well.</p>
      <button className="solid" disabled={busy}>Verify and create account <ArrowRight /></button>
      <a href="/signup">Request a new link</a>
    </> : <><h1>Link missing</h1><a href="/signup">Request a new verification link</a></>;
  } else {
    content = <>
      <h1>Log in</h1>
      {verified ? <p className="confirmed"><BadgeCheck />Email verified. Log in to continue.</p>
        : <p>Welcome back. Enter your account details.</p>}
      <label>Email address<input type="email" name="email" defaultValue={verified} autoComplete="username" required maxLength={254} /></label>
      <Password />
      <button className="solid" disabled={busy}>{busy ? "Signing in…" : "Log in"} <ArrowRight /></button>
      <p>New to Online Airtel? <a href="/signup">Sign up</a></p>
      <a href="/signup">Resend verification email</a>
    </>;
  }
  return <section className="wrap account">
    <div className="account-photo" aria-hidden="true" />
    <form key={verified || recipient || path} onSubmit={submit}>
      <div className="eyebrow">Online Airtel</div>
      {content}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  </section>;
}
