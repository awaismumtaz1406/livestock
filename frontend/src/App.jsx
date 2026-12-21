import { useState, useEffect } from "react";
import Header, { Footer, pages, path } from "./components/Header";
import Hero from "./components/Hero";
import Marketplace, { Dialog } from "./components/Marketplace";
import { pageNumber } from "./components/Pager";
import { Breeds, Guide, Help, Missing } from "./components/Information";
import Workspace from "./components/Workspace";
import Account, { accountPages } from "./components/Account";
import { api } from "./services/api";

const defaults = { search: "", category: "", city: "", minPrice: "", maxPrice: "", sort: "newest", saved: false, page: 1 };
const admin = path === "/admin";
const home = path === "/";
const empty = { items: [], categories: ["Cattle", "Goat", "Sheep", "Buffalo", "Camel"], cities: [] };
const validId = id => typeof id === "string" && /^[a-f0-9]{24}$/.test(id);
document.title = (home ? "Livestock marketplace" : pages[path] || accountPages[path] || "Page not found") + " | Online Airtel";

const descriptions = {
  "/": "Browse livestock across Pakistan and compare prices in PKR by city and breed.",
  "/breeds": "Explore Pakistani livestock breeds and find matching animals for sale.",
  "/how-it-works": "Learn how to reserve livestock, verify your farm and list animals on Online Airtel.",
  "/help": "Find answers about listings, farm verification, reservations and saved animals.",
};
document.querySelector('meta[name="description"]').content = descriptions[path] || document.title;

function readFilters() {
  const q = new URLSearchParams(location.search);
  const text = key => (q.get(key) || "").slice(0, 120);
  const price = key => /^\d{1,15}$/.test(text(key)) ? text(key) : "";
  return {
    search: text("search"), city: text("city"),
    category: ["Cattle", "Goat", "Sheep", "Buffalo", "Camel"].includes(text("category")) ? text("category") : "",
    sort: ["asc", "desc"].includes(text("sort")) ? text("sort") : "newest",
    saved: q.get("saved") === "1", page: pageNumber(q.get("page")),
    minPrice: price("minPrice"), maxPrice: price("maxPrice"),
  };
}

function writeFilters(filters, listing, replace) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== defaults[key]) query.set(key, key === "saved" ? "1" : value);
  }
  if (listing) query.set("listing", listing);
  const url = "/" + (query.size ? "?" + query : "") + location.hash;
  if (url !== location.pathname + location.search + location.hash) {
    history[replace ? "replaceState" : "pushState"](null, "", url);
  }
}

function selectedListing() {
  const id = new URLSearchParams(location.search).get("listing");
  return home && validId(id) ? id : null;
}

export default function App() {
  const [user, setUser] = useState();
  const [demo, setDemo] = useState(false);
  const [sessionError, sessionFailed] = useState("");
  const [filters, set] = useState(readFilters);
  const [data, receive] = useState(empty);
  const [message, report] = useState("Loading listings…");
  const [modal, open] = useState(selectedListing);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [warning, warn] = useState("");
  const [saved, save] = useState(() => {
    try {
      const ids = JSON.parse(localStorage.getItem("favorites"));
      return Array.isArray(ids) ? [...new Set(ids.filter(validId))].slice(0, 100) : [];
    } catch { return []; }
  });
  const identity = user?.id;
  const canBrowse = user !== undefined || Boolean(sessionError);
  const publicPage = Boolean(pages[path]);
  const filtered = Object.keys(defaults).some(key => key !== "page" && filters[key] !== defaults[key]);
  const indexable = !demo && publicPage && !(home && (filtered || modal));
  const canonical = new URL(publicPage ? path : "/", location.origin);
  const params = new URLSearchParams(location.search);
  const page = home ? filters.page : pageNumber(params.get("page"));
  if (page > 1) canonical.searchParams.set("page", page);
  if (path === "/how-it-works" && params.get("for") === "sellers") canonical.searchParams.set("for", "sellers");
  const favorites = filters.saved ? saved.join(",") : undefined;

  useEffect(() => {
    let revision = 0;
    async function refreshUser() {
      const current = ++revision;
      setOffline(!navigator.onLine);
      try {
        const result = await api.auth(admin ? "admin/me" : "me");
        if (current !== revision) return;
        setDemo(result.demo === true);
        setUser(result.user);
        sessionFailed("");
      } catch (error) {
        if (current !== revision) return;
        if (![401, 403].includes(error.status)) {
          setUser(previous => previous === null ? null : undefined);
          sessionFailed(error.message);
          return;
        }
        setUser(null);
        sessionFailed("");
      }
    }
    refreshUser();
    function goingOffline() { setOffline(true); }
    window.addEventListener("offline", goingOffline);
    const events = ["focus", "pageshow", "online"];
    const check = setInterval(() => {
      if (!document.hidden && navigator.onLine) refreshUser();
    }, 60000);
    events.forEach(name => window.addEventListener(name, refreshUser));
    return () => {
      revision++;
      clearInterval(check);
      window.removeEventListener("offline", goingOffline);
      events.forEach(name => window.removeEventListener(name, refreshUser));
    };
  }, []);

  useEffect(() => {
    if (!home) return;
    function restore() {
      const state = readFilters();
      set(state);
      open(selectedListing());
      writeFilters(state, selectedListing(), true);
      if (location.hash === "#explore") document.getElementById("explore")?.scrollIntoView();
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function change(patch) {
    if (!home) return;
    const next = { ...filters, page: 1, ...patch };
    const typing = ["search", "minPrice", "maxPrice"].some(key => key in patch);
    open(null);
    writeFilters(next, null, typing && Object.keys(patch).length === 1);
    set(next);
  }
  function toggle(id) {
    if (!saved.includes(id) && saved.length === 100) return warn("Remove a favorite before saving more than 100 animals.");
    const next = saved.includes(id) ? saved.filter(v => v !== id) : [...saved, id];
    save(next);
    warn("");
    try { localStorage.setItem("favorites", JSON.stringify(next)); }
    catch { warn("Favorites are available only in this tab."); }
  }

  useEffect(() => {
    if (!home || !canBrowse || offline) return;
    const controller = new AbortController();
    const { saved: onlySaved, ...params } = filters;
    if (onlySaved) params.ids = favorites;
    if (params.minPrice && params.maxPrice && Number(params.minPrice) > Number(params.maxPrice)) {
      report("Minimum price must be less than or equal to maximum price.");
      return;
    }
    if ([params.minPrice, params.maxPrice].some(value => value && !/^\d{1,15}$/.test(value))) {
      report("Use whole PKR prices from 0 to 999,999,999,999,999.");
      return;
    }
    const timer = setTimeout(async () => {
      report("Loading listings…");
      try {
        const result = await api.list({
          ...Object.fromEntries(Object.entries(params).filter(([key, value]) => key === "ids" || value !== "")),
          limit: 6,
        }, controller.signal);
        if (controller.signal.aborted) return;
        const last = Math.max(1, result.pagination.pages);
        if (filters.page > last || (filters.city && !result.cities.includes(filters.city))) {
          const next = { ...filters, page: Math.min(filters.page, last) };
          if (!result.cities.includes(filters.city)) next.city = "";
          writeFilters(next, selectedListing(), true);
          set(next);
          return;
        }
        receive(result);
        report("");
      } catch (error) {
        if (!controller.signal.aborted) report(error.message);
      }
    }, 150);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters, favorites, identity, canBrowse, offline]);

  const reset = () => change(defaults);
  const refresh = () => set(prev => ({ ...prev }));
  function sell() {
    if (path === "/seller" && user?.sellerProfile?.verificationStatus === "verified") open("sell");
    else location.assign("/seller");
  }
  function close() {
    if (home) writeFilters(filters, null, true);
    open(null);
  }
  return <>
    {indexable ? <link rel="canonical" href={canonical.href} /> : <meta name="robots" content="noindex,follow" />}
    {admin ? <header><div className="wrap row"><a className="brand" href="/admin">Online Airtel</a><a href="/">Marketplace</a></div></header> : <Header
      demo={demo} user={user} reset={reset} count={saved.length} saved={filters.saved}
      showSaved={() => {
        if (!home) return location.assign("/?saved=1#explore");
        change({ ...defaults, saved: !filters.saved });
        document.getElementById("explore").scrollIntoView();
      }}
    />}
    <main>
      {demo && !accountPages[path] && <p className="wrap notice">Read-only preview. Browse as a guest and save favorites on this device. Login and signup are paused.</p>}
      {(offline || sessionError) && <div role="alert" className="wrap notice">
        {offline ? "You’re offline. Reconnect to see current information." : sessionError}
        <button onClick={() => location.reload()}>Reload page</button>
      </div>}
      {warning && <p className="wrap notice" role="status">{warning}</p>}
      {sessionError && user !== null && !publicPage && !["/signup", "/verify-email"].includes(path) ? null : home ? <>
        <Hero {...{ filters, change, data, reset }} />
        {!demo && modal && user === null && <p className="wrap notice">Please <a href={"/login?listing=" + modal}>log in</a> to view this listing.</p>}
        <Marketplace demo={demo} signedIn={!!user} pagination={data.pagination}
          {...{ filters, change, saved, toggle, reset, message, refresh }}
          open={item => {
            if (!user) return location.assign("/login?listing=" + item.id);
            writeFilters(filters, item.id, false);
            open(item.id);
          }}
          items={message ? [] : data.items}
        />
      </> : path === "/breeds" ? <Breeds />
        : path === "/how-it-works" ? <Guide sell={sell} />
        : path === "/help" ? <Help />
        : accountPages[path] && user === undefined && !sessionError ? <p className="wrap notice" role="status">Checking account access...</p>
        : demo && ["/login", "/signup"].includes(path) ? <section className="wrap inside preview-login">
          <div className="eyebrow">Read-only preview</div>
          <h1>{accountPages[path]}</h1>
          <p>{path === "/signup" ? "Signup" : "Sign-in"} is unavailable in this preview. You can still browse livestock and save favorites on this device.</p>
          <a className="solid action" href="/#explore">Continue as guest</a>
        </section>
        : demo && accountPages[path] ? <section className="wrap inside">
          <h1>Browse the marketplace</h1>
          <p>Accounts, seller applications and reservations are unavailable in this preview.</p>
          <a href="/#explore" className="solid action">Explore livestock</a>
        </section>
        : user && accountPages[path] && path !== "/verify-email"
          ? <Workspace key={user.id} path={["/login", "/signup"].includes(path) ? "/account" : path} {...{ user, sell }} />
        : accountPages[path] ? <Account path={path} user={user} /> : <Missing />}
    </main>
    {!admin && <Footer user={user} reset={reset} categories={data.categories} />}
    {modal && user && (modal !== "sell" || user.sellerProfile?.verificationStatus === "verified") && <Dialog key={user.id + modal} {...{ modal, data, user, refresh, close }} posted={() => location.reload()} />}
  </>;
}
