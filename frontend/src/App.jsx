import { useState, useEffect } from "react";
import Header, { Footer, pages, path } from "./components/Header";
import Hero from "./components/Hero";
import Marketplace, { Dialog } from "./components/Marketplace";
import { Breeds, Guide, Help, Missing } from "./components/Information";
import Workspace from "./components/Workspace";
import Account, { accountPages } from "./components/Account";
import { api } from "./services/api";

const defaults = {
  search: "",
  category: "",
  city: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
  saved: false,
};
const params = new URLSearchParams(location.search);
const admin = path === "/admin";
const home = path === "/";
document.title = (home ? "Livestock marketplace" : pages[path] || accountPages[path] || "Page not found") + " | Online Airtel";

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    let active = true;
    async function refreshUser() {
      try {
        const result = await api.auth(admin ? "admin/me" : "me");
        if (active) setUser(result.user);
      } catch {
        if (active) { setUser(null); open(null); }
      }
    }
    refreshUser();
    window.addEventListener("focus", refreshUser);
    window.addEventListener("pageshow", refreshUser);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshUser);
      window.removeEventListener("pageshow", refreshUser);
    };
  }, []);
  const [filters, set] = useState({
    ...defaults,
    search: params.get("search") || "",
    category: params.get("category") || "",
    saved: params.get("saved") === "1",
  });
  const [data, receive] = useState({ items: [], categories: [], cities: [] });
  const [message, report] = useState("Loading listings…");
  const [modal, open] = useState(null);
  const [saved, save] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("favorites")) || [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (location.hash === "#explore") document.getElementById("explore")?.scrollIntoView();
  }, []);
  function change(patch) {
    if (location.search) history.replaceState(null, "", "/" + location.hash);
    set((prev) => ({ ...prev, ...patch }));
  }
  function toggle(id) {
    const next = saved.includes(id)
      ? saved.filter((v) => v !== id)
      : [...saved, id];
    save(next);
    try {
      localStorage.setItem("favorites", JSON.stringify(next));
    } catch {
      report("Favorites are only available for this session.");
    }
  }
  const ready = user !== undefined;
  const identity = user?.id;
  useEffect(() => {
    if (admin || !ready) return;
    const controller = new AbortController();
    const params = Object.fromEntries(
      Object.entries(filters).filter(([k, v]) => k !== "saved" && v !== ""),
    );
    const timer = setTimeout(() => {
      api
        .list(home ? params : { limit: 1 }, controller.signal)
        .then((result) => {
          receive(result);
          report("");
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            report(
              "Could not load listings. Check the API and retry. " + e.message,
            );
        });
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, identity, ready]);
  function reset() {
    change(defaults);
  }
  function sell() {
    if (path === "/seller" && user?.sellerProfile?.verificationStatus === "verified") open("sell");
    else location.assign("/seller");
  }
  function posted(item) {
    if (path === "/seller") return location.reload();
    if (!home) return location.assign("/#explore");
    receive((old) => ({ ...old, items: [item, ...old.items] }));
    reset();
    open(null);
    document.querySelector("#explore").scrollIntoView();
  }
  return (
    <>
      {admin ? <header><div className="wrap row"><a className="brand" href="/admin">Online Airtel</a><a href="/">Marketplace</a></div></header> : <Header
        user={user}
        reset={reset}
        count={saved.length}
        saved={filters.saved}
        showSaved={() => {
          if (!home) return location.assign("/?saved=1#explore");
          change({ ...defaults, saved: !filters.saved });
          document.getElementById("explore").scrollIntoView();
        }}
      />}
      <main>
        {home ? <>
          <Hero {...{ filters, change, data, reset }} />
          <Marketplace
            signedIn={!!user}
            {...{ filters, change, saved, toggle, reset, message }}
            open={item => user ? open(item) : location.assign("/signup")}
            items={data.items.filter(
              (i) => !filters.saved || saved.includes(i.id),
            )}
          />
        </> : path === "/breeds" ? <Breeds />
          : path === "/how-it-works" ? <Guide sell={sell} />
          : path === "/help" ? <Help />
          : user && accountPages[path] && path !== "/verify-email"
            ? <Workspace key={user.id} path={["/login", "/signup"].includes(path) ? "/account" : path} {...{ user, sell }} />
          : accountPages[path] ? <Account path={path} user={user} /> : <Missing />}
      </main>
      {!admin && <Footer user={user} reset={reset} categories={data.categories} />}
      {modal && user && (
        <Dialog {...{ modal, data, posted, user }} refresh={() => change({})} close={() => open(null)} />
      )}
    </>
  );
}
