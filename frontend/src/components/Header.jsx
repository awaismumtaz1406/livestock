import { Heart, Plus, UserRound, ArrowUp, Sprout } from "lucide-react";

export const pages = {
  "/": "Explore",
  "/breeds": "Browse breeds",
  "/how-it-works": "How it works",
  "/help": "Help",
};
export const path = window.location.pathname.replace(/\/+$/, "") || "/";
const explore = "/#explore";

function Brand() {
  return <a className="brand" href="/" aria-label="Online Airtel home">
    <Sprout aria-hidden="true" />Online Airtel
  </a>;
}

export default function Header({ demo, user, count, saved, showSaved, reset }) {
  return (
    <header id="top">
      <div className="wrap row">
        <Brand />
        <nav aria-label="Main">
          {Object.entries(pages).map(([url, label]) => (
            <a key={url} href={url === "/" ? explore : url}
              onClick={url === "/" && path === "/" ? reset : undefined}
              aria-current={path === url ? "page" : undefined}>{label}</a>
          ))}
        </nav>
        <button className="saved" aria-label={"Favorites " + count}
          aria-pressed={saved} onClick={showSaved}>
          <Heart />{count || null}
        </button>
        {demo ? <a className="solid portal" href="/how-it-works">Buying guide</a> : <>
        <a className="account-link" href={user ? "/account" : "/login"} aria-label={user ? "My account" : "Log in"}>
          <UserRound /><span>{user ? "My account" : "Log in"}</span>
        </a>
        {user?.role === "admin" ? <a className="solid portal" href="/admin">Admin review</a>
          : <a className="solid portal" href="/seller"><Plus />{user?.role === "seller" ? "Seller center" : "Start selling"}</a>}
        </>}
      </div>
    </header>
  );
}

export function Footer({ user, categories, reset }) {
  return (
    <footer>
      <div className="wrap">
        <div className="footer-links">
          <div>
            <Brand />
            <p>Discover livestock across Pakistan. Compare animals, reserve a listing or register your farm.</p>
          </div>
          <div>
            <h2>Marketplace</h2>
            <a href={explore} onClick={path === "/" ? reset : undefined}>All listings</a>
            <a href="/breeds">Browse breeds</a>
            <a href="/how-it-works">Buying guide</a>
          </div>
          {categories.length > 0 && <div>
            <h2>Livestock</h2>
            {categories.map(c => <a key={c} href={"/?category=" + encodeURIComponent(c) + "#explore"}>{c}</a>)}
          </div>}
          <div>
            <h2>Account & help</h2>
            <a href={user ? "/account" : "/signup"}>{user ? "Account overview" : "Create account"}</a>
            <a href={user?.role === "admin" ? "/admin" : "/seller"}>{user?.role === "admin" ? "Review applications" : "Sell livestock"}</a>
            <a href="/how-it-works?for=sellers">Selling guide</a>
            <a href="/help">Common questions</a>
          </div>
        </div>
        <div className="row copyright">
          <p>© {new Date().getFullYear()} Online Airtel · Demo marketplace</p>
          <a href="#top">Back to top <ArrowUp /></a>
        </div>
      </div>
    </footer>
  );
}
