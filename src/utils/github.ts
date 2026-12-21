// src/utils/github.ts

export interface GitHubRelease {
  version: string;
  url: string;
  size: string; // Formatting to 'X.X MB'
  publishedAt: string;
  changelog: string;
}

import { HUB_APK_PATTERN, pickAny, pickChannels, type Picked, type ReleaseLike } from './releases';

export const DELTA_APK_PATTERN = /^bitdelta-\d+-v\d+(\.\d+)+-release\.apk$/;

async function fetchReleaseList(repo: string): Promise<ReleaseLike[] | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

    const response = await fetch(`https://api.github.com/repos/${repo}/releases`, {
      headers: {
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'bit-tecnologies-website/1.0'
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn(`Failed to fetch from GitHub API for ${repo}: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();

    // Validate response structure
    if (!data || !Array.isArray(data)) {
      console.warn(`Invalid response from GitHub API for ${repo}`);
      return null;
    }
    return data as ReleaseLike[];
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      console.warn(`Timeout fetching GitHub release for ${repo}; using fallback release data.`);
    } else {
      const message = e instanceof Error ? e.message : String(e);
      console.warn(`Could not fetch GitHub release for ${repo}; using fallback release data. ${message}`);
    }
    return null;
  }
}

function toRelease(picked: Picked, repo: string, lang: string): GitHubRelease {
  const { release, asset } = picked;
  const sizeUnit = lang === 'en' ? 'MB' : 'МБ';
  const unknownLabel = lang === 'en' ? 'Unknown' : 'Неизвестно';
  const noDescLabel = lang === 'en' ? 'No release description.' : 'Нет описания релиза.';
  const locale = lang === 'en' ? 'en-US' : 'ru-RU';

  const sizeStr = typeof asset.size === 'number' && asset.size > 0
    ? (asset.size / (1024 * 1024)).toFixed(1) + ' ' + sizeUnit
    : unknownLabel;

  return {
    version: release.tag_name || release.name || 'Latest',
    url: asset.browser_download_url || release.html_url || `https://github.com/${repo}/releases/latest`,
    size: sizeStr,
    publishedAt: release.published_at ? new Date(release.published_at).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }) : unknownLabel,
    changelog: release.body || noDescLabel
  };
}

/** Самый свежий по версии релиз с подходящим APK, публичный или пре-релиз (используется для bit Delta). */
export async function fetchLatestRelease(
  repo: string,
  lang: string = 'ru',
  apkPattern: RegExp = HUB_APK_PATTERN
): Promise<GitHubRelease | null> {
  const list = await fetchReleaseList(repo);
  if (!list) return null;
  const picked = pickAny(list, apkPattern);
  if (!picked) {
    console.warn(`No release found with matching APK pattern for ${repo}`);
    return null;
  }
  return toRelease(picked, repo, lang);
}

/**
 * Для bit Delta: публичный релиз (stable) и пре-релиз новее него (beta).
 * Пока публичных релизов нет, основной считается beta — вызывающий код берёт `stable ?? beta`.
 */
export async function fetchDeltaReleases(
  lang: string = 'ru'
): Promise<{ stable: GitHubRelease | null; beta: GitHubRelease | null }> {
  const repo = 'bit-Tecnologies/bit_delta';
  const list = await fetchReleaseList(repo);
  if (!list) return { stable: null, beta: null };
  const { stable, beta } = pickChannels(list, DELTA_APK_PATTERN);
  return {
    stable: stable ? toRelease(stable, repo, lang) : null,
    beta: beta ? toRelease(beta, repo, lang) : null
  };
}

/** Для bit Hub: публичный релиз (основная кнопка) и бета (если есть пре-релиз новее публичного). */
export async function fetchHubReleases(
  lang: string = 'ru'
): Promise<{ stable: GitHubRelease | null; beta: GitHubRelease | null }> {
  const repo = 'bit-Tecnologies/bit_hub';
  const list = await fetchReleaseList(repo);
  if (!list) return { stable: null, beta: null };
  const { stable, beta } = pickChannels(list, HUB_APK_PATTERN);
  return {
    stable: stable ? toRelease(stable, repo, lang) : null,
    beta: beta ? toRelease(beta, repo, lang) : null
  };
}
