import { HUB_APK_PATTERN, pickChannels } from '../utils/releases';

const REPO = 'bit-Tecnologies/bit_hub';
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

async function fetchChannels() {
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), TIMEOUT);
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
      headers: { Accept: 'application/vnd.github.v3+json', 'User-Agent': 'bit-tecnologies-website/1.0' },
      signal: controller.signal,
    });
    clearTimeout(id);
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data)) return null;
    return pickChannels(data, HUB_APK_PATTERN);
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

function updateDOM(channels) {
  if (!channels) return;
  const { stable, beta } = channels;

  // Основная кнопка — только публичный релиз.
  if (stable) {
    setText('version', stable.release.tag_name || stable.release.name);
    setText('size', formatSize(stable.asset));
    setHref('url', stable.asset.browser_download_url);
  }

  // Бета — отдельная строка, показывается только если есть пре-релиз новее публичного.
  document.querySelectorAll('[data-beta-block]').forEach((el) => {
    el.hidden = !beta;
  });
  if (beta) {
    setText('beta-version', beta.release.tag_name || beta.release.name);
    setText('beta-size', formatSize(beta.asset));
    setHref('beta-url', beta.asset.browser_download_url);
  }
}

async function init() {
  updateDOM(await fetchChannels());
}

init();
document.addEventListener('astro:after-swap', init);
