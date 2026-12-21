import { HUB_APK_PATTERN, DELTA_APK_PATTERN, pickChannels } from '../utils/releases';

const APPS = {
  hub: { repo: 'bit-Tecnologies/bit_hub', pattern: HUB_APK_PATTERN },
  delta: { repo: 'bit-Tecnologies/bit_delta', pattern: DELTA_APK_PATTERN },
};

// Страница bit Delta помечена data-release-app="delta"; на остальных страницах обновляется Hub.
function currentApp() {
  return document.querySelector('[data-release-app="delta"]') ? 'delta' : 'hub';
}

const TIMEOUT = 10000;

function getLang() {
  const path = window.location.pathname;
  return path.startsWith('/en/') || path === '/en' ? 'en' : 'ru';
}

function formatSize(asset) {
  if (!asset?.size) return null;
  const unit = getLang() === 'en' ? 'MB' : 'МБ';
  return (asset.size / (1024 * 1024)).toFixed(1) + ' ' + unit;
}

async function fetchChannels(app) {
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT);
    const res = await fetch(`https://api.github.com/repos/${app.repo}/releases`, {
      headers: { Accept: 'application/vnd.github.v3+json', 'User-Agent': 'bit-tecnologies-website/1.0' },
      signal: controller.signal,
    });
    clearTimeout(id);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;
    return pickChannels(data, app.pattern);
  } catch {
    // Silently fail — build-time values remain
    return null;
  }
}

function setText(key, value) {
  if (!value) return;
  document.querySelectorAll(`[data-release="${key}"]`).forEach((el) => {
    el.textContent = value;
  });
}

function setHref(key, value) {
  if (!value) return;
  document.querySelectorAll(`[data-release="${key}"]`).forEach((el) => {
    el.href = value;
  });
}

function updateDOM(channels, appName) {
  if (!channels) return;
  const { stable, beta } = channels;

  // Основная кнопка — публичный релиз. У Delta, пока публичного нет, это бета.
  const main = stable ?? (appName === 'delta' ? beta : null);
  if (main) {
    setText('version', main.release.tag_name || main.release.name);
    setText('size', formatSize(main.asset));
    setHref('url', main.asset.browser_download_url);
    if (appName === 'delta') {
      const isBeta = !stable;
      document.querySelectorAll('[data-main-block]').forEach((el) => {
        el.hidden = false;
      });
      document.querySelectorAll('[data-main-warning]').forEach((el) => {
        el.hidden = !isBeta;
      });
      document.querySelectorAll('[data-release="main-label"]').forEach((el) => {
        el.textContent = (isBeta ? el.dataset.labelBeta : el.dataset.labelStable) || el.textContent;
      });
    }
  }

  // Бета — отдельная строка, показывается только если есть пре-релиз новее публичного.
  // У Delta бета в отдельной строке только когда есть публичный релиз (иначе она и есть основная).
  const showBeta = appName === 'delta' ? !!(stable && beta) : !!beta;
  document.querySelectorAll('[data-beta-block]').forEach((el) => {
    el.hidden = !showBeta;
  });
  if (beta && showBeta) {
    setText('beta-version', beta.release.tag_name || beta.release.name);
    setText('beta-size', formatSize(beta.asset));
    setHref('beta-url', beta.asset.browser_download_url);
  }
}

async function init() {
  const appName = currentApp();
  updateDOM(await fetchChannels(APPS[appName]), appName);
}

init();
document.addEventListener('astro:after-swap', init);
