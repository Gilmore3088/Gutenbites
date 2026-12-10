import { ROOMS } from "@/lib/rooms";
import "./home.css";

export function LibraryNav() {
  return (
    <nav className="library-nav">
      <a className="library-logo" href="/">
        GütenBites
      </a>
      <ul className="small-caps">
        {ROOMS.map((room) => (
          <li key={room.slug} className="library-nav-room">
            <a href={`/#${room.slug}`}>{room.shortName}</a>
          </li>
        ))}
        <li>
          <a href="/browse">All books</a>
        </li>
      </ul>
    </nav>
  );
}

export function LibraryFooter() {
  return (
    <footer className="library-footer">
      <a href="/browse">Browse all books</a>
      <p>
        All books are in the public domain. Artwork via Wikimedia Commons; the Long Room
        photograph is by Diliff (CC BY-SA).
      </p>
    </footer>
  );
}
