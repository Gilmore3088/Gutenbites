export interface Room {
  slug: string;
  gutenbergId: number;
  author: string;
  shortName: string;
  place: string;
  work: string;
  openingLine: string;
  painting: string;
  portrait: string;
}

interface PublishedBook {
  id: string;
  gutenberg_id: number;
}

const COMMONS_FILE_BASE = "https://commons.wikimedia.org/wiki/Special:FilePath/";

export const HALL_PAINTING =
  "Long Room Interior, Trinity College Dublin, Ireland - Diliff.jpg";

export const ROOMS: readonly Room[] = [
  {
    slug: "plato",
    gutenbergId: 1497,
    author: "Plato",
    shortName: "Plato",
    place: "The marble hall",
    work: "The Republic",
    openingLine: "I went down yesterday to the Piraeus with Glaucon the son of Ariston…",
    painting: "\"The School of Athens\" by Raffaello Sanzio da Urbino.jpg",
    portrait: "Plato Silanion Musei Capitolini MC1377.jpg",
  },
  {
    slug: "bronte",
    gutenbergId: 1260,
    author: "Charlotte Brontë",
    shortName: "Brontë",
    place: "The window seat",
    work: "Jane Eyre",
    openingLine: "There was no possibility of taking a walk that day.",
    painting: "Caspar David Friedrich - Two Men Contemplating the Moon - Google Art Project.jpg",
    portrait: "Charlotte Brontë by George Richmond, 1850.png",
  },
  {
    slug: "wilde",
    gutenbergId: 844,
    author: "Oscar Wilde",
    shortName: "Wilde",
    place: "The evening party",
    work: "The Importance of Being Earnest",
    openingLine: "The truth is rarely pure and never simple.",
    painting: "Une soirée (Jean Béraud) (Musée d'Orsay)-WUS-07543.jpg",
    portrait: "Oscar Wilde by Sarony 1882 01.jpg",
  },
  {
    slug: "twain",
    gutenbergId: 76,
    author: "Mark Twain",
    shortName: "Twain",
    place: "The river",
    work: "Adventures of Huckleberry Finn",
    openingLine:
      "You don’t know about me without you have read a book by the name of The Adventures of Tom Sawyer; but that ain’t no matter.",
    painting: "Fur Traders Descending the Missouri MET DT73.jpg",
    portrait: "Mark Twain by AF Bradley.jpg",
  },
  {
    slug: "swift",
    gutenbergId: 1080,
    author: "Jonathan Swift",
    shortName: "Swift",
    place: "The lamplit salon",
    work: "A Modest Proposal",
    openingLine: "It is a melancholy object to those, who walk through this great town…",
    painting:
      "Joseph Wright of Derby - Philosopher giving a lecture on the orrery - Google Art Project.jpg",
    portrait: "Jonathan Swift by Charles Jervas detail.jpg",
  },
];

export function commonsImage(file: string, width: number): string {
  // encodeURIComponent leaves apostrophes bare, which would break a quoted CSS url()
  const name = encodeURIComponent(file).replace(/'/g, "%27");
  return `${COMMONS_FILE_BASE}${name}?width=${width}`;
}

export function roomHref(books: readonly PublishedBook[], gutenbergId: number): string {
  const book = books.find((b) => b.gutenberg_id === gutenbergId);
  return book ? `/books/${book.id}` : "/browse";
}

export function findRoom(gutenbergId: number): Room | undefined {
  return ROOMS.find((r) => r.gutenbergId === gutenbergId);
}
