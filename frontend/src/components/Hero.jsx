import { Search, MapPin, Banknote, ArrowRight } from "lucide-react";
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
        <form className="controls" role="search" onSubmit={(event) => {
          event.preventDefault();
          document.getElementById("explore").scrollIntoView();
        }}>
          <label>
            <Search />
            <input
              aria-label="Search livestock"
              type="search" maxLength={120}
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
          <div className="range">
            <Banknote />
            <input type="number" max="999999999999999" min="0" placeholder="Min PKR"
              aria-label="Minimum PKR price" value={f.minPrice}
              onChange={(e) => change({ minPrice: e.target.value })} />
            –
            <input type="number" max="999999999999999" min={f.minPrice || 0} placeholder="Max PKR"
              aria-label="Maximum PKR price" value={f.maxPrice}
              onChange={(e) => change({ maxPrice: e.target.value })} />
          </div>
          <button className="solid">Search <ArrowRight /></button>
        </form>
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
          <button className="reset" onClick={reset}>Reset</button>
        </div>
      </section>
    </>
  );
}
