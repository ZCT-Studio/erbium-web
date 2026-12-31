export interface ErbiumStats {
  githubStars: number | null;
  curseforgeDownloads: number | null;
}

let cachedPromise: Promise<ErbiumStats> | null = null;

export function getErbiumStats(): Promise<ErbiumStats> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const ghHeaders: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'erbium-web-builder',
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) ghHeaders.Authorization = `Bearer ${token}`;

    const fetchStars = async (): Promise<number | null> => {
      try {
        const res = await fetch('https://ungh.cc/stars/ZCT-Studio/erbium', {
          headers: { 'User-Agent': 'erbium-web-builder' },
          signal: AbortSignal.timeout(3500),
        });
        if (res.ok) {
          const data = (await res.json()) as { totalStars?: number; stars?: Record<string, number> };
          const count = data?.totalStars ?? data?.stars?.['ZCT-Studio/erbium'];
          if (typeof count === 'number') return count;
        }
      } catch {}

      try {
        const res = await fetch('https://api.github.com/repos/ZCT-Studio/erbium', {
          headers: ghHeaders,
          signal: AbortSignal.timeout(3500),
        });
        if (res.ok) {
          const data = (await res.json()) as { stargazers_count?: number };
          if (typeof data?.stargazers_count === 'number') return data.stargazers_count;
        }
      } catch {}

      return null;
    };

    const [starsResult, cfResult] = await Promise.allSettled([
      fetchStars(),
      fetch('https://api.cfwidget.com/minecraft/mc-mods/erbium-ukm', {
        headers: { 'User-Agent': 'erbium-web-builder' },
        signal: AbortSignal.timeout(4000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const cfData =
      cfResult.status === 'fulfilled' ? (cfResult.value as { downloads?: { total?: number } } | null) : null;

    return {
      githubStars: starsResult.status === 'fulfilled' ? starsResult.value : null,
      curseforgeDownloads: typeof cfData?.downloads?.total === 'number' ? cfData.downloads.total : null,
    };
  })();

  return cachedPromise;
}
