// Общая логика выбора релиза: используется и при сборке (github.ts), и в браузере (scripts/release.js).

export interface ReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

export interface ReleaseLike {
  tag_name?: string;
  name?: string;
  prerelease?: boolean;
  draft?: boolean;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: ReleaseAsset[];
}

export interface Picked {
  release: ReleaseLike;
  asset: ReleaseAsset;
}

export const HUB_APK_PATTERN = /^bithub-\d+-v\d+\.\d+\.\d+\.\d+-release\.apk$/;
export const DELTA_APK_PATTERN = /^bitdelta-\d+-v\d+(\.\d+)+-release\.apk$/;

/** "v0.0.2.12" / "v0.0.1.1alpha" -> [0, 0, 2, 12]. Нет цифр -> []. */
export function versionParts(tag: string | undefined): number[] {
  const m = (tag ?? '').match(/\d+(?:\.\d+)*/);
  return m ? m[0].split('.').map(Number) : [];
}

export function compareVersions(a: string | undefined, b: string | undefined): number {
  const x = versionParts(a);
  const y = versionParts(b);
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

function withApk(releases: ReleaseLike[], pattern: RegExp): Picked[] {
  const out: Picked[] = [];
  for (const release of releases) {
    if (!release || release.draft) continue;
    const asset = release.assets?.find((a) => typeof a?.name === 'string' && pattern.test(a.name));
    if (asset) out.push({ release, asset });
  }
  return out;
}

function newest(list: Picked[]): Picked | null {
  let best: Picked | null = null;
  for (const item of list) {
    if (!best || compareVersions(item.release.tag_name, best.release.tag_name) > 0) best = item;
  }
  return best;
}

/** Самый свежий по версии релиз с подходящим APK, публичный или нет (как раньше, для bit Delta). */
export function pickAny(releases: ReleaseLike[], pattern: RegExp): Picked | null {
  return newest(withApk(releases, pattern));
}

/**
 * Два канала:
 *  - stable: самый свежий ПУБЛИЧНЫЙ релиз (prerelease = false);
 *  - beta: самый свежий пре-релиз, но только если он новее публичного (или публичных нет).
 */
export function pickChannels(
  releases: ReleaseLike[],
  pattern: RegExp
): { stable: Picked | null; beta: Picked | null } {
  const all = withApk(releases, pattern);
  const stable = newest(all.filter((p) => !p.release.prerelease));
  const pre = newest(all.filter((p) => p.release.prerelease));
  const beta = pre && (!stable || compareVersions(pre.release.tag_name, stable.release.tag_name) > 0) ? pre : null;
  return { stable, beta };
}
