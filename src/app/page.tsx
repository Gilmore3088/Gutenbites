import { isSupabaseConfigured } from "@/lib/config";
import { commonsImage, HALL_PAINTING, ROOMS, roomHref, type Room } from "@/lib/rooms";
import { getSupabase } from "@/lib/supabase";
import { LibraryFooter, LibraryNav } from "./library-chrome";
import "./home.css";

export const revalidate = 300;

const PAINTING_WIDTH = 1920;
const PORTRAIT_WIDTH = 600;

async function getPublishedBooks() {
  if (!isSupabaseConfigured()) return [];

  const { data, error } = await getSupabase()
    .from("titles")
    .select("id, gutenberg_id")
    .eq("status", "published");

  if (error) {
    // The page still works without ids: every button falls back to /browse
    console.error("Homepage could not load published books:", error.message);
    return [];
  }
  return data ?? [];
}

const background = (file: string) => ({
  backgroundImage: `url('${commonsImage(file, PAINTING_WIDTH)}')`,
});

function RoomSection({ room, href }: { room: Room; href: string }) {
  return (
    <section className="room" id={room.slug} style={background(room.painting)}>
      <div className="room-text">
        <p className="small-caps">{room.place}</p>
        <h2>{room.author}</h2>
        <blockquote>&ldquo;{room.openingLine}&rdquo;</blockquote>
        <a className="room-button" href={href}>
          Listen to {room.work}
        </a>
      </div>
      <figure className="portrait">
        <img src={commonsImage(room.portrait, PORTRAIT_WIDTH)} alt={room.author} loading="lazy" />
        <figcaption>{room.author}</figcaption>
      </figure>
    </section>
  );
}

export default async function Home() {
  const books = await getPublishedBooks();

  return (
    <div className="library">
      <LibraryNav />

      <main>
        <header className="room" style={background(HALL_PAINTING)}>
          <div className="room-text">
            <p className="small-caps">The library is open</p>
            <h1>Come and sit with the great minds of history</h1>
            <blockquote>Every door leads to someone who has been waiting to talk.</blockquote>
            <a className="room-button" href={`#${ROOMS[0].slug}`}>
              Enter the first room
            </a>
          </div>
        </header>

        {ROOMS.map((room) => (
          <RoomSection key={room.slug} room={room} href={roomHref(books, room.gutenbergId)} />
        ))}
      </main>

      <LibraryFooter />
    </div>
  );
}
