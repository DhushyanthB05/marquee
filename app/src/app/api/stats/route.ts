import { getStats } from "@/lib/data";

/** GET /api/stats — dataset + evaluation metrics (for the About panel). */
export async function GET() {
  return Response.json(await getStats());
}
