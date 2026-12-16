import { useState, useEffect, useRef } from "react";
import {
  BadgeCheck,
  Heart,
  MapPin,
  ShieldCheck,
  ArrowUpRight,
  X,
} from "lucide-react";
import { money } from "./Hero";
import { api } from "../services/api";

function Photo({ item }) {
  const [failed, fail] = useState(false);
  const src = item.images[0];
  if (failed) return <div className="photo">Photo unavailable</div>;
  if (src.startsWith("/livestock.png#")) {
    const n = Number(src.split("#")[1]);
    return (
      <div
        role="img"
        aria-label={item.title}
        className="photo"
        style={{
          backgroundPosition:
            (n % 2) * 100 + "% " + Math.floor(n / 2) * 50 + "%",
        }}
      />
    );
  }
  return (
    <img
      className="photo"
      referrerPolicy="no-referrer"
      src={src}
      alt={item.title}
      onError={() => fail(true)}
    />
  );
}
function Summary({ item: i, preview = false }) {
  return (
    <>
      {!preview && i.seller && <div className="badges">
        {i.seller.verified ? (
          <span><BadgeCheck /> Verified Seller</span>
        ) : (
          <span className="neutral">New seller</span>
        )}
        {i.status === "sold" && <span className="neutral">Sold</span>}
        {i.status === "reserved" && <span className="neutral">Reserved</span>}
        {i.vaccinationStatus === "Vaccinated" && (
          <span>
            <ShieldCheck />
            Vaccinated
          </span>
        )}
      </div>}
      <h3>{i.title}</h3>
      {!preview && i.seller && <div className="facts">
        {i.breed} · {i.ageMonths} months · {i.weightKg} kg
      </div>}
      <div className="row price">
        <strong>{money(i.price)}</strong>
        <span>
          <MapPin />
          {i.city}
        </span>
      </div>
    </>
  );
}
export default function Marketplace({
  signedIn,
  items,
  filters,
  change,
  saved,
  toggle,
  open,
  reset,
  message,
}) {
  return (
    <section id="explore" className="wrap">
      <div className="row heading">
        <h2>
          {filters.saved ? "Favorites" : "Explore livestock"}{" "}
          <small>({items.length})</small>
        </h2>
        <select
          aria-label="Sort listings"
          value={filters.sort}
          onChange={(e) => change({ sort: e.target.value })}
        >
          <option value="newest">Newest first</option>
          <option value="asc">Lowest price</option>
          <option value="desc">Highest price</option>
        </select>
      </div>
      <p className="note">
        Demo listings with illustrative photos and sample verification badges.
      </p>
      {message && (
        <p role="status">
          {message} <button onClick={reset}>Retry</button>
        </p>
      )}
      {!message && !items.length && (
        <p>
          No matching animals.{" "}
          <button onClick={reset}>Show all listings</button>
        </p>
      )}
      <div className="grid">
        {items.map((i) => (
          <article key={i.id}>
            <Photo item={i} />
            <button
              className="heart"
              aria-label={"Favorite " + i.title}
              aria-pressed={saved.includes(i.id)}
              onClick={() => toggle(i.id)}
            >
              <Heart />
            </button>
            <div className="body">
              <Summary item={i} preview={!signedIn} />
              <button className="book" onClick={() => open(i)}>
                {!signedIn ? "Sign up to see details" : i.status !== "available" ? "View details" : "Details & reservation"} <ArrowUpRight />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
function Choices({ label, name, options }) {
  return (
    <label>
      {label}
      <select name={name}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function ListingForm({ data }) {
  return (
    <div className="fields">
      {[
        ["title", "Listing title"],
        ["breed", "Breed"],
        ["ageMonths", "Age (months)", "number"],
        ["weightKg", "Live weight (kg)", "number"],
        ["price", "Price (PKR)", "number"],
        ["photo", "Photo URL (HTTPS)", "url"],
      ].map(([name, label, type]) => (
        <label key={name}>
          {label}
          <input
            required
            name={name}
            type={type || "text"}
            min="1"
            maxLength={type === "url" ? 2048 : 120}
          />
        </label>
      ))}
      <Choices label="Category" name="category" options={data.categories} />

      <Choices
        label="Vaccination"
        name="vaccinationStatus"
        options={["Unknown", "Vaccinated"]}
      />
    </div>
  );
}
export function Dialog({ user, modal, data, close, posted, refresh }) {
  const ref = useRef(null);
  const selling = modal === "sell";
  const [item, update] = useState(null);
  const [receipt, confirm] = useState("");
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    if (!selling)
      api
        .detail(modal.id)
        .then(update)
        .catch((e) => e.status === 401 ? location.replace("/login") : report(e.message));
    return () => node.close();
  }, [selling, modal]);
  function markReserved() {
    update((current) => ({ ...current, status: "reserved" }));
    refresh();
  }
  async function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    wait(true);
    report("");
    try {
      if (selling) {
        const { photo, ...listing } = values;
        posted(
          await api.create({
            ...listing,
            images: [photo],
          }),
        );
      } else {
        const payload = { contact: values.contact, listingId: item.id };
        const reserving = values.type === "Reserve";
        const result = reserving
          ? await api.reserve(payload)
          : await api.inquire({ ...payload, type: "Inquire" });
        if (reserving) markReserved();
        confirm(result.id);
      }
    } catch (e) {
      if (e.status === 401) return location.replace("/login");
      if (e.status === 409) markReserved();
      report(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close}>
      <div className="row">
        <h2 id="dialog-title">
          {selling ? "Start selling" : "Animal details"}
        </h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {item && (
        <>
          <Photo item={item} />
          <Summary item={item} />
          <h4>
            {item.seller.name} · {item.city}
          </h4>
          <b>Health checklist</b>
          <ul>
            <li>Seller vaccination report — {item.vaccinationStatus}</li>
            <li>Request vaccination documents</li>
            <li>Arrange a vet exam before payment</li>
          </ul>
        </>
      )}
      {!selling && !item ? <p role="status">{error || "Loading details…"}</p> : receipt ? (
        <p role="status">
          Request recorded · {receipt.slice(-8)}. Pending farm confirmation.
          No payment was taken.
        </p>
      ) : (
        <form onSubmit={submit}>
          {selling ? (
            <ListingForm data={data} />
          ) : (
            <>
              <Choices
                label="Request type"
                name="type"
                options={item.status !== "available" ? ["Inquire"] : ["Reserve", "Inquire"]}
              />
              <label>
                Mobile number
                <input
                  type="tel"
                  required
                  name="contact"
                  placeholder="03001234567"
                />
              </label>
            </>
          )}
          <p className="note">
            {selling ? "Publishing for " + user.sellerProfile.farmName + " in " + user.sellerProfile.city
              : "Use sample details. Your name and mobile number are shared with the seller when you reserve."}
          </p>
          {error && <p role="alert">{error}</p>}
          <button className="solid" disabled={busy}>
            {busy
              ? "Submitting…"
              : selling
                ? "Post listing"
                : "Submit request"}
          </button>
        </form>
      )}
    </dialog>
  );
}
