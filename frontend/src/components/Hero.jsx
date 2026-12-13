import { Search, MapPin, SlidersHorizontal } from "lucide-react";
export const money = (n) => "PKR " + Number(n).toLocaleString("en-US");
export default function Hero({
  filters: f,
  change,
  data: { categories, cities, stats },
  reset,
}) {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="eyebrow">Pakistan’s livestock marketplace</div>
          <h1>
            Find your next
            <br />
            <em>prize animal.</em>
          </h1>
          <div className="stats">
            {[
              ["Verified Farms", stats?.farms],
              ["Vaccinated Breeds", stats?.breeds],
              ["Cities Covered", stats?.cities],
            ].map(([label, value]) => (
              <div key={label}>
                <strong>{value ?? "–"}</strong>
                {label}
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap filter" aria-label="Listing filters">
        <div className="controls">
          <label>
            <Search />
            <input
              aria-label="Search livestock"
              type="search"
              placeholder="Search breed, farm or city"
              value={f.search}
              onChange={(e) => change({ search: e.target.value })}
            />
          </label>
          <label>
            <MapPin />
            <select
              aria-label="City"
              value={f.city}
              onChange={(e) => change({ city: e.target.value })}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="range">
            <SlidersHorizontal />
            {f.maxPrice ? "Up to " + money(f.maxPrice) : "Any price"}
            <input
              aria-label="Maximum PKR price"
              type="range"
              min="0"
              max="1000000"
              step="5000"
              value={f.maxPrice || 1000000}
              onChange={(e) =>
                change({
                  maxPrice: e.target.value === "1000000" ? "" : e.target.value,
                })
              }
            />
          </label>
          <button onClick={reset}>Reset</button>
        </div>
        <div className="pills">
          {["", ...categories].map((c) => (
            <button
              key={c}
              aria-pressed={f.category === c}
              onClick={() => change({ category: c })}
            >
              {c || "All"}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
