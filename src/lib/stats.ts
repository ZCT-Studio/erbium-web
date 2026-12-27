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

    const [ghResult, cfResult] = await Promise.allSettled([
      fetch('https://api.github.com/repos/ZCT-Studio/erbium', {
        headers: ghHeaders,
        signal: AbortSignal.timeout(3500),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch('https://api.cfwidget.com/minecraft/mc-mods/erbium-ukm', {
        headers: { 'User-Agent': 'erbium-web-builder' },
        signal: AbortSignal.timeout(4000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const ghData = ghResult.status === 'fulfilled' ? (ghResult.value as { stargazers_count?: number } | null) : null;
    const cfData =
      cfResult.status === 'fulfilled' ? (cfResult.value as { downloads?: { total?: number } } | null) : null;

    return {
      githubStars: typeof ghData?.stargazers_count === 'number' ? ghData.stargazers_count : null,
      curseforgeDownloads: typeof cfData?.downloads?.total === 'number' ? cfData.downloads.total : null,
    };
  })();

  return cachedPromise;
}
