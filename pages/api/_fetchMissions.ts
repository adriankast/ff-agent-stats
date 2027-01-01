import type { NextApiResponse } from "next";

type MissionT = {
  location: string;
  id: string;
  detailUrl: string;
  type: string;
  title: string;
  alarmDate: number;
};

const BASE_URL = "https://pd.service.ff-agent.com/hpWidget";

export class FetchMissionsError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function fetchFromFFAgent(path: string): Promise<Response> {
  const response = await fetch(`${BASE_URL}/${path}`).catch((err) => {
    throw new FetchMissionsError(502, `could not reach ff-agent: ${err}`);
  });
  if (!response.ok && response.status !== 404) {
    throw new FetchMissionsError(
      502,
      `ff-agent returned status code ${response.status}`
    );
  }
  return response;
}

async function parseJson<T>(response: Response): Promise<T> {
  return response.json().catch(() => {
    throw new FetchMissionsError(502, "ff-agent returned an invalid response");
  });
}

export async function fetchMissions(
  id: string,
  year: number
): Promise<MissionT[]> {
  const encodedId = encodeURIComponent(id);
  const response = await fetchFromFFAgent(`${encodedId}/${year}`);
  if (response.ok) {
    return parseJson<MissionT[]>(response);
  }

  // ff-agent returns 404 both for unknown ids and for years without missions
  // (e.g. in early January), only the index of available years tells them apart
  const indexResponse = await fetchFromFFAgent(encodedId);
  if (!indexResponse.ok) {
    throw new FetchMissionsError(404, "Unknown ff-agent id");
  }
  const { years } = await parseJson<{ years?: Record<string, unknown> }>(
    indexResponse
  );
  if (!years || year in years) {
    throw new FetchMissionsError(
      502,
      `ff-agent returned no missions for ${year} unexpectedly`
    );
  }
  return [];
}

export function sendFetchError(
  res: NextApiResponse<{ message: string }>,
  err: unknown
) {
  // do not let the CDN cache failures
  res.setHeader("Cache-Control", "no-store");
  if (err instanceof FetchMissionsError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
}
