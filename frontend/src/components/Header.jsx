import { Heart, Plus } from "lucide-react";
export default function Header({ sell, count, saved, showSaved }) {
  return (
    <header>
      <div className="wrap row">
        <a className="brand" href="#">
          onlineairtel<span>.</span>
        </a>
        <nav>
          <a href="#explore">Explore</a>
          <a href="#how">How it works</a>
        </nav>
        <button
          className="saved"
          aria-label={"Favorites " + count}
          aria-pressed={saved}
          onClick={() => {
            showSaved();
            document.querySelector("#explore").scrollIntoView();
          }}
        >
          <Heart />
          {count || null}
        </button>
        <button className="solid" onClick={sell}>
          <Plus />
          Start selling
        </button>
      </div>
    </header>
  );
}
