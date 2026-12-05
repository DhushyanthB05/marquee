/** Mood curation — mirrors the shelf definitions in ml/pipeline.py. */

export const MOOD_GENRES: Record<string, string[]> = {
  "Mind-Bending": ["Sci-Fi", "Mystery", "Thriller"],
  "Feel-Good": ["Comedy", "Family", "Romance", "Music"],
  "Adrenaline Rush": ["Action", "Adventure", "Thriller"],
  "Dark & Gripping": ["Crime", "Drama", "Film-Noir"],
  "Laugh Out Loud": ["Comedy", "Musical"],
  "Heart & Soul": ["Drama", "Romance"],
  "Beyond Reality": ["Fantasy", "Animation", "Sci-Fi"],
  "True Stories": ["Documentary", "History", "War"],
};

export function genresForMood(mood: string): string[] | null {
  return MOOD_GENRES[mood] ?? null;
}
