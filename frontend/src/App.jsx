import { useState, useEffect } from "react";
import Header from "./components/Header";
import Hero from "./components/Hero";
import Marketplace, { Dialog } from "./components/Marketplace";
import Information from "./components/Information";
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
export default function App() {
  const [filters, set] = useState(defaults);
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
  function change(patch) {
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
  useEffect(() => {
    const controller = new AbortController();
    const params = Object.fromEntries(
      Object.entries(filters).filter(([k, v]) => k !== "saved" && v !== ""),
    );
    const timer = setTimeout(() => {
      api
        .list(params, controller.signal)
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
  }, [filters]);
  function reset() {
    set({ ...defaults });
  }
  function posted(item) {
    receive((old) => ({ ...old, items: [item, ...old.items] }));
    reset();
    open(null);
    document.querySelector("#explore").scrollIntoView();
  }
  return (
    <>
      <Header
        sell={() => open("sell")}
        count={saved.length}
        saved={filters.saved}
        showSaved={() => change({ saved: !filters.saved })}
      />
      <main>
        <Hero {...{ filters, change, data, reset }} />
        <Marketplace
          {...{ filters, change, saved, toggle, open, reset, message }}
          items={data.items.filter(
            (i) => !filters.saved || saved.includes(i.id),
          )}
        />
        <Information />
      </main>
      {modal && (
        <Dialog {...{ modal, data, posted }} refresh={() => change({})} close={() => open(null)} />
      )}
    </>
  );
}
