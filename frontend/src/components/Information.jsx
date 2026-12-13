import { Search, ShieldCheck, Handshake } from "lucide-react";
export default function Information() {
  return (
    <section id="how">
      <div className="wrap">
        <h2>How it works</h2>
        <div className="grid">
          {[
            [
              Search,
              "01 · Find or list",
              "Compare breeds and prices, or post your animal with a recent farm photo.",
            ],
            [
              ShieldCheck,
              "02 · Check health",
              "Ask for vaccination records and arrange an independent vet check. Sellers should share dated reports.",
            ],
            [
              Handshake,
              "03 · Agree on pickup",
              "Request a visit, confirm the animal in person and agree on pickup with the farm.",
            ],
          ].map(([Icon, title, text]) => (
            <div key={title}>
              <Icon />
              <h3>{title}</h3>
              {text}
            </div>
          ))}
        </div>
        <p>
          Demo marketplace. Verification badges are examples. Vet checks, health
          guarantees and bookings require confirmation from the farm.
        </p>
      </div>
    </section>
  );
}
