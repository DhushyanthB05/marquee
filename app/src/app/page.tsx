import { getCatalogsEnriched } from "@/lib/data";
import { Hero } from "@/components/Hero";
import { ForYou } from "@/components/ForYou";
import { Shelf } from "@/components/Shelf";

const GENRE_SHELVES = ["Action", "Comedy", "Drama", "Sci-Fi", "Thriller", "Animation"];

export default async function HomePage() {
  const catalog = await getCatalogsEnriched();

  return (
    <>
      <Hero movies={catalog.spotlight} />

      <div className="bulb-row mx-auto mt-4 max-w-5xl opacity-70" />

      <div className="mx-auto max-w-7xl">
        <ForYou />

        <Shelf
          anchor="trending"
          title="Trending on the marquee"
          kicker="Most rated · this season"
          movies={catalog.trending}
          numbered
          priority
        />

        <Shelf
          title="The canon"
          kicker="Highest weighted ratings"
          movies={catalog.top_rated}
          numbered
        />

        <div id="genres" className="scroll-mt-24" />
        {GENRE_SHELVES.map((genre, gi) => {
          const shelf = catalog.by_genre[genre];
          if (!shelf?.length) return null;
          return (
            <Shelf
              key={genre}
              title={genre}
              kicker="Browse by genre"
              movies={shelf}
              priority={gi === 0}
            />
          );
        })}
      </div>
    </>
  );
}
