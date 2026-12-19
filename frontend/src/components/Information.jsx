import Pager, { pageNumber } from "./Pager";
import { useState, useEffect } from "react";
import { ArrowUpRight, ArrowRight, Plus, Search, CheckCircle2 } from "lucide-react";

const breeds = [
  ["Sahiwal", "Cattle", 0], ["Beetal", "Goat", 1], ["Kajli", "Sheep", 2],
  ["Nili-Ravi", "Buffalo", 3], ["Marecha", "Camel", 4],
  ["Cholistani", "Cattle", 5], ["Kamori", "Goat", 1],
];

function Intro({ label, title, children }) {
  return <div className="intro">
    <div className="eyebrow">{label}</div>
    <h1>{title}</h1>
    <p>{children}</p>
  </div>;
}

function useDirectory(key, fallback, items, matches) {
  const params = new URLSearchParams(location.search);
  const [filter, setFilter] = useState((params.get(key) || fallback).slice(0, 120));
  const [page, setPage] = useState(pageNumber(params.get("page")));
  function change(value) {
    setFilter(value);
    setPage(1);
  }
  const results = items.filter(item => matches(item, filter));
  const pages = Math.max(1, Math.ceil(results.length / 6));
  const current = Math.min(page, pages);
  useEffect(() => {
    const url = new URL(location.href);
    if (filter === fallback) url.searchParams.delete(key);
    else url.searchParams.set(key, filter);
    if (current === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", current);
    history.replaceState(null, "", url);
  }, [filter, fallback, key, current]);
  return [filter, change, {
    rows: results.slice((current - 1) * 6, current * 6),
    pagination: { page: current, pages },
  }];
}

export function Breeds() {
  const [category, choose, { rows, pagination }] = useDirectory("category", "All", breeds,
    ([, type], selected) => selected === "All" || selected === type);
  return <section className="wrap inside">
    <Intro label="Breed directory" title="Browse breeds">
      Choose a breed to see matching listings across Pakistan. Photos are illustrative.
    </Intro>
    <div className="pills directory">
      {["All", ...new Set(breeds.map(([, type]) => type))].map(type =>
        <button key={type} aria-pressed={category === type} onClick={() => choose(type)}>{type}</button>)}
    </div>
    <div className="grid">
      {rows.map(([name, type, i]) =>
        <a className="breed" key={name} href={"/?search=" + encodeURIComponent(name) + "&category=" + type + "#explore"}>
          <div style={{backgroundPosition: (i % 2) * 100 + "% " + Math.floor(i / 2) * 50 + "%"}} />
          <small>{type}</small><h2>{name}</h2><ArrowUpRight />
        </a>)}
    </div>
    {!rows.length && <button onClick={() => choose("All")}>Show all breeds</button>}
    <Pager label="Breed directory" pagination={pagination} />
  </section>;
}

const buying = [
  ["Find an animal", "Filter by breed, city and price. Open a listing to compare its age, weight and asking price."],
  ["Save your shortlist", "Tap the heart on a listing to save it in this browser. Use the heart in the header to see your favorites."],
  ["Try a reservation", "Log in and choose Reserve in the listing and submit a sample mobile number. The animal will show as reserved. The seller can see the request. No payment is collected."],
];

const selling = [
  ["Register your farm", "Log in and open the seller center. Submit your farm name and city for admin approval. You can still reserve animals while you wait."],
  ["Add a photo and farm details", "After approval, add a photo link, breed, age, weight, vaccination status and price in PKR."],
  ["Publish and check", "Post the listing, then open it in Explore to check the details. Track incoming reservations in the seller center."],
];

export function Guide({ sell }) {
  const seller = new URLSearchParams(location.search).get("for") === "sellers";
  return <section className="wrap inside guide">
    <div>
      <Intro label="Marketplace guide" title="How it works">
        {seller ? "From farm details to a published listing." : "From your first search to a reservation."}
      </Intro>
      <div className="switcher">
        <a href="/how-it-works" aria-current={!seller ? "page" : undefined}>For buyers</a>
        <a href="?for=sellers" aria-current={seller ? "page" : undefined}>For sellers</a>
      </div>
      <ol>
        {(seller ? selling : buying).map(([title, text]) =>
          <li key={title}><h2>{title}</h2><p>{text}</p></li>)}
      </ol>
      {seller ? <button className="solid action" onClick={sell}>List an animal <ArrowRight /></button>
        : <a className="solid action" href="/#explore">Explore livestock <ArrowRight /></a>}
    </div>
    <aside>
      <div className="portrait" style={{backgroundPosition: seller ? "0% 0%" : "100% 100%"}} />
      <h2>Before you {seller ? "publish" : "reserve"}</h2>
      {(seller ? ["Use sample farm details", "Check the price in PKR", "Test your photo link"] :
        ["Check the listing status", "Review the farm and city", "Use a sample phone number"]).map(text =>
          <p key={text}><CheckCircle2 />{text}</p>)}
      <a href="/help">Common questions <ArrowUpRight /></a>
    </aside>
  </section>;
}

const questions = [
  ["How can I find livestock near me?", "Choose a city in Explore, then narrow the results by category or price. Search also matches breeds and farm names."],
  ["Where are my favorites saved?", "Favorites are saved in this browser on this device. Clearing site data removes them."],
  ["What happens when I reserve an animal?", "The listing becomes reserved and a pending order is saved. Another buyer cannot reserve it again. Reservations persist after refresh. The seller can see your reservation and contact details. No payment is collected."],
  ["Can I ask about an animal without reserving it?", "Yes. Open the listing, choose Inquire and submit a sample mobile number. The seller can see the number under Buyer inquiries in the seller center. Availability stays unchanged."],
  ["What does Verified Seller mean?", "The badge marks an approved farm or a seeded demo farm. It does not guarantee animal health, vaccination records or seller identity."],
  ["How do I post a listing?", "Register your farm in the seller center. Once approved, select New listing, include an HTTPS Cloudinary image upload link and choose Post listing. The listing is public immediately."],
  ["What information should I enter?", "Use fictional details only. Listings, inquiries and reservations are saved in the database. Avoid personal phone numbers, addresses or identity documents."],
];

export function Help() {
  const [query, setQuery, { rows, pagination }] = useDirectory("search", "", questions,
    (pair, search) => pair.join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="wrap inside help">
    <div>
      <Intro label="Help center" title="How can we help?">Search common questions about buying, selling and saving listings.</Intro>
      <label><Search /><input type="search" placeholder="Search questions" aria-label="Search questions"
        value={query} maxLength={120} onChange={e => setQuery(e.target.value)} /></label>
      <a href="/how-it-works">Read the marketplace guide <ArrowRight /></a>
    </div>
    <div>
      {rows.map(([title, text]) => <details key={title}>
        <summary>{title}<Plus /></summary><p>{text}</p>
      </details>)}
      <Pager label="Help" pagination={pagination} />
      {!rows.length && <div role="status">No questions found. <button onClick={() => setQuery("")}>Clear search</button></div>}
    </div>
  </section>;
}

export function Missing() {
  return <section className="wrap inside">
    <Intro label="404" title="Page not found">This link may have changed.</Intro>
    <a className="solid action" href="/">Return home <ArrowRight /></a>
  </section>;
}
