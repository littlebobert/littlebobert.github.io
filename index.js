function timeInZone(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const n = (type) => {
    const p = parts.find((x) => x.type === type);
    return p ? String(Number(p.value)).padStart(2, '0') : '00';
  };
  return { h: n('hour'), m: n('minute'), s: n('second') };
}

function updateAnalogClock(prefix, time) {
  const hour = Number(time.h);
  const minute = Number(time.m);
  const second = Number(time.s);
  const hourDeg = ((hour % 12) + minute / 60 + second / 3600) * 30;
  const minuteDeg = (minute + second / 60) * 6;
  const secondDeg = second * 6;

  document.getElementById(`${prefix}-analog-hour`).style.transform = `translateX(-50%) rotate(${hourDeg}deg)`;
  document.getElementById(`${prefix}-analog-minute`).style.transform = `translateX(-50%) rotate(${minuteDeg}deg)`;
  document.getElementById(`${prefix}-analog-second`).style.transform = `translateX(-50%) rotate(${secondDeg}deg)`;
}

function updateClocks() {
  const now = new Date();

  const tokyo = timeInZone(now, 'Asia/Tokyo');
  document.getElementById('tokyo-hours').textContent = tokyo.h;
  document.getElementById('tokyo-minutes').textContent = tokyo.m;
  document.getElementById('tokyo-seconds').textContent = tokyo.s;
  updateAnalogClock('tokyo', tokyo);

  const tampa = timeInZone(now, 'America/New_York');
  document.getElementById('tampa-hours').textContent = tampa.h;
  document.getElementById('tampa-minutes').textContent = tampa.m;
  document.getElementById('tampa-seconds').textContent = tampa.s;
  updateAnalogClock('tampa', tampa);
}

const STACK_CARD_STORAGE_KEY = 'about-stack-card-index';
const CLOCK_MODE_STORAGE_KEY = 'clock-display-mode';
const WEATHER_UNIT_STORAGE_KEY = 'weather-unit';
const BALLOON_HELP_STORAGE_KEY = 'balloon-help';
const VISITOR_COUNTED_STORAGE_KEY = 'page-views-counter-counted';
const VISITOR_COUNT_CACHE_KEY = 'page-views-counter-last';
const PORTFOLIO_API_BASE_URL = 'https://portfolio-backend.justin-garcia.workers.dev';
const TURNSTILE_SITE_KEY = '0x4AAAAAADzny1gQWxbt_9AA';
const VISITOR_COUNTER_BASE_URL = PORTFOLIO_API_BASE_URL
  ? `${PORTFOLIO_API_BASE_URL}/api/v1`
  : 'https://page-views-api.ratneshc.com/api/v1';
const VISITOR_COUNTER_SITE = PORTFOLIO_API_BASE_URL ? 'justin-garcia.pages.dev' : 'littlebobert.github.io';
const VISITOR_COUNTER_PATH = '/';
const GUESTBOOK_FALLBACK_URL = 'data/guestbook.json';
const TOKYO_RECOMMENDATIONS_FALLBACK_URL = 'data/tokyo-recommendations.json';
const clockModeButtons = document.querySelectorAll('.clock-mode-segment');
const weatherUnitButtons = document.querySelectorAll('.weather-unit-segment');
const languageButtons = document.querySelectorAll('.language-segment');
const labelElements = document.querySelectorAll('[data-label-en][data-label-ja]');
const visitorCountElement = document.getElementById('visitor-count');
const qrCodeButton = document.getElementById('qr-code-button');
const recentUpdatesButton = document.getElementById('recent-updates-button');
const recentUpdatesSlot = document.querySelector('.recent-updates-slot');
const recentUpdatesDialog = document.getElementById('recent-updates-window');
const recentUpdatesCloseButton = document.getElementById('recent-updates-close');
const tokyoRecommendationButton = document.getElementById('tokyo-recommendation-button');
const tokyoRecommendationsListElement = document.getElementById('tokyo-recommendations-list');
const xFeedElement = document.getElementById('x-feed');
const puzzleBoard = document.getElementById('puzzle-board');
const puzzleShuffleButton = document.getElementById('puzzle-shuffle');
const puzzleGiveUpButton = document.getElementById('puzzle-give-up');
const puzzleAlert = document.getElementById('puzzle-alert');
const puzzleAlertMessage = document.getElementById('puzzle-alert-message');
const puzzleAlertVideo = document.getElementById('puzzle-alert-video');
const puzzleAlertVideoFrame = document.getElementById('puzzle-alert-video-frame');
const puzzleAlertOkButton = document.getElementById('puzzle-alert-ok');
const contactSubmissionLinks = document.querySelectorAll('.contact-submission-link');
const submissionOverlay = document.getElementById('submission-overlay');
const submissionForm = document.getElementById('submission-form');
const submissionFields = document.getElementById('submission-fields');
const submissionTitle = document.getElementById('submission-title');
const submissionStatus = document.getElementById('submission-status');
const submissionSubmitButton = document.getElementById('submission-submit');
const submissionCloseButton = document.getElementById('submission-close');
const submissionCancelButton = document.getElementById('submission-cancel');
const submissionTurnstile = document.getElementById('submission-turnstile');
const PUZZLE_SIZE = 4;
const PUZZLE_TILE_COUNT = PUZZLE_SIZE * PUZZLE_SIZE;
const PUZZLE_EMPTY_TILE = PUZZLE_TILE_COUNT - 1;
const PUZZLE_SHUFFLE_MIN_MOVES = 4;
const PUZZLE_SHUFFLE_MAX_MOVES = 5;
const weatherLocations = [
  {
    id: 'tokyo',
    name: 'Tokyo',
    latitude: 35.6762,
    longitude: 139.6503,
  },
  {
    id: 'tampa',
    name: 'Tampa',
    latitude: 27.9506,
    longitude: -82.4572,
  },
];
let currentWeatherUnit = 'imperial';
let weatherReadings = {};
let currentLanguage = 'en';
let xSnapshotData = window.X_POSTS_SNAPSHOT || null;
let xSnapshotDidFail = false;
let tokyoRecommendations = [];
let puzzleTiles = Array.from({ length: PUZZLE_TILE_COUNT }, (_, index) => index);
let puzzleGiveUpLocked = false;
let activeSubmission = null;
let submissionTurnstileToken = '';
let submissionTurnstileWidgetId = null;

function normalizeClockMode(mode) {
  return mode === 'analog' ? 'analog' : 'digital';
}

function normalizeWeatherUnit(unit) {
  return unit === 'metric' ? 'metric' : 'imperial';
}

function getSavedClockMode() {
  try {
    return normalizeClockMode(localStorage.getItem(CLOCK_MODE_STORAGE_KEY));
  } catch {
    return 'digital';
  }
}

function setClockMode(mode) {
  const value = normalizeClockMode(mode);
  document.documentElement.dataset.clockMode = value;
  try {
    localStorage.setItem(CLOCK_MODE_STORAGE_KEY, value);
  } catch {}
  clockModeButtons.forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.clockModeValue === value ? 'true' : 'false');
  });
}

function getSavedWeatherUnit() {
  try {
    return normalizeWeatherUnit(localStorage.getItem(WEATHER_UNIT_STORAGE_KEY));
  } catch {
    return 'imperial';
  }
}

function setWeatherUnit(unit) {
  currentWeatherUnit = normalizeWeatherUnit(unit);
  try {
    localStorage.setItem(WEATHER_UNIT_STORAGE_KEY, currentWeatherUnit);
  } catch {}
  weatherUnitButtons.forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.weatherUnitValue === currentWeatherUnit ? 'true' : 'false');
  });
  renderWeather();
}

function formatTemperature(celsius) {
  if (typeof celsius !== 'number') {
    return '-';
  }
  if (currentWeatherUnit === 'metric') {
    return `${Math.round(celsius)}C`;
  }
  return `${Math.round((celsius * 9) / 5 + 32)}F`;
}

function weatherCodeLabel(code) {
  if (code === 0) return 'Clear';
  if ([1, 2, 3].includes(code)) return 'Clouds';
  if ([45, 48].includes(code)) return 'Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([95, 96, 99].includes(code)) return 'Storm';
  return 'Weather';
}

function renderWeather() {
  weatherLocations.forEach((location) => {
    const element = document.getElementById(`${location.id}-weather`);
    const reading = weatherReadings[location.id];
    if (!element) {
      return;
    }
    if (!reading) {
      element.textContent = '-';
      return;
    }
    element.textContent = `${formatTemperature(reading.temperatureC)} ${weatherCodeLabel(reading.weatherCode)}`;
  });
}

async function fetchWeather() {
  try {
    const responses = await Promise.all(weatherLocations.map(async (location) => {
      const params = new URLSearchParams({
        latitude: location.latitude,
        longitude: location.longitude,
        current: 'temperature_2m,weather_code',
        temperature_unit: 'celsius',
      });
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!response.ok) {
        throw new Error(`Weather request failed: ${response.status}`);
      }
      const data = await response.json();
      return {
        id: location.id,
        temperatureC: data.current?.temperature_2m,
        weatherCode: data.current?.weather_code,
      };
    }));

    weatherReadings = responses.reduce((readings, reading) => {
      readings[reading.id] = reading;
      return readings;
    }, {});
    renderWeather();
  } catch (error) {
    weatherReadings = {};
    weatherLocations.forEach((location) => {
      const element = document.getElementById(`${location.id}-weather`);
      if (element) {
        element.textContent = '-';
      }
    });
  }
}

function hasCountedVisitorThisSession() {
  try {
    return sessionStorage.getItem(VISITOR_COUNTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function markVisitorCountedThisSession() {
  try {
    sessionStorage.setItem(VISITOR_COUNTED_STORAGE_KEY, 'true');
  } catch {}
}

function readCachedVisitorCount() {
  try {
    return localStorage.getItem(VISITOR_COUNT_CACHE_KEY) || '';
  } catch {
    return '';
  }
}

function cacheVisitorCount(value) {
  try {
    localStorage.setItem(VISITOR_COUNT_CACHE_KEY, value);
  } catch {}
}

function formatVisitorCount(value) {
  const count = Number(value);
  if (!Number.isFinite(count)) {
    return '-';
  }
  return String(Math.max(0, Math.floor(count)));
}

function visitorCounterUrl(endpoint) {
  const params = new URLSearchParams({
    site: VISITOR_COUNTER_SITE,
    path: VISITOR_COUNTER_PATH,
  });
  return `${VISITOR_COUNTER_BASE_URL}/${endpoint}?${params}`;
}

async function fetchVisitorCounter(endpoint) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4000);
  try {
    return await fetch(visitorCounterUrl(endpoint), {
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function fetchVisitorCount() {
  if (!visitorCountElement) {
    return;
  }

  const cached = readCachedVisitorCount();
  if (cached) {
    visitorCountElement.textContent = cached;
  }

  const countRead = readVisitorCount(cached);
  trackVisitorAfterEngagement(countRead);
  await countRead;
}

// Resolves true once the server's count is on screen, false if the read failed.
async function readVisitorCount(cached) {
  try {
    const response = await fetchVisitorCounter('views');
    if (!response.ok) {
      throw new Error(`Visitor counter request failed: ${response.status}`);
    }
    const data = await response.json();
    const formatted = formatVisitorCount(data.views);
    visitorCountElement.textContent = formatted;
    if (formatted !== '-') {
      cacheVisitorCount(formatted);
      return true;
    }
  } catch {
    visitorCountElement.textContent = cached || '-';
  }
  return false;
}

// The count on screen was read before this visit was recorded, so add one if the server says
// this visit was the one that moved it.
function bumpDisplayedVisitorCount() {
  const current = Number(visitorCountElement.textContent);
  if (!Number.isFinite(current)) {
    return;
  }
  const next = formatVisitorCount(current + 1);
  visitorCountElement.textContent = next;
  cacheVisitorCount(next);
}

// A visit only counts once the page has been looked at: five visible seconds, or the first
// click, key press or scroll. Prerenders, link unfurlers and drive-by crawlers never get that
// far, and automated browsers are skipped outright.
function trackVisitorAfterEngagement(countRead) {
  if (hasCountedVisitorThisSession() || navigator.webdriver) {
    return;
  }

  let timer = 0;
  let started = false;

  function stop() {
    window.clearTimeout(timer);
    timer = 0;
    window.removeEventListener('pointerdown', track, true);
    window.removeEventListener('keydown', track, true);
    // Scroll does not bubble, and the windows here scroll on their own, so listen in capture.
    document.removeEventListener('scroll', track, true);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  async function track() {
    if (started) {
      return;
    }
    started = true;
    stop();
    // Wait for the read, so the bump lands on the server's number and is never counted twice.
    const countShown = await countRead;
    try {
      const response = await fetchVisitorCounter('track');
      if (!response.ok) {
        return;
      }
      markVisitorCountedThisSession();
      const data = await response.json();
      if (data.counted === true && countShown) {
        bumpDisplayedVisitorCount();
      }
    } catch {}
  }

  function startTimer() {
    if (timer || document.visibilityState !== 'visible') {
      return;
    }
    timer = window.setTimeout(track, 5000);
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      startTimer();
    } else {
      window.clearTimeout(timer);
      timer = 0;
    }
  }

  window.addEventListener('pointerdown', track, { capture: true, passive: true });
  window.addEventListener('keydown', track, true);
  document.addEventListener('scroll', track, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange);
  startTimer();
}

function localizedText(en, ja) {
  return currentLanguage === 'ja' ? ja : en;
}

function isPuzzleSolved() {
  return puzzleTiles.every((tile, index) => tile === index);
}

function puzzleCoordinates(index) {
  return {
    row: Math.floor(index / PUZZLE_SIZE),
    column: index % PUZZLE_SIZE,
  };
}

function getPuzzleNeighborIndexes(index) {
  const { row, column } = puzzleCoordinates(index);
  return [
    row > 0 ? index - PUZZLE_SIZE : null,
    row < PUZZLE_SIZE - 1 ? index + PUZZLE_SIZE : null,
    column > 0 ? index - 1 : null,
    column < PUZZLE_SIZE - 1 ? index + 1 : null,
  ].filter((value) => value !== null);
}

function getPuzzleEmptyIndex() {
  return puzzleTiles.indexOf(PUZZLE_EMPTY_TILE);
}

function isPuzzleTileMovable(index) {
  const emptyIndex = getPuzzleEmptyIndex();
  if (emptyIndex === -1) {
    return false;
  }
  const tilePosition = puzzleCoordinates(index);
  const emptyPosition = puzzleCoordinates(emptyIndex);
  return Math.abs(tilePosition.row - emptyPosition.row) + Math.abs(tilePosition.column - emptyPosition.column) === 1;
}

function swapPuzzleTiles(firstIndex, secondIndex) {
  const firstTile = puzzleTiles[firstIndex];
  puzzleTiles[firstIndex] = puzzleTiles[secondIndex];
  puzzleTiles[secondIndex] = firstTile;
}

function renderPuzzle() {
  if (!puzzleBoard) {
    return;
  }

  puzzleBoard.textContent = '';
  puzzleTiles.forEach((tile, index) => {
    const isEmpty = tile === PUZZLE_EMPTY_TILE;
    const cell = document.createElement(isEmpty ? 'span' : 'button');
    cell.className = 'puzzle-tile';

    if (isEmpty) {
      cell.classList.add('is-empty');
      cell.setAttribute('role', 'img');
      cell.setAttribute('aria-label', localizedText('Empty space', '空きスペース'));
    } else {
      const { row, column } = puzzleCoordinates(tile);
      const movable = isPuzzleTileMovable(index);
      cell.type = 'button';
      cell.classList.toggle('is-movable', movable);
      cell.style.backgroundPosition = `${(column / (PUZZLE_SIZE - 1)) * 100}% ${(row / (PUZZLE_SIZE - 1)) * 100}%`;
      cell.setAttribute('aria-label', localizedText(`Tile ${tile + 1}`, `タイル${tile + 1}`));
      cell.addEventListener('click', () => {
        movePuzzleTile(index);
        cell.blur();
      });
    }

    puzzleBoard.append(cell);
  });

  if (puzzleGiveUpButton) {
    puzzleGiveUpButton.disabled = puzzleGiveUpLocked;
  }
}

function movePuzzleTile(index) {
  if (!isPuzzleTileMovable(index)) {
    return;
  }
  swapPuzzleTiles(index, getPuzzleEmptyIndex());
  if (isPuzzleSolved()) {
    puzzleGiveUpLocked = true;
    showPuzzleAlert(localizedText("Here's to the crazy ones", 'クレイジーな人たちへ'), { showVideo: true });
  }
  renderPuzzle();
}

function resetPuzzle() {
  puzzleTiles = Array.from({ length: PUZZLE_TILE_COUNT }, (_, index) => index);
  renderPuzzle();
}

function shufflePuzzle() {
  puzzleGiveUpLocked = false;
  resetPuzzle();
  let emptyIndex = getPuzzleEmptyIndex();
  let previousEmptyIndex = -1;
  const moveCount = PUZZLE_SHUFFLE_MIN_MOVES
    + Math.floor(Math.random() * (PUZZLE_SHUFFLE_MAX_MOVES - PUZZLE_SHUFFLE_MIN_MOVES + 1));

  for (let moveIndex = 0; moveIndex < moveCount; moveIndex += 1) {
    const neighbors = getPuzzleNeighborIndexes(emptyIndex);
    const candidates = neighbors.filter((index) => index !== previousEmptyIndex);
    const nextIndex = candidates.length
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : neighbors[0];
    swapPuzzleTiles(emptyIndex, nextIndex);
    previousEmptyIndex = emptyIndex;
    emptyIndex = nextIndex;
  }

  if (isPuzzleSolved()) {
    swapPuzzleTiles(emptyIndex, getPuzzleNeighborIndexes(emptyIndex)[0]);
  }

  renderPuzzle();
}

function showPuzzleAlert(message, options = {}) {
  if (!puzzleAlert) {
    return;
  }
  if (puzzleAlertMessage) {
    puzzleAlertMessage.textContent = message;
  }
  const shouldShowVideo = options.showVideo === true;
  puzzleAlert.classList.toggle('has-video', shouldShowVideo);
  if (puzzleAlertVideo) {
    puzzleAlertVideo.hidden = !shouldShowVideo;
  }
  if (puzzleAlertVideoFrame) {
    if (shouldShowVideo) {
      puzzleAlertVideoFrame.src = puzzleAlertVideoFrame.dataset.src;
    } else {
      puzzleAlertVideoFrame.removeAttribute('src');
    }
  }
  puzzleAlert.hidden = false;
  puzzleAlertOkButton?.focus();
}

function hidePuzzleAlert() {
  if (!puzzleAlert) {
    return;
  }
  puzzleAlert.hidden = true;
  puzzleAlert.classList.remove('has-video');
  if (puzzleAlertVideo) {
    puzzleAlertVideo.hidden = true;
  }
  puzzleAlertVideoFrame?.removeAttribute('src');
  puzzleGiveUpButton?.focus();
}

function formatXPostDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(currentLanguage === 'ja' ? 'ja-JP' : 'en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function xPostTime(post) {
  const time = new Date(post.createdAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

function sortXPostsNewestFirst(posts) {
  return [...posts].sort((a, b) => xPostTime(b) - xPostTime(a));
}

function updateFeedScrollFade(feedElement) {
  if (!feedElement) {
    return;
  }

  const feedPanel = feedElement.closest('.feed-panel');
  const stackCard = feedElement.closest('[data-stack-card]');

  requestAnimationFrame(() => {
    if (stackCard?.hidden) {
      feedPanel?.classList.remove('has-scroll-overflow');
      return;
    }

    const hasOverflow = feedElement.scrollHeight > feedElement.clientHeight + 1;
    const atBottom = feedElement.scrollTop + feedElement.clientHeight >= feedElement.scrollHeight - 1;
    const showFade = hasOverflow && !atBottom;

    feedPanel?.classList.toggle('has-scroll-overflow', showFade);
  });
}

function refreshFeedScrollFades() {
  updateFeedScrollFade(xFeedElement);
}

function bindFeedScrollFade(feedElement) {
  if (!feedElement) {
    return;
  }

  const update = () => updateFeedScrollFade(feedElement);
  feedElement.addEventListener('scroll', update, { passive: true });
  return update;
}

const RETRO_EMOJI_LABELS = new Map([
  ['\u{1F600}', ':)'],
  ['\u{1F603}', ':D'],
  ['\u{1F604}', ':D'],
  ['\u{1F601}', ':D'],
  ['\u{1F642}', ':)'],
  ['\u{1F60A}', ':)'],
  ['\u{1F609}', ';)'],
  ['\u{1F602}', 'XD'],
  ['\u{1F923}', 'ROFL'],
  ['\u{1F62D}', ';_;'],
  ['\u{1F605}', '^^;'],
  ['\u{1F62C}', ':S'],
  ['\u{1F60E}', 'B)'],
  ['\u{1F60D}', '<3'],
  ['\u{1F970}', '<3'],
  ['\u2764', '<3'],
  ['\u{1F49C}', '<3'],
  ['\u{1F525}', '[fire]'],
  ['\u2728', '*'],
  ['\u{1F44D}', '[ok]'],
  ['\u{1F44F}', '[clap]'],
  ['\u{1F64F}', '[please]'],
  ['\u{1F480}', '[dead]'],
  ['\u{1F92F}', '[mind-blown]'],
  ['\u{1F974}', '[woozy-face]'],
  ['\u{1F635}', '[dizzy-face]'],
  ['\u{1F635}\u200D\u{1F4AB}', '[dizzy-face]'],
  ['\u{1F914}', '[thinking]'],
  ['\u{1F643}', '(:'],
  ['\u{1F622}', ':('],
  ['\u{1F621}', '>:('],
  ['\u{1F624}', '[huff]'],
  ['\u{1F680}', '[rocket]'],
  ['\u2705', '[ok]'],
  ['\u274C', '[no]'],
  ['\u2B50', '*'],
  ['\u2615', '[coffee]'],
  ['\u{1F37A}', '[beer]'],
  ['\u{1F37B}', '[cheers]'],
  ['\u{1F35C}', '[ramen]'],
  ['\u{1F363}', '[sushi]'],
  ['\u{1F440}', '[eyes]'],
  ['\u{1F4A9}', '[poop]'],
  ['\u{1FAE1}', '[salute]'],
  ['\u{1F921}', '[clown]'],
  ['\u{1F647}', 'm(_ _)m'],
  ['\u{1F937}', '¯\\_(ツ)_/¯'],
  ['\u{1F926}', '[facepalm]'],
  ['\u{1F389}', '[tada]'],
  ['\u{1F64C}', '\\o/'],
  ['\u{1F91D}', '[handshake]'],
  ['\u{1F4AA}', '[flex]'],
  ['\u{1FAE0}', '[melting]'],
  ['\u{1F979}', ';_;'],
  ['\u{1FAF6}', '<3'],
  ['\u2764\u200D\u{1F525}', '<3'],
]);
const EMOJI_ATOM = '(?:[\\u{1F300}-\\u{1FAFF}][\\uFE0E\\uFE0F\\u{1F3FB}-\\u{1F3FF}]*|[\\u2600-\\u27BF]\\uFE0F?)';
const EMOJI_PATTERN = new RegExp(`(?:[\\u{1F1E6}-\\u{1F1FF}]{2}|${EMOJI_ATOM}(?:\\u200D${EMOJI_ATOM})*)`, 'gu');
const URL_PATTERN = /https?:\/\/[^\s]+/g;

function normalizeEmojiToken(token) {
  return token
    .replace(/[\uFE0E\uFE0F]/g, '')
    .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '');
}

function retroEmojiLabel(token) {
  const normalized = normalizeEmojiToken(token);
  if (/^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(normalized)) {
    const code = Array.from(normalized, (ch) => String.fromCodePoint(ch.codePointAt(0) - 0x1F1E6 + 65)).join('');
    return `[${code}]`;
  }
  const withoutGender = normalized.replace(/\u200D[\u2640\u2642]$/u, '');
  return RETRO_EMOJI_LABELS.get(normalized)
    || RETRO_EMOJI_LABELS.get(withoutGender)
    || token;
}

function appendRetroText(parent, value) {
  const text = value || '';
  let lastIndex = 0;

  text.replace(EMOJI_PATTERN, (match, offset) => {
    if (offset > lastIndex) {
      parent.append(document.createTextNode(text.slice(lastIndex, offset)));
    }
    parent.append(document.createTextNode(retroEmojiLabel(match)));
    lastIndex = offset + match.length;
    return match;
  });

  if (lastIndex < text.length) {
    parent.append(document.createTextNode(text.slice(lastIndex)));
  }
}

function codePointOffsetToStringOffset(text, offset) {
  if (!Number.isInteger(offset) || offset < 0) {
    return -1;
  }
  return Array.from(text).slice(0, offset).join('').length;
}

function rangesOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

function addLinkRange(ranges, range) {
  if (
    !range
    || range.start < 0
    || range.end <= range.start
    || ranges.some((existing) => rangesOverlap(existing, range))
  ) {
    return;
  }
  ranges.push(range);
}

function isEmbeddedMediaSelfUrl(url, href, label, hasRenderedMedia) {
  if (!hasRenderedMedia) {
    return false;
  }
  return /^pic\.(?:x|twitter)\.com\//i.test(label || '')
    || /^https?:\/\/(?:x|twitter)\.com\/[^/]+\/status\/\d+\/(?:photo|video)\/\d+\/?$/i.test(href || '');
}

function buildXPostLinkRanges(text, post) {
  const ranges = [];
  const urls = Array.isArray(post.urls) ? post.urls : [];
  const hasRenderedMedia = Array.isArray(post.media) && post.media.some((item) => item.image);

  urls.forEach((url) => {
    const href = url.expandedUrl || url.expanded_url || url.url;
    const label = url.displayUrl || url.display_url || href;
    let start = url.url ? text.indexOf(url.url) : -1;
    let end = start >= 0 ? start + url.url.length : -1;

    if (start === -1 && Number.isInteger(url.start) && Number.isInteger(url.end)) {
      start = codePointOffsetToStringOffset(text, url.start);
      end = codePointOffsetToStringOffset(text, url.end);
    }

    const omit = isEmbeddedMediaSelfUrl(url, href, label, hasRenderedMedia);
    addLinkRange(ranges, { start, end, href, label, omit });
  });

  text.replace(URL_PATTERN, (match, offset) => {
    addLinkRange(ranges, {
      start: offset,
      end: offset + match.length,
      href: match,
      label: match.replace(/^https?:\/\//, ''),
    });
    return match;
  });

  return ranges.sort((a, b) => a.start - b.start);
}

function appendLinkedRetroText(parent, text, post) {
  const ranges = buildXPostLinkRanges(text, post);
  let cursor = 0;

  ranges.forEach((range) => {
    const before = text.slice(cursor, range.start);
    if (range.omit) {
      appendRetroText(parent, before.replace(/[ \t]+$/, ''));
      cursor = range.end;
      return;
    }

    appendRetroText(parent, before);

    const link = document.createElement('a');
    link.href = range.href;
    link.textContent = range.label;
    parent.append(link);

    cursor = range.end;
  });

  appendRetroText(parent, text.slice(cursor));
}

function appendXFeedStatus(message) {
  if (!xFeedElement) {
    return;
  }

  xFeedElement.textContent = '';
  const status = document.createElement('p');
  status.className = 'x-feed-status';
  status.textContent = message;
  xFeedElement.append(status);
  updateFeedScrollFade(xFeedElement);
}

function getCurrentXPosts() {
  if (!xSnapshotData) {
    return [];
  }
  return sortXPostsNewestFirst(Array.isArray(xSnapshotData.posts) ? xSnapshotData.posts : []);
}

function emptyXFeedMessage() {
  return localizedText(
    'No posts captured yet. Run the snapshot action.',
    'まだ投稿がありません。スナップショットのActionを実行してください。'
  );
}

function appendImage(parent, options) {
  if (!options.src) {
    return;
  }

  const image = document.createElement('img');
  image.className = options.className;
  image.src = options.src;
  image.alt = options.alt || '';
  image.loading = 'lazy';
  parent.append(image);
}

function createXPostElement(post) {
  const article = document.createElement('article');
  article.className = 'x-post';

  const header = document.createElement('div');
  header.className = 'x-post-header';

  if (post.avatar) {
    appendImage(header, {
      className: 'x-post-avatar',
      src: post.avatar,
    });
  } else {
    article.classList.add('x-post-no-avatar');
  }

  const identity = document.createElement('div');
  identity.className = 'x-post-identity';

  const name = document.createElement('strong');
  name.textContent = post.authorName || post.username || 'Justin';
  identity.append(name);

  const meta = document.createElement('span');
  meta.className = 'x-post-meta';
  const handle = document.createElement('span');
  handle.className = 'x-post-handle';
  handle.textContent = post.username ? `@${post.username}` : '@_bobertdowney';
  meta.append(handle);
  const date = formatXPostDate(post.createdAt);
  if (date) {
    const dateEl = document.createElement('span');
    dateEl.className = 'x-post-date';
    dateEl.textContent = date;
    meta.append(dateEl);
  }
  identity.append(meta);
  header.append(identity);
  article.append(header);

  const text = document.createElement('p');
  text.className = 'x-post-text';
  appendLinkedRetroText(text, post.text || '', post);
  article.append(text);

  const firstImage = Array.isArray(post.media) ? post.media.find((item) => item.image) : null;
  if (firstImage) {
    appendImage(article, {
      className: 'x-post-media',
      src: firstImage.image,
      alt: firstImage.alt,
    });
  }

  if (post.url) {
    const link = document.createElement('a');
    link.className = 'x-post-link';
    link.href = post.url;
    link.textContent = localizedText('Open post', '投稿を見る');
    article.append(link);
  }

  return article;
}

function renderXSnapshot() {
  if (!xFeedElement) {
    return;
  }

  if (xSnapshotDidFail) {
    appendXFeedStatus(localizedText('X gremlin is sleeping.', 'Xの妖精は寝ています。'));
    return;
  }

  if (!xSnapshotData) {
    appendXFeedStatus(localizedText('Loading daily snapshot...', '毎日のスナップショットを読み込み中...'));
    return;
  }

  const posts = getCurrentXPosts();
  if (!posts.length) {
    appendXFeedStatus(emptyXFeedMessage());
    return;
  }

  xFeedElement.textContent = '';
  const updatedAt = formatXPostDate(xSnapshotData.updatedAt);
  const postCount = posts.length;
  if (updatedAt) {
    const note = document.createElement('p');
    note.className = 'x-feed-updated';
    note.textContent = localizedText(
      `Snapshot from ${updatedAt}. ${postCount} ${postCount === 1 ? 'post' : 'posts'}`,
      `${updatedAt}のスナップショット。${postCount}件`
    );
    xFeedElement.append(note);
  }

  posts.forEach((post) => {
    xFeedElement.append(createXPostElement(post));
  });
  updateFeedScrollFade(xFeedElement);
}

async function fetchXSnapshot() {
  if (!xFeedElement) {
    return;
  }

  if (window.X_POSTS_SNAPSHOT) {
    xSnapshotData = window.X_POSTS_SNAPSHOT;
    xSnapshotDidFail = false;
    renderXSnapshot();
  }

  try {
    const response = await fetch('data/x-posts.json', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`X snapshot request failed: ${response.status}`);
    }
    xSnapshotData = await response.json();
    xSnapshotDidFail = false;
  } catch (error) {
    if (!xSnapshotData) {
      xSnapshotDidFail = true;
    }
  }

  renderXSnapshot();
}

clockModeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setClockMode(button.dataset.clockModeValue);
    button.blur();
  });
});

weatherUnitButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setWeatherUnit(button.dataset.weatherUnitValue);
    button.blur();
  });
});

puzzleShuffleButton?.addEventListener('click', () => {
  shufflePuzzle();
  puzzleShuffleButton.blur();
});

puzzleGiveUpButton?.addEventListener('click', () => {
  showPuzzleAlert(localizedText('Never give up. Never surrender.', 'あきらめないで。'));
  puzzleGiveUpButton.blur();
});

puzzleAlertOkButton?.addEventListener('click', () => {
  hidePuzzleAlert();
  puzzleAlertOkButton.blur();
});

function setLanguage(language) {
  currentLanguage = language === 'ja' ? 'ja' : 'en';
  labelElements.forEach((element) => {
    element.innerHTML = element.dataset[`label${currentLanguage === 'ja' ? 'Ja' : 'En'}`];
  });

  document.documentElement.lang = currentLanguage;
  languageButtons.forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.languageValue === currentLanguage ? 'true' : 'false');
  });
  // Matches the static <title> for English, so the rendered title and the indexed one agree.
  document.title = currentLanguage === 'ja'
    ? 'Justin Garcia、東京のモバイルソフトウェアエンジニア'
    : 'Justin Garcia, mobile software engineer in Tokyo';
  localStorage.setItem('site-language', currentLanguage);
  if (selectedMapCountryCode) {
    selectedMapPlace = getRegionName(selectedMapCountryCode);
    updateMapStatus(selectedMapPlace);
  }
  renderXSnapshot();
  renderPuzzle();
  renderGuestbook();
  renderGuestbookSignatures();
  renderTokyoRecommendations();
  document.dispatchEvent(new CustomEvent('site-language-change', {
    detail: { language: currentLanguage },
  }));
}

languageButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setLanguage(button.dataset.languageValue);
    button.blur();
  });
});

tokyoRecommendationButton?.addEventListener('click', () => {
  openPortfolioSubmission('tokyo-recommendation');
  tokyoRecommendationButton.blur();
});

const aboutSlot = document.getElementById('about-slot');
const aboutDialog = document.getElementById('about-dialog');
const aboutDesktopIcon = document.getElementById('about-desktop-icon');
const aboutCloseButton = aboutDialog?.querySelector('.close-box--close');
const bottomRow = document.querySelector('.bottom-row');
const webBrowserSlot = document.getElementById('web-browser-slot');
const webBrowserDialog = document.getElementById('web-browser-dialog');
const webBrowserCloseButton = document.getElementById('web-browser-close');
const webBrowserFrame = document.getElementById('web-browser-frame');
const webBrowserAddress = document.getElementById('web-browser-address');
const webBrowserOpenExternalButton = document.getElementById('web-browser-open-external');
const webBrowserTitle = document.getElementById('web-browser-title');
const galleryPhotoButtons = document.querySelectorAll('.gallery-photo-frame[data-gallery-image]');
const galleryViewerSlot = document.getElementById('gallery-viewer-slot');
const galleryViewerDialog = document.getElementById('gallery-viewer-dialog');
const galleryViewerCloseButton = document.getElementById('gallery-viewer-close');
const galleryViewerImage = document.getElementById('gallery-viewer-image');
const galleryViewerCaption = document.getElementById('gallery-viewer-caption');
const galleryViewerTitle = document.getElementById('gallery-viewer-title');
const qrCodeSlot = document.getElementById('qr-code-slot');
const qrCodeDialog = document.getElementById('qr-code-dialog');
const qrCodeCloseButton = document.getElementById('qr-code-close');
const windowZoomRect = document.getElementById('window-zoom-rect');
const hypercardStack = document.getElementById('hypercard-stack');
const featureWindowLaunchers = document.querySelectorAll('[data-feature-window]');
const featureWindowSlots = document.querySelectorAll('[data-feature-window-slot]');
const stackCards = Array.from(document.querySelectorAll('[data-stack-card]'));
const stackCounter = document.getElementById('stack-counter');
const stackPrevButton = document.getElementById('stack-prev');
const stackNextButton = document.getElementById('stack-next');
const worldMapFrame = document.getElementById('world-map-frame');
const worldMapLayer = document.getElementById('world-map-layer');
const worldMapObject = document.getElementById('world-map-svg');
const selectedMapPin = document.getElementById('selected-map-pin');
const mapLocationStatus = document.getElementById('map-location-status');
const guestbookListElement = document.getElementById('guestbook-list');
const mapEmailButton = document.getElementById('map-email-button');
const mapZoomInButton = document.getElementById('map-zoom-in');
const mapZoomOutButton = document.getElementById('map-zoom-out');
let expandedAboutHeight = 0;
let isWindowAnimating = false;
let currentStackCardIndex = 0;
let stackTouchStartX = null;
let stackTouchStartY = null;
let selectedMapCountryCode = '';
let selectedMapPlace = '';
let selectedMapCountryElement = null;
let guestbookEntries = [];
let guestbookSignatures = [];
const guestbookSignatureGroups = document.getElementById('guestbook-signature-groups');
let mapZoom = 1;
let mapPanX = 0;
let mapPanY = 0;
let mapPointerStart = null;
let suppressMapClick = false;
let lastMapTap = null;
let lastPageTap = null;
let lastTouchWindowShadeAt = 0;
let stackTransitionTimeout = null;
let currentWebBrowserUrl = '';
let currentWebBrowserTitle = null;
let currentGalleryPhoto = null;
const secondaryWindowLaunchers = new WeakMap();

const ZOOM_OPEN_MS = 220;
const ZOOM_CLOSE_MS = 200;
const ZOOM_SHADE_MS = 110;
const BOOT_ICON_PAUSE_MS = 500;
const MAP_DOUBLE_TAP_MS = 320;
const MAP_DOUBLE_TAP_DISTANCE = 28;
const STACK_WIPE_MS = 220;

function applyClosedSecondaryWindowState(windowSlot, windowElement) {
  windowElement.classList.remove('window-shaded', 'is-zoom-hidden');
  windowElement.classList.add('is-closed');
  windowSlot.classList.add('is-closed');
}

function openSecondaryWindow(windowSlot, windowElement, launcher, onOpened) {
  if (!windowSlot || !windowElement || isWindowAnimating) {
    return;
  }

  secondaryWindowLaunchers.set(windowElement, launcher);
  const from = getRect(launcher);
  windowSlot.classList.remove('is-closed');
  windowElement.classList.remove('is-closed', 'window-shaded');

  if (prefersReducedMotion()) {
    onOpened?.();
    return;
  }

  windowElement.classList.add('is-zoom-hidden');
  const to = getRect(windowElement);
  runZoomAnimation(from, to, ZOOM_OPEN_MS, () => {
    windowElement.classList.remove('is-zoom-hidden');
    onOpened?.();
  });
}

function closeSecondaryWindow(windowSlot, windowElement, { animate = true, onClosed } = {}) {
  if (!windowSlot || !windowElement || windowElement.classList.contains('is-closed')) {
    onClosed?.();
    return;
  }

  const launcher = secondaryWindowLaunchers.get(windowElement);
  const canAnimate = animate
    && !isWindowAnimating
    && !prefersReducedMotion()
    && launcher?.isConnected;

  if (!canAnimate) {
    applyClosedSecondaryWindowState(windowSlot, windowElement);
    onClosed?.();
    return;
  }

  const from = getRect(windowElement);
  const to = getRect(launcher);
  windowElement.classList.add('is-zoom-hidden');
  runZoomAnimation(from, to, ZOOM_CLOSE_MS, () => {
    applyClosedSecondaryWindowState(windowSlot, windowElement);
    onClosed?.();
  });
}

function setRecentUpdatesOpenState(isOpen) {
  recentUpdatesButton?.setAttribute('aria-pressed', String(isOpen));
  recentUpdatesButton?.setAttribute(
    'aria-label',
    localizedText(
      isOpen ? 'Recent Updates open' : 'Restore Recent Updates',
      isOpen ? '最近の更新を表示中' : '最近の更新を復元',
    ),
  );
}

function openRecentUpdatesWindow() {
  if (!recentUpdatesButton || !recentUpdatesSlot || !recentUpdatesDialog) {
    return;
  }

  openSecondaryWindow(
    recentUpdatesSlot,
    recentUpdatesDialog,
    recentUpdatesButton,
    () => {
      setRecentUpdatesOpenState(true);
      refreshFeedScrollFades();
    },
  );
}

function closeRecentUpdatesWindow() {
  if (!recentUpdatesSlot || !recentUpdatesDialog) {
    return;
  }

  closeSecondaryWindow(recentUpdatesSlot, recentUpdatesDialog, {
    onClosed: () => setRecentUpdatesOpenState(false),
  });
}

function closeFeatureWindow(featureWindow, options = {}) {
  if (!featureWindow) {
    return;
  }

  const featureWindowSlot = featureWindow.closest('[data-feature-window-slot]');
  closeSecondaryWindow(featureWindowSlot, featureWindow, options);
}

function closeAllFeatureWindows({ animate = false } = {}) {
  featureWindowSlots.forEach((featureWindowSlot) => {
    closeFeatureWindow(
      featureWindowSlot.querySelector('.feature-window-dialog'),
      { animate },
    );
  });
}

function openFeatureWindow(featureWindowId, launcher) {
  const featureWindow = document.getElementById(featureWindowId);
  const featureWindowSlot = featureWindow?.closest('[data-feature-window-slot]');
  if (!featureWindow || !featureWindowSlot || !launcher) {
    return;
  }

  closeAllFeatureWindows();
  openSecondaryWindow(featureWindowSlot, featureWindow, launcher, () => {
    featureWindow.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    refreshFeedScrollFades();
    if (featureWindow.contains(worldMapFrame)) {
      setMapTransform();
    }
  });
}

function clearStackTransition() {
  if (stackTransitionTimeout) {
    clearTimeout(stackTransitionTimeout);
    stackTransitionTimeout = null;
  }
  hypercardStack?.classList.remove('is-card-wiping');
  hypercardStack?.removeAttribute('data-card-transition');
}

function updateStackCard(direction = 0) {
  closeAllFeatureWindows();
  const shouldAnimate = direction !== 0 && hypercardStack && !prefersReducedMotion();
  if (shouldAnimate) {
    clearStackTransition();
    hypercardStack.dataset.cardTransition = direction > 0 ? 'next' : 'prev';
  }

  stackCards.forEach((card, index) => {
    const isActive = index === currentStackCardIndex;
    card.hidden = !isActive;
    card.classList.toggle('is-active', isActive);
  });

  if (shouldAnimate) {
    void hypercardStack.offsetWidth;
    hypercardStack.classList.add('is-card-wiping');
    stackTransitionTimeout = setTimeout(clearStackTransition, STACK_WIPE_MS + 40);
  }

  if (stackCounter) {
    stackCounter.textContent = `${currentStackCardIndex + 1} / ${stackCards.length}`;
  }

  try {
    localStorage.setItem(STACK_CARD_STORAGE_KEY, String(currentStackCardIndex));
  } catch {}

  requestAnimationFrame(() => {
    if (!aboutDialog.classList.contains('is-closed') && !aboutDialog.classList.contains('window-shaded')) {
      storeExpandedAboutHeight();
    }
    refreshFeedScrollFades();
  });
}

function showRelativeStackCard(direction) {
  if (!stackCards.length) {
    return;
  }

  currentStackCardIndex = (currentStackCardIndex + direction + stackCards.length) % stackCards.length;
  updateStackCard(direction);
}

function showStackCard(index) {
  if (!Number.isInteger(index) || index < 0 || index >= stackCards.length || index === currentStackCardIndex) {
    return;
  }

  const direction = index > currentStackCardIndex ? 1 : -1;
  currentStackCardIndex = index;
  updateStackCard(direction);
}

// index.html#apps (or any card's data-stack-card-name) opens straight to that card.
function getStackCardIndexFromHash() {
  const name = window.location.hash.slice(1);
  return name ? stackCards.findIndex((card) => card.dataset.stackCardName === name) : -1;
}

function getSavedStackCardIndex() {
  const hashIndex = getStackCardIndexFromHash();
  if (hashIndex >= 0) {
    return hashIndex;
  }

  try {
    // Nothing saved is null, and Number(null) is 0, which would land a first visit on the Index card.
    const savedValue = localStorage.getItem(STACK_CARD_STORAGE_KEY);
    const savedIndex = savedValue === null ? NaN : Number(savedValue);
    if (Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < stackCards.length) {
      return savedIndex;
    }
  } catch {}
  return stackCards.length > 1 ? 1 : 0;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

currentStackCardIndex = getSavedStackCardIndex();

function isSameSitePageUrl(url) {
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) {
    return false;
  }

  if (url.protocol === 'file:' || window.location.protocol === 'file:') {
    return url.protocol === window.location.protocol && url.pathname !== window.location.pathname;
  }

  return url.origin === window.location.origin;
}

function shouldOpenInDesktopBrowser(link, event) {
  if (event.defaultPrevented || event.button !== 0) {
    return false;
  }

  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return false;
  }

  if (link.target && link.target !== '_self') {
    return false;
  }

  if (link.hasAttribute('download')) {
    return false;
  }

  if (link.hasAttribute('data-no-mini-browser')) {
    return false;
  }

  const href = link.getAttribute('href');
  if (!href || href.startsWith('#')) {
    return false;
  }

  let url;
  try {
    url = new URL(link.href, window.location.href);
  } catch {
    return false;
  }

  return isSameSitePageUrl(url);
}

function formatBrowserAddress(url) {
  try {
    const parsedUrl = new URL(url, window.location.href);
    if (parsedUrl.protocol === 'file:') {
      return parsedUrl.pathname.split('/').pop() || parsedUrl.pathname;
    }

    return `${parsedUrl.pathname.replace(/^\//, '') || '/'}${parsedUrl.hash}`;
  } catch {
    return url;
  }
}

function textFromHtml(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.textContent.trim();
}

function stripActionText(text) {
  return text
    .replace(/^Open\s+/i, '')
    .replace(/\s+を見る$/, '')
    .trim();
}

function fallbackTitleFromUrl(url) {
  try {
    const parsedUrl = new URL(url, window.location.href);
    const filename = parsedUrl.pathname.split('/').pop();
    const titles = {
      'resume.html': { en: 'Resume', ja: '履歴書' },
      'sasu.html': { en: 'Sasu', ja: 'Sasu' },
      'kyoto.html': { en: 'Kyoto', ja: '京都' },
    };
    if (titles[filename]) {
      return titles[filename];
    }

    const fallback = filename
      ? filename.replace(/\.html$/i, '').replace(/[-_]+/g, ' ')
      : 'Desktop Browser';
    return { en: fallback, ja: fallback };
  } catch {
    return { en: 'Desktop Browser', ja: 'デスクトップブラウザ' };
  }
}

function titleFromLink(url, link) {
  const fallback = fallbackTitleFromUrl(url);
  if (!link) {
    return fallback;
  }

  const titleEn = link.dataset.browserTitleEn
    || (link.dataset.labelEn ? stripActionText(textFromHtml(link.dataset.labelEn)) : '');
  const titleJa = link.dataset.browserTitleJa
    || (link.dataset.labelJa ? stripActionText(textFromHtml(link.dataset.labelJa)) : '');
  return {
    en: titleEn || fallback.en,
    ja: titleJa || titleEn || fallback.ja,
  };
}

function localizedWindowTitle(title) {
  if (!title) {
    return '';
  }

  return currentLanguage === 'ja' ? title.ja || title.en : title.en || title.ja;
}

function updateDesktopBrowserTitle() {
  if (webBrowserTitle && currentWebBrowserTitle) {
    webBrowserTitle.textContent = localizedWindowTitle(currentWebBrowserTitle);
  }
}

function openDesktopBrowser(url, title = fallbackTitleFromUrl(url), launcher = null) {
  if (!webBrowserSlot || !webBrowserDialog || !webBrowserFrame) {
    window.location.href = url;
    return;
  }

  currentWebBrowserUrl = url;
  currentWebBrowserTitle = title;
  webBrowserFrame.src = url;
  if (webBrowserAddress) {
    webBrowserAddress.textContent = formatBrowserAddress(url);
  }
  updateDesktopBrowserTitle();

  if (launcher) {
    openSecondaryWindow(webBrowserSlot, webBrowserDialog, launcher, () => {
      webBrowserDialog.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    });
    return;
  }

  webBrowserSlot.classList.remove('is-closed');
  webBrowserDialog.classList.remove('is-closed', 'window-shaded');
}

function closeDesktopBrowser({ animate = true } = {}) {
  if (!webBrowserSlot || !webBrowserDialog || !webBrowserFrame) {
    return;
  }

  closeSecondaryWindow(webBrowserSlot, webBrowserDialog, {
    animate,
    onClosed: () => {
      webBrowserFrame.src = 'about:blank';
      currentWebBrowserUrl = '';
      currentWebBrowserTitle = null;
      if (webBrowserAddress) {
        webBrowserAddress.textContent = 'about:blank';
      }
      if (webBrowserTitle) {
        webBrowserTitle.textContent = localizedText('Desktop Browser', 'デスクトップブラウザ');
      }
    },
  });
}

function getGalleryPhotoSource(photo) {
  return photo?.image || '';
}

function updateGalleryViewerPhoto() {
  if (!currentGalleryPhoto || !galleryViewerImage || !galleryViewerCaption) {
    return;
  }

  const title = localizedWindowTitle({
    en: currentGalleryPhoto.captionEn,
    ja: currentGalleryPhoto.captionJa,
  });
  galleryViewerImage.src = getGalleryPhotoSource(currentGalleryPhoto);
  galleryViewerImage.alt = currentGalleryPhoto.captionEn;
  galleryViewerCaption.textContent = title;
  if (galleryViewerTitle) {
    galleryViewerTitle.textContent = title;
  }
}

function openGalleryViewer(button) {
  if (!galleryViewerSlot || !galleryViewerDialog || !galleryViewerImage || !galleryViewerCaption) {
    return;
  }

  currentGalleryPhoto = {
    image: button.dataset.galleryImage,
    captionEn: button.dataset.galleryCaptionEn,
    captionJa: button.dataset.galleryCaptionJa,
  };
  updateGalleryViewerPhoto();
  openSecondaryWindow(galleryViewerSlot, galleryViewerDialog, button, () => {
    galleryViewerDialog.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  });
}

function closeGalleryViewer({ animate = true } = {}) {
  if (!galleryViewerSlot || !galleryViewerDialog || !galleryViewerImage || !galleryViewerCaption) {
    return;
  }

  closeSecondaryWindow(galleryViewerSlot, galleryViewerDialog, {
    animate,
    onClosed: () => {
      galleryViewerImage.removeAttribute('src');
      galleryViewerImage.alt = '';
      galleryViewerCaption.textContent = '';
      if (galleryViewerTitle) {
        galleryViewerTitle.textContent = localizedText('Photo Viewer', '写真ビューア');
      }
      currentGalleryPhoto = null;
    },
  });
}

function openQrCodeWindow(launcher) {
  if (!qrCodeSlot || !qrCodeDialog || !launcher) {
    return;
  }

  openSecondaryWindow(qrCodeSlot, qrCodeDialog, launcher, () => {
    qrCodeDialog.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  });
}

function closeQrCodeWindow({ animate = true } = {}) {
  if (!qrCodeSlot || !qrCodeDialog) {
    return;
  }

  closeSecondaryWindow(qrCodeSlot, qrCodeDialog, { animate });
}

function preventPageDoubleTapZoom(event) {
  if (event.changedTouches.length !== 1) {
    return;
  }

  const touch = event.changedTouches[0];
  const now = performance.now();
  const wasDoubleTap = lastPageTap
    && now - lastPageTap.time < MAP_DOUBLE_TAP_MS
    && Math.hypot(touch.clientX - lastPageTap.clientX, touch.clientY - lastPageTap.clientY) < MAP_DOUBLE_TAP_DISTANCE;

  if (wasDoubleTap) {
    if (event.cancelable) {
      event.preventDefault();
    }
    const titleBar = event.target.closest?.('.title-bar, .clock-title-bar');
    if (titleBar) {
      const windowElement = titleBar.closest('.mac-dialog, .clock-widget');
      lastTouchWindowShadeAt = now;
      toggleWindowShade(windowElement);
    }
    lastPageTap = null;
    return;
  }

  lastPageTap = { time: now, clientX: touch.clientX, clientY: touch.clientY };
}

document.addEventListener('touchend', preventPageDoubleTapZoom, { passive: false });

function getMapPoint(clientX, clientY) {
  if (!worldMapFrame || !worldMapLayer) {
    return null;
  }

  const layerRect = worldMapLayer.getBoundingClientRect();
  const x = clamp(clientX - layerRect.left, 0, layerRect.width);
  const y = clamp(clientY - layerRect.top, 0, layerRect.height);
  return {
    pinXPercent: (x / layerRect.width) * 100,
    pinYPercent: (y / layerRect.height) * 100,
  };
}

function getOuterMapClientPoint(event) {
  if (event.view === window || !worldMapObject) {
    return { clientX: event.clientX, clientY: event.clientY };
  }

  const objectRect = worldMapObject.getBoundingClientRect();
  return {
    clientX: objectRect.left + event.clientX,
    clientY: objectRect.top + event.clientY,
  };
}

function getCountryGroup(target) {
  const group = target?.closest?.('g[id]');
  if (!group || !/^[A-Z]{2}$/.test(group.id)) {
    return null;
  }

  return group;
}

function getSvgElementClientCenter(element) {
  const svg = element?.ownerSVGElement || element;
  const viewBox = svg?.viewBox?.baseVal;
  if (!element?.getBBox || !viewBox || !worldMapObject) {
    return null;
  }

  const box = element.getBBox();
  if (!box.width && !box.height) {
    return null;
  }

  const objectRect = worldMapObject.getBoundingClientRect();
  return {
    clientX: objectRect.left + ((box.x + box.width / 2 - viewBox.x) / viewBox.width) * objectRect.width,
    clientY: objectRect.top + ((box.y + box.height / 2 - viewBox.y) / viewBox.height) * objectRect.height,
  };
}

function getCountryPinPoint(countryGroup, eventTarget, fallbackPoint) {
  const countryShape = eventTarget?.closest?.('path,circle,ellipse,polygon,rect');
  const pinTarget = countryShape && countryGroup?.contains(countryShape)
    ? countryShape
    : countryGroup;
  return getSvgElementClientCenter(pinTarget) || fallbackPoint;
}

function updateMapStatus(text) {
  if (mapLocationStatus) {
    mapLocationStatus.textContent = text;
  }
}

function createSubmissionId() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanGuestbookName(value) {
  return (value || 'Anonymous').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Anonymous';
}

function cleanSubmissionText(value, maxLength) {
  return (value || '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function submissionDefinition(kind, context = {}) {
  const commonName = {
    name: 'name',
    label: localizedText('Your name', 'お名前'),
    maxLength: 50,
    placeholder: localizedText('Anonymous', '匿名'),
  };
  if (kind === 'guestbook') {
    return {
      title: localizedText('Sign the guestbook', 'ゲストブックに署名'),
      endpoint: '/api/submissions/guestbook',
      fields: [
        { ...commonName, maxLength: 18 },
        {
          name: 'comment',
          label: localizedText('Comment (optional)', 'コメント（任意）'),
          maxLength: 120,
          multiline: true,
        },
      ],
      payload(values) {
        return {
          id: createSubmissionId(),
          name: cleanGuestbookName(values.name),
          countryCode: context.countryCode,
          countryName: context.countryName,
          comment: cleanSubmissionText(values.comment, 120),
          signedAt: new Date().toISOString(),
        };
      },
    };
  }
  if (kind === 'tokyo-recommendation') {
    return {
      title: localizedText('Add Tokyo recommendation', 'Tokyoおすすめを追加'),
      endpoint: '/api/submissions/tokyo-recommendation',
      fields: [
        {
          name: 'recommendation',
          label: localizedText('What do you recommend?', 'おすすめは何ですか？'),
          maxLength: 80,
          required: true,
        },
        { ...commonName, maxLength: 18 },
        {
          name: 'comment',
          label: localizedText('Comment (optional)', 'コメント（任意）'),
          maxLength: 140,
          multiline: true,
        },
      ],
      payload(values) {
        return {
          id: createSubmissionId(),
          name: cleanGuestbookName(values.name),
          recommendation: cleanSubmissionText(values.recommendation, 80),
          comment: cleanSubmissionText(values.comment, 140),
          submittedAt: new Date().toISOString(),
        };
      },
    };
  }
  if (kind === 'mud-score') {
    return {
      title: localizedText('Submit UENO QUEST score', 'UENO QUESTスコアを送信'),
      endpoint: '/api/submissions/mud-score',
      fields: [{ ...commonName, maxLength: 18 }],
      payload(values) {
        const moves = Number(context.moves);
        const sideQuests = Array.isArray(context.sideQuests) ? context.sideQuests : [];
        const sideQuestCount = sideQuests.length;
        return {
          id: createSubmissionId(),
          name: cleanGuestbookName(values.name),
          moves,
          sideQuests,
          sideQuestCount,
          rank: moves <= 14 ? 'Senior Soba Engineer' : sideQuestCount >= 4 ? 'Tokyo Completionist' : 'Soba Engineer',
          route: 'Ueno -> Otemachi -> Shibuya -> Ueno',
          completedAt: context.completedAt || new Date().toISOString(),
        };
      },
    };
  }
  if (kind === 'contact') {
    const categoryLabels = {
      'app-idea': localizedText('Share an app idea', 'アプリのアイデアを送る'),
      tokyo: localizedText('Share a Tokyo recommendation', 'Tokyoのおすすめを送る'),
      running: localizedText('Send a running message', 'ランニングについて送る'),
    };
    return {
      title: categoryLabels[context.category] || localizedText('Send a message', 'メッセージを送る'),
      endpoint: '/api/contact',
      fields: [
        commonName,
        {
          name: 'email',
          label: localizedText('Reply email (optional)', '返信先メール（任意）'),
          maxLength: 254,
          type: 'email',
        },
        {
          name: 'message',
          label: localizedText('Message', 'メッセージ'),
          maxLength: 2000,
          required: true,
          multiline: true,
        },
      ],
      payload(values) {
        return {
          id: createSubmissionId(),
          category: context.category,
          name: cleanSubmissionText(values.name, 50) || 'Anonymous',
          email: cleanSubmissionText(values.email, 254),
          message: cleanSubmissionText(values.message, 2000),
        };
      },
    };
  }
  return null;
}

function createSubmissionField(field) {
  const label = document.createElement('label');
  label.textContent = field.label;
  const input = document.createElement(field.multiline ? 'textarea' : 'input');
  input.name = field.name;
  input.maxLength = field.maxLength;
  input.required = Boolean(field.required);
  if (!field.multiline) {
    input.type = field.type || 'text';
  }
  if (field.placeholder) {
    input.placeholder = field.placeholder;
  }
  label.append(input);
  return label;
}

function setSubmissionStatus(message, isError = false) {
  if (!submissionStatus) return;
  submissionStatus.textContent = message;
  submissionStatus.classList.toggle('is-error', isError);
}

function removeSubmissionTurnstile() {
  if (submissionTurnstileWidgetId !== null && window.turnstile) {
    window.turnstile.remove(submissionTurnstileWidgetId);
  }
  submissionTurnstileWidgetId = null;
  submissionTurnstileToken = '';
  if (submissionTurnstile) {
    submissionTurnstile.textContent = '';
  }
}

async function renderSubmissionTurnstile() {
  if (!TURNSTILE_SITE_KEY) {
    setSubmissionStatus(localizedText('Submission service is not configured yet.', '送信サービスはまだ設定されていません。'), true);
    return;
  }
  for (let attempt = 0; attempt < 50 && !window.turnstile; attempt += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 100));
  }
  if (!window.turnstile || !submissionTurnstile) {
    setSubmissionStatus(localizedText('Human verification could not load.', '本人確認を読み込めませんでした。'), true);
    return;
  }
  submissionTurnstileWidgetId = window.turnstile.render(submissionTurnstile, {
    sitekey: TURNSTILE_SITE_KEY,
    theme: 'auto',
    action: 'portfolio-submission',
    callback(token) {
      submissionTurnstileToken = token;
      setSubmissionStatus('');
    },
    'expired-callback'() {
      submissionTurnstileToken = '';
    },
    'error-callback'() {
      submissionTurnstileToken = '';
      setSubmissionStatus(localizedText('Human verification failed to load.', '本人確認の読み込みに失敗しました。'), true);
    },
  });
}

function closeSubmissionDialog() {
  if (!submissionOverlay) return;
  submissionOverlay.hidden = true;
  activeSubmission = null;
  submissionForm?.reset();
  removeSubmissionTurnstile();
}

function openPortfolioSubmission(kind, context = {}) {
  const definition = submissionDefinition(kind, context);
  if (!definition || !submissionOverlay || !submissionForm || !submissionFields) {
    return;
  }
  activeSubmission = { kind, context, definition };
  submissionTitle.textContent = definition.title;
  submissionFields.textContent = '';
  definition.fields.forEach((field) => submissionFields.append(createSubmissionField(field)));
  submissionOverlay.hidden = false;
  submissionSubmitButton.disabled = !PORTFOLIO_API_BASE_URL || !TURNSTILE_SITE_KEY;
  setSubmissionStatus('');
  renderSubmissionTurnstile();
  submissionFields.querySelector('input, textarea')?.focus();
}

window.openPortfolioSubmission = openPortfolioSubmission;

submissionForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!activeSubmission || !submissionTurnstileToken) {
    setSubmissionStatus(localizedText('Complete the human verification first.', '先に本人確認を完了してください。'), true);
    return;
  }
  const values = Object.fromEntries(new FormData(submissionForm).entries());
  const payload = activeSubmission.definition.payload(values);
  submissionSubmitButton.disabled = true;
  setSubmissionStatus(localizedText('Sending…', '送信中…'));
  try {
    const response = await fetch(`${PORTFOLIO_API_BASE_URL}${activeSubmission.definition.endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, turnstileToken: submissionTurnstileToken }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error || `Request failed: ${response.status}`);
    }
    document.dispatchEvent(new CustomEvent('portfolio-submission-accepted', {
      detail: { kind: activeSubmission.kind, payload, result },
    }));
    setSubmissionStatus(activeSubmission.kind === 'contact'
      ? localizedText('Message received. Thank you!', 'メッセージを受け取りました。ありがとうございます！')
      : localizedText('Submitted for approval. Thank you!', '承認待ちとして送信しました。ありがとうございます！'));
    window.setTimeout(closeSubmissionDialog, 1200);
  } catch (error) {
    setSubmissionStatus(error.message || localizedText('Submission failed.', '送信に失敗しました。'), true);
    submissionSubmitButton.disabled = false;
    if (window.turnstile && submissionTurnstileWidgetId !== null) {
      window.turnstile.reset(submissionTurnstileWidgetId);
      submissionTurnstileToken = '';
    }
  }
});

submissionCloseButton?.addEventListener('click', closeSubmissionDialog);
submissionCancelButton?.addEventListener('click', closeSubmissionDialog);
submissionOverlay?.addEventListener('click', (event) => {
  if (event.target === submissionOverlay) closeSubmissionDialog();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && submissionOverlay && !submissionOverlay.hidden) {
    closeSubmissionDialog();
  }
});
contactSubmissionLinks.forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    openPortfolioSubmission('contact', { category: link.dataset.contactCategory });
  });
});

function getRegionName(countryCode) {
  try {
    const displayNames = new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'region' });
    return displayNames.of(countryCode) || countryCode;
  } catch (error) {
    return countryCode;
  }
}

function renderTokyoRecommendations() {
  if (!tokyoRecommendationsListElement) {
    return;
  }

  if (!tokyoRecommendations.length) {
    tokyoRecommendationsListElement.textContent = localizedText(
      'Tokyo recommendations: none public yet.',
      'Tokyoおすすめ: まだ公開されていません。'
    );
    return;
  }

  tokyoRecommendationsListElement.textContent = '';

  const summaryElement = document.createElement('div');
  summaryElement.className = 'tokyo-recommendations-summary';
  summaryElement.textContent = localizedText('Tokyo recommendations:', 'Tokyoおすすめ:');
  tokyoRecommendationsListElement.append(summaryElement);

  const list = document.createElement('ul');
  list.className = 'tokyo-recommendations-entries';
  tokyoRecommendations.slice(0, 4).forEach((entry) => {
    const item = document.createElement('li');
    item.textContent = entry.comment
      ? `${entry.recommendation} - ${entry.comment} (${entry.name})`
      : `${entry.recommendation} (${entry.name})`;
    list.append(item);
  });
  tokyoRecommendationsListElement.append(list);
}

async function fetchTokyoRecommendations() {
  if (!tokyoRecommendationsListElement) {
    return;
  }

  try {
    tokyoRecommendations = await fetchPortfolioEntries(
      '/api/content/tokyo-recommendations',
      TOKYO_RECOMMENDATIONS_FALLBACK_URL,
    );
  } catch (error) {
    tokyoRecommendations = [];
  }
  renderTokyoRecommendations();
}

async function fetchPortfolioEntries(apiPath, fallbackUrl) {
  if (PORTFOLIO_API_BASE_URL) {
    try {
      const response = await fetch(`${PORTFOLIO_API_BASE_URL}${apiPath}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`API request failed: ${response.status}`);
      const data = await response.json();
      return Array.isArray(data.entries) ? data.entries : [];
    } catch (error) {
      // Preserve the checked-in snapshot as a read-only fallback during rollout.
    }
  }
  const fallbackResponse = await fetch(fallbackUrl, { cache: 'no-store' });
  if (!fallbackResponse.ok) throw new Error(`Fallback request failed: ${fallbackResponse.status}`);
  const fallbackData = await fallbackResponse.json();
  return Array.isArray(fallbackData.entries) ? fallbackData.entries : [];
}

function renderGuestbook() {
  if (!guestbookListElement) {
    return;
  }

  if (!guestbookEntries.length) {
    guestbookListElement.textContent = localizedText(
      'Guestbook: no public entries yet.',
      'ゲストブック: まだ公開エントリーはありません。'
    );
    return;
  }

  const recentEntries = guestbookEntries.slice(0, 5);
  const countryCount = new Set(guestbookEntries.map((entry) => entry.countryCode).filter(Boolean)).size;
  const summary = localizedText(
    `Signed from ${countryCount} ${countryCount === 1 ? 'country' : 'countries'}:`,
    `${countryCount}か国から:`
  );
  guestbookListElement.textContent = '';

  const summaryElement = document.createElement('div');
  summaryElement.className = 'guestbook-summary';
  summaryElement.textContent = summary;
  guestbookListElement.append(summaryElement);

  const list = document.createElement('ul');
  list.className = 'guestbook-entries';
  recentEntries.forEach((entry) => {
    const item = document.createElement('li');
    const place = entry.countryName || entry.countryCode;
    item.textContent = entry.comment
      ? `${entry.name} - ${place}: ${entry.comment}`
      : `${entry.name} - ${place}`;
    list.append(item);
  });
  guestbookListElement.append(list);
}

// Signatures from onemorething.tokyo/sign (sign.js), grouped by the event they were signed at.
// Each one redraws itself, stroke by stroke, when pointed at or tapped.
function renderGuestbookSignatures() {
  if (!guestbookSignatureGroups || !window.SignatureInk) return;
  if (!guestbookSignatures.length) {
    guestbookSignatureGroups.textContent = localizedText(
      'None yet. Catch me at an event in Tokyo!',
      'まだありません。東京のイベントで会いましょう！'
    );
    return;
  }
  const groups = new Map();
  guestbookSignatures.forEach((entry) => {
    const date = new Date(entry.eventStartedAt || entry.signedAt);
    const key = entry.eventName ? `${entry.eventName}|${date.toDateString()}` : 'online';
    if (!groups.has(key)) groups.set(key, { name: entry.eventName, date, entries: [] });
    groups.get(key).entries.push(entry);
  });
  const dateLabel = (date) => date.toLocaleDateString(currentLanguage === 'ja' ? 'ja-JP' : 'en-US', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: 'short', day: 'numeric',
  });
  guestbookSignatureGroups.replaceChildren(...[...groups.values()].map((group) => {
    const section = document.createElement('div');
    section.className = 'guestbook-signature-group';
    const heading = document.createElement('div');
    heading.className = 'guestbook-signature-event';
    heading.textContent = group.name
      ? `${group.name} · ${dateLabel(group.date)}`
      : localizedText('Signed online', 'オンラインでサイン');
    const grid = document.createElement('div');
    grid.className = 'guestbook-signature-grid';
    group.entries.forEach((entry) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'guestbook-signature';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('aria-hidden', 'true');
      window.SignatureInk.draw(svg, entry.ink);
      const caption = document.createElement('span');
      caption.className = 'guestbook-signature-name';
      caption.textContent = entry.name || localizedText('Anonymous', '匿名');
      card.title = [entry.name, entry.note].filter(Boolean).join(' — ');
      card.setAttribute('aria-label', localizedText(
        `Signature by ${entry.name || 'someone'}${entry.note ? `: ${entry.note}` : ''}. Replay it.`,
        `${entry.name || '匿名'}さんのサイン${entry.note ? `：${entry.note}` : ''}。もう一度描く。`
      ));
      let stop = () => {};
      const replay = () => {
        stop();
        stop = window.SignatureInk.draw(svg, entry.ink, { animate: true, maxDuration: 2500 });
      };
      card.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') replay();
      });
      card.addEventListener('click', replay);
      card.append(svg, caption);
      grid.append(card);
    });
    section.append(heading, grid);
    return section;
  }));
}

async function fetchGuestbookSignatures() {
  if (!guestbookSignatureGroups || !window.SignatureInk) return;
  try {
    const response = await fetch(`${window.SignatureInk.apiBase}/api/content/signatures`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`API request failed: ${response.status}`);
    const data = await response.json();
    guestbookSignatures = Array.isArray(data.entries) ? data.entries : [];
  } catch (error) {
    guestbookSignatures = [];
  }
  renderGuestbookSignatures();
}

async function fetchGuestbook() {
  if (!guestbookListElement) {
    return;
  }

  try {
    guestbookEntries = await fetchPortfolioEntries('/api/content/guestbook', GUESTBOOK_FALLBACK_URL);
  } catch (error) {
    guestbookEntries = [];
  }
  renderGuestbook();
}

function placeMapPin(countryGroup, eventTarget, fallbackPoint) {
  const pinPoint = getCountryPinPoint(countryGroup, eventTarget, fallbackPoint);
  const point = pinPoint ? getMapPoint(pinPoint.clientX, pinPoint.clientY) : null;
  if (!point || !countryGroup || !selectedMapPin || !mapEmailButton) {
    updateMapStatus('Pick your country first.');
    return;
  }

  selectedMapCountryElement?.classList.remove('is-selected');
  selectedMapCountryCode = countryGroup.id;
  selectedMapPlace = getRegionName(selectedMapCountryCode);
  selectedMapCountryElement = countryGroup;
  selectedMapCountryElement.classList.add('is-selected');
  selectedMapPin.hidden = false;
  selectedMapPin.style.left = `${point.pinXPercent}%`;
  selectedMapPin.style.top = `${point.pinYPercent}%`;
  mapEmailButton.disabled = false;
  updateMapStatus(selectedMapPlace);
}

function setMapTransform() {
  if (!worldMapFrame) {
    return;
  }

  const rect = worldMapFrame.getBoundingClientRect();
  const maxPanX = (rect.width * (mapZoom - 1)) / 2;
  const maxPanY = (rect.height * (mapZoom - 1)) / 2;
  mapPanX = Math.round(clamp(mapPanX, -maxPanX, maxPanX));
  mapPanY = Math.round(clamp(mapPanY, -maxPanY, maxPanY));
  worldMapFrame.style.setProperty('--map-zoom', mapZoom);
  worldMapFrame.style.setProperty('--map-pan-x', `${mapPanX}px`);
  worldMapFrame.style.setProperty('--map-pan-y', `${mapPanY}px`);
  worldMapFrame.classList.toggle('is-zoomed', mapZoom > 1);
}

function setMapZoom(nextZoom, focusPoint = null) {
  const previousZoom = mapZoom;
  mapZoom = clamp(nextZoom, 1, 4);
  if (mapZoom === 1) {
    mapPanX = 0;
    mapPanY = 0;
  } else if (previousZoom > 0 && focusPoint && worldMapFrame) {
    const rect = worldMapFrame.getBoundingClientRect();
    const ratio = mapZoom / previousZoom;
    const focusX = focusPoint.clientX - rect.left - rect.width / 2;
    const focusY = focusPoint.clientY - rect.top - rect.height / 2;
    mapPanX = mapPanX * ratio + focusX * (1 - ratio);
    mapPanY = mapPanY * ratio + focusY * (1 - ratio);
  } else if (previousZoom > 0) {
    const ratio = mapZoom / previousZoom;
    mapPanX *= ratio;
    mapPanY *= ratio;
  }
  setMapTransform();
}

function isMapDoubleTap(point) {
  const now = performance.now();
  const wasDoubleTap = lastMapTap
    && now - lastMapTap.time < MAP_DOUBLE_TAP_MS
    && Math.hypot(point.clientX - lastMapTap.clientX, point.clientY - lastMapTap.clientY) < MAP_DOUBLE_TAP_DISTANCE;

  lastMapTap = wasDoubleTap ? null : { time: now, clientX: point.clientX, clientY: point.clientY };
  return wasDoubleTap;
}

function captureMapPointer(pointerId) {
  try {
    worldMapFrame?.setPointerCapture?.(pointerId);
  } catch (error) {
    // Synthetic pointer events used by test tools do not always create an active pointer.
  }
}

function releaseMapPointer(pointerId) {
  try {
    worldMapFrame?.releasePointerCapture?.(pointerId);
  } catch (error) {
    // Ignore stale pointer capture state after cancelled drags.
  }
}

mapZoomInButton?.addEventListener('click', () => {
  setMapZoom(mapZoom + 0.5);
  mapZoomInButton.blur();
});

mapZoomOutButton?.addEventListener('click', () => {
  setMapZoom(mapZoom - 0.5);
  mapZoomOutButton.blur();
});

function openMapSubmission() {
  if (!selectedMapPlace || !selectedMapCountryCode) {
    updateMapStatus('Pick your country first.');
    return;
  }

  openPortfolioSubmission('guestbook', {
    countryCode: selectedMapCountryCode,
    countryName: selectedMapPlace,
  });
}

mapEmailButton?.addEventListener('click', () => {
  openMapSubmission();
  mapEmailButton.blur();
});

function handleMapPointerDown(event) {
  if (event.button !== 0) {
    return;
  }

  event.preventDefault();
  const point = getOuterMapClientPoint(event);
  mapPointerStart = {
    clientX: point.clientX,
    clientY: point.clientY,
    panX: mapPanX,
    panY: mapPanY,
    didPan: false,
  };
  captureMapPointer(event.pointerId);
  worldMapFrame.classList.toggle('is-panning', mapZoom > 1);
}

function handleMapPointerMove(event) {
  if (!mapPointerStart || mapZoom <= 1) {
    return;
  }

  event.preventDefault();
  const point = getOuterMapClientPoint(event);
  const dx = point.clientX - mapPointerStart.clientX;
  const dy = point.clientY - mapPointerStart.clientY;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
    mapPointerStart.didPan = true;
  }
  mapPanX = mapPointerStart.panX + dx;
  mapPanY = mapPointerStart.panY + dy;
  setMapTransform();
}

function handleMapPointerUp(event) {
  if (!mapPointerStart) {
    return;
  }

  event.preventDefault();
  releaseMapPointer(event.pointerId);
  worldMapFrame.classList.remove('is-panning');
  const point = getOuterMapClientPoint(event);
  const dx = point.clientX - mapPointerStart.clientX;
  const dy = point.clientY - mapPointerStart.clientY;
  const didPan = mapPointerStart.didPan || Math.hypot(dx, dy) > 6;
  mapPointerStart = null;
  suppressMapClick = true;
  setTimeout(() => {
    suppressMapClick = false;
  }, 0);

  if (!didPan) {
    if (isMapDoubleTap(point)) {
      setMapZoom(mapZoom + 0.5, point);
      return;
    }

    placeMapPin(getCountryGroup(event.target), event.target, point);
  }
}

function handleMapPointerCancel(event) {
  releaseMapPointer(event.pointerId);
  worldMapFrame.classList.remove('is-panning');
  mapPointerStart = null;
}

function handleMapClick(event) {
  if (suppressMapClick) {
    return;
  }

  const point = getOuterMapClientPoint(event);
  placeMapPin(getCountryGroup(event.target), event.target, point);
}

function handleMapTouchMove(event) {
  if (mapZoom <= 1 || !event.cancelable) {
    return;
  }

  event.preventDefault();
}

function wireMapPointerTarget(target) {
  if (!target || target.__worldMapWired) {
    return;
  }

  target.__worldMapWired = true;
  target.addEventListener('pointerdown', handleMapPointerDown);
  target.addEventListener('pointermove', handleMapPointerMove);
  target.addEventListener('pointerup', handleMapPointerUp);
  target.addEventListener('pointercancel', handleMapPointerCancel);
  target.addEventListener('click', handleMapClick);
  target.addEventListener('touchmove', handleMapTouchMove, { passive: false });
}

function prepareMapSvg() {
  const svgDocument = worldMapObject?.contentDocument;
  const svg = svgDocument?.documentElement;
  if (!svg) {
    return;
  }

  let style = svgDocument.getElementById('world-map-interaction-style');
  if (!style) {
    style = svgDocument.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.id = 'world-map-interaction-style';
    svg.insertBefore(style, svg.firstChild);
  }

  style.textContent = `
    #World, #Ocean { fill: transparent; stroke: none; }
    g[id] { cursor: pointer; }
    g[id] path { fill: #000; fill-opacity: 0.82; stroke: #666; stroke-width: 0.5; }
    g[id].is-selected path { stroke: #fff; stroke-width: 1.2; }
    text { display: none; }
  `;
  svg.setAttribute('focusable', 'false');
  wireMapPointerTarget(svgDocument);
}

wireMapPointerTarget(worldMapFrame);
worldMapObject?.addEventListener('load', prepareMapSvg);

worldMapFrame?.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return;
  }

  event.preventDefault();
  updateMapStatus('Pick your country first.');
});

stackPrevButton?.addEventListener('click', () => {
  showRelativeStackCard(-1);
  stackPrevButton.blur();
});

stackNextButton?.addEventListener('click', () => {
  showRelativeStackCard(1);
  stackNextButton.blur();
});

featureWindowLaunchers.forEach((button) => {
  button.addEventListener('click', () => {
    const featureWindow = document.getElementById(button.dataset.featureWindow);
    if (featureWindow && !featureWindow.classList.contains('is-closed')) {
      closeFeatureWindow(featureWindow);
    } else {
      openFeatureWindow(button.dataset.featureWindow, button);
    }
    button.blur();
  });
});

featureWindowSlots.forEach((featureWindowSlot) => {
  const featureWindow = featureWindowSlot.querySelector('.feature-window-dialog');
  const closeButton = featureWindowSlot.querySelector('[data-feature-window-close]');
  closeButton?.addEventListener('click', (event) => {
    event.stopPropagation();
    closeFeatureWindow(featureWindow);
  });
});

window.addEventListener('hashchange', () => {
  showStackCard(getStackCardIndexFromHash());
});

document.querySelectorAll('[data-stack-jump]').forEach((button) => {
  button.addEventListener('click', () => {
    showStackCard(Number(button.dataset.stackJump));
    button.blur();
  });
});

hypercardStack?.addEventListener('touchstart', (event) => {
  const touch = event.changedTouches[0];
  stackTouchStartX = touch.clientX;
  stackTouchStartY = touch.clientY;
}, { passive: true });

hypercardStack?.addEventListener('touchend', (event) => {
  if (stackTouchStartX === null || stackTouchStartY === null) {
    return;
  }

  const touch = event.changedTouches[0];
  const dx = touch.clientX - stackTouchStartX;
  const dy = touch.clientY - stackTouchStartY;
  stackTouchStartX = null;
  stackTouchStartY = null;

  if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) {
    return;
  }

  showRelativeStackCard(dx < 0 ? 1 : -1);
}, { passive: true });

hypercardStack?.addEventListener('animationend', (event) => {
  if (event.target.classList.contains('stack-card')) {
    clearStackTransition();
  }
});

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function getRect(element) {
  const rect = element.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function getAboutIconRect() {
  const icon = aboutDesktopIcon.querySelector('.desktop-icon-image') || aboutDesktopIcon;
  return getRect(icon);
}

function getAboutIconTargetRect(slotHeight) {
  const icon = aboutDesktopIcon.querySelector('.desktop-icon-image') || aboutDesktopIcon;
  const wasIconHidden = aboutDesktopIcon.hidden;
  const previousMinHeight = aboutSlot.style.minHeight;

  if (slotHeight) {
    aboutSlot.style.minHeight = `${slotHeight}px`;
  }

  aboutSlot.classList.add('is-measuring-icon');
  aboutDesktopIcon.hidden = false;
  aboutDesktopIcon.style.visibility = 'hidden';
  aboutDesktopIcon.style.pointerEvents = 'none';

  const rect = getRect(icon);

  aboutDesktopIcon.style.visibility = '';
  aboutDesktopIcon.style.pointerEvents = '';
  aboutSlot.classList.remove('is-measuring-icon');
  aboutDesktopIcon.hidden = wasIconHidden;
  aboutSlot.style.minHeight = previousMinHeight;

  return rect;
}

function getCollapsedAboutRect() {
  const dialogRect = aboutDialog.getBoundingClientRect();
  const titleBarRect = aboutDialog.querySelector('.title-bar').getBoundingClientRect();
  return {
    left: dialogRect.left,
    top: dialogRect.top,
    width: dialogRect.width,
    height: titleBarRect.bottom - dialogRect.top,
  };
}

function measureExpandedAboutSlotHeight() {
  const wasClosed = aboutDialog.classList.contains('is-closed');
  const wasShaded = aboutDialog.classList.contains('window-shaded');
  const wasIconHidden = aboutDesktopIcon.hidden;

  aboutDialog.classList.remove('is-closed', 'window-shaded');
  aboutSlot.classList.remove('is-closed', 'is-shaded');
  aboutDesktopIcon.hidden = true;

  const height = aboutSlot.offsetHeight;

  if (wasClosed) {
    aboutDialog.classList.add('is-closed');
    aboutSlot.classList.add('is-closed');
    aboutDesktopIcon.hidden = false;
  } else {
    aboutDesktopIcon.hidden = wasIconHidden;
  }
  if (wasShaded) {
    aboutDialog.classList.add('window-shaded');
    aboutSlot.classList.add('is-shaded');
  }

  return height;
}

function measureExpandedAboutRect() {
  const wasClosed = aboutDialog.classList.contains('is-closed');
  const wasShaded = aboutDialog.classList.contains('window-shaded');

  aboutDialog.classList.remove('is-closed', 'window-shaded');
  aboutSlot.classList.remove('is-closed', 'is-shaded');
  aboutDialog.classList.add('is-zoom-hidden');

  const rect = getRect(aboutDialog);

  aboutDialog.classList.remove('is-zoom-hidden');
  if (wasClosed) {
    aboutDialog.classList.add('is-closed');
    aboutSlot.classList.add('is-closed');
  }
  if (wasShaded) {
    aboutDialog.classList.add('window-shaded');
    aboutSlot.classList.add('is-shaded');
  }

  return rect;
}

function runZoomAnimation(from, to, duration, onComplete) {
  if (!windowZoomRect || prefersReducedMotion()) {
    onComplete?.();
    return;
  }

  isWindowAnimating = true;
  windowZoomRect.hidden = false;
  windowZoomRect.style.left = `${from.left}px`;
  windowZoomRect.style.top = `${from.top}px`;
  windowZoomRect.style.width = `${from.width}px`;
  windowZoomRect.style.height = `${from.height}px`;

  const start = performance.now();

  function frame(now) {
    const progress = Math.min((now - start) / duration, 1);
    windowZoomRect.style.left = `${from.left + (to.left - from.left) * progress}px`;
    windowZoomRect.style.top = `${from.top + (to.top - from.top) * progress}px`;
    windowZoomRect.style.width = `${from.width + (to.width - from.width) * progress}px`;
    windowZoomRect.style.height = `${from.height + (to.height - from.height) * progress}px`;

    if (progress < 1) {
      requestAnimationFrame(frame);
      return;
    }

    windowZoomRect.hidden = true;
    isWindowAnimating = false;
    onComplete?.();
  }

  requestAnimationFrame(frame);
}

function storeExpandedAboutHeight() {
  if (!aboutDialog.classList.contains('is-closed') && !aboutDialog.classList.contains('window-shaded')) {
    expandedAboutHeight = aboutSlot.offsetHeight;
  }
}

function updateAboutShadeLayout() {
  if (aboutDialog.classList.contains('is-closed')) {
    return;
  }

  if (aboutDialog.classList.contains('window-shaded')) {
    if (!expandedAboutHeight) {
      expandedAboutHeight = aboutSlot.offsetHeight;
    }
    aboutSlot.classList.add('is-shaded');
    aboutSlot.style.minHeight = `${expandedAboutHeight}px`;
    aboutDesktopIcon.hidden = false;
  } else {
    aboutSlot.classList.remove('is-shaded');
    aboutSlot.style.minHeight = '';
    aboutDesktopIcon.hidden = true;
    storeExpandedAboutHeight();
  }
}

function applyOpenAboutState({ retainMinHeight = false } = {}) {
  aboutDialog.classList.remove('is-closed', 'window-shaded', 'is-zoom-hidden');
  aboutSlot.classList.remove('is-closed', 'is-shaded');
  if (!retainMinHeight) {
    aboutSlot.style.minHeight = '';
  }
  aboutDesktopIcon.hidden = true;
  if (!retainMinHeight) {
    storeExpandedAboutHeight();
  }
}

function applyCloseAboutState(slotHeight) {
  closeDesktopBrowser({ animate: false });
  closeGalleryViewer({ animate: false });
  closeQrCodeWindow({ animate: false });
  closeAllFeatureWindows();
  aboutDialog.classList.remove('window-shaded', 'is-zoom-hidden');
  aboutSlot.classList.remove('is-shaded');
  aboutDialog.classList.add('is-closed');
  aboutSlot.classList.add('is-closed');
  aboutSlot.style.minHeight = `${slotHeight}px`;
  aboutDesktopIcon.hidden = false;
}

function getCloseSlotHeight() {
  if (!aboutSlot.style.minHeight) {
    storeExpandedAboutHeight();
  }

  return parseInt(aboutSlot.style.minHeight, 10)
    || expandedAboutHeight
    || aboutSlot.offsetHeight;
}

function openAboutWindow() {
  if (isWindowAnimating) {
    return;
  }

  if (prefersReducedMotion()) {
    applyOpenAboutState();
    return;
  }

  const from = getAboutIconRect();
  aboutDialog.classList.add('is-zoom-hidden');
  applyOpenAboutState({ retainMinHeight: true });
  const to = getRect(aboutDialog);
  aboutDialog.classList.add('is-zoom-hidden');

  runZoomAnimation(from, to, ZOOM_OPEN_MS, () => {
    aboutDialog.classList.remove('is-zoom-hidden');
    aboutSlot.style.minHeight = '';
    storeExpandedAboutHeight();
  });
}

function closeAboutWindow() {
  if (isWindowAnimating) {
    return;
  }

  const slotHeight = getCloseSlotHeight();

  if (prefersReducedMotion()) {
    applyCloseAboutState(slotHeight);
    return;
  }

  const from = aboutDialog.classList.contains('window-shaded')
    ? getCollapsedAboutRect()
    : getRect(aboutDialog);
  const to = getAboutIconTargetRect(slotHeight);

  aboutDialog.classList.add('is-zoom-hidden');

  runZoomAnimation(from, to, ZOOM_CLOSE_MS, () => {
    applyCloseAboutState(slotHeight);
  });
}

function shadeAboutWindow() {
  if (isWindowAnimating) {
    return;
  }

  expandedAboutHeight = aboutSlot.offsetHeight;

  if (prefersReducedMotion()) {
    aboutDialog.classList.add('window-shaded');
    updateAboutShadeLayout();
    return;
  }

  const from = getRect(aboutDialog);
  const to = getCollapsedAboutRect();

  aboutDialog.classList.add('is-zoom-hidden');

  runZoomAnimation(from, to, ZOOM_SHADE_MS, () => {
    aboutDialog.classList.remove('is-zoom-hidden');
    aboutDialog.classList.add('window-shaded');
    updateAboutShadeLayout();
  });
}

function unshadeAboutWindow() {
  if (isWindowAnimating) {
    return;
  }

  if (prefersReducedMotion()) {
    aboutDialog.classList.remove('window-shaded');
    updateAboutShadeLayout();
    return;
  }

  const from = getCollapsedAboutRect();
  const to = measureExpandedAboutRect();

  aboutDialog.classList.add('is-zoom-hidden');

  runZoomAnimation(from, to, ZOOM_SHADE_MS, () => {
    aboutDialog.classList.remove('window-shaded', 'is-zoom-hidden');
    updateAboutShadeLayout();
    storeExpandedAboutHeight();
  });
}

function toggleWindowShade(windowElement) {
  if (!windowElement) {
    return;
  }

  if (windowElement === aboutDialog) {
    if (aboutDialog.classList.contains('is-closed')) {
      return;
    }

    if (aboutDialog.classList.contains('window-shaded')) {
      unshadeAboutWindow();
    } else {
      shadeAboutWindow();
    }
    return;
  }

  windowElement.classList.toggle('window-shaded');
}

document.querySelectorAll('.title-bar, .clock-title-bar').forEach((titleBar) => {
  const windowElement = titleBar.closest('.mac-dialog, .clock-widget');
  if (!windowElement) return;

  titleBar.title = 'Double-click for WindowShade';
  titleBar.addEventListener('dblclick', () => {
    if (performance.now() - lastTouchWindowShadeAt < 500) {
      return;
    }
    toggleWindowShade(windowElement);
  });
});

aboutCloseButton?.addEventListener('click', (event) => {
  event.stopPropagation();
  closeAboutWindow();
});

webBrowserCloseButton?.addEventListener('click', (event) => {
  event.stopPropagation();
  closeDesktopBrowser();
});

galleryViewerCloseButton?.addEventListener('click', (event) => {
  event.stopPropagation();
  closeGalleryViewer();
});

qrCodeCloseButton?.addEventListener('click', (event) => {
  event.stopPropagation();
  closeQrCodeWindow();
});

qrCodeButton?.addEventListener('click', () => {
  if (qrCodeDialog && !qrCodeDialog.classList.contains('is-closed')) {
    closeQrCodeWindow();
  } else {
    openQrCodeWindow(qrCodeButton);
  }
  qrCodeButton.blur();
});

recentUpdatesButton?.addEventListener('click', () => {
  if (recentUpdatesDialog?.classList.contains('is-closed')) {
    openRecentUpdatesWindow();
  } else {
    closeRecentUpdatesWindow();
  }
  recentUpdatesButton.blur();
});

recentUpdatesCloseButton?.addEventListener('click', (event) => {
  event.stopPropagation();
  closeRecentUpdatesWindow();
});

galleryPhotoButtons.forEach((button) => {
  button.addEventListener('click', () => {
    openGalleryViewer(button);
    button.blur();
  });
});

webBrowserOpenExternalButton?.addEventListener('click', () => {
  if (currentWebBrowserUrl) {
    window.location.href = currentWebBrowserUrl;
  }
});

document.addEventListener('site-language-change', () => {
  updateDesktopBrowserTitle();
  updateGalleryViewerPhoto();
  setRecentUpdatesOpenState(!recentUpdatesDialog?.classList.contains('is-closed'));
});

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href]');
  if (!link || !shouldOpenInDesktopBrowser(link, event)) {
    return;
  }

  event.preventDefault();
  openDesktopBrowser(link.href, titleFromLink(link.href, link), link);
});

aboutDesktopIcon?.addEventListener('click', () => {
  if (aboutDialog.classList.contains('is-closed')) {
    openAboutWindow();
  } else if (aboutDialog.classList.contains('window-shaded')) {
    unshadeAboutWindow();
  }
});

function bootAboutWindow() {
  expandedAboutHeight = measureExpandedAboutSlotHeight();
  aboutSlot.style.minHeight = `${expandedAboutHeight}px`;
  bottomRow?.classList.remove('is-boot-pending');

  if (prefersReducedMotion()) {
    openAboutWindow();
    return;
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        openAboutWindow();
      }, BOOT_ICON_PAUSE_MS);
    });
  });
}

if (recentUpdatesButton && recentUpdatesDialog) {
  secondaryWindowLaunchers.set(recentUpdatesDialog, recentUpdatesButton);
  setRecentUpdatesOpenState(!recentUpdatesDialog.classList.contains('is-closed'));
}

// System 7 Balloon Help. On by default, with a checkbox in Settings. Mouse only, since a balloon shows
// for whatever the pointer rests on, and only for things whose labels don't explain themselves, plus
// a few jokes. Seasonal modes (halloween.js, christmas.js and hatsumode.js, which run first) swap in their own balloon
// shape and things to say, which take priority over these.
const BALLOON_CITIES = { Tokyo: '東京', Tampa: 'タンパ' };
const balloonCity = (target) => target.closest('.clock-widget').querySelector('.clock-title').textContent.trim();
// [selector, English, Japanese]. Text can be a function of the element. The innermost match wins,
// and among selectors matching the same element, the first one listed.
const BALLOON_HELP = [
  ['.karui-desk .close-box', 'Close box. Puts the featured app away until you reload. Your notifications stay just as loud.', 'クローズボックス。再読み込みするまで注目のアプリをしまいます。あなたの通知はうるさいままです。'],
  ['.karui-desk-header', 'Karui, my iPhone app. It reads every notification on the device, lets the important ones through, keeps spam quiet, and saves messages people unsend.', '私のiPhoneアプリ、Karui。すべての通知を端末上で読み、大事なものだけを届け、スパムを静かにし、送信取り消しされたメッセージも残します。'],
  ['.karui-desk-notes', 'What’s new in the version on the App Store right now, straight from its release notes. Click it to read every word.', 'いまApp Storeに出ているバージョンの新機能。リリースノートそのままです。クリックすると全文が読めます。'],
  ['.karui-desk-learn-more', 'Opens Karui’s page: what it does, how it works, and the Mac app.', 'Karuiのページを開きます。できること、仕組み、Mac版のことはそちらに。'],
  ['.tokyo-night .close-box', 'Close box. Puts After Hours away until you reload. The screensaver still comes on when you leave this Mac alone.', 'クローズボックス。再読み込みするまでアフターアワーズをしまいます。放っておけば、スクリーンセーバーは今まで通り始まります。'],
  ['.tokyo-night .after-dark-module, .after-dark-module-option[data-module="tokyo-sky"]', 'Tokyo Sky. Leave this Mac alone for 45 seconds and Tokyo appears under its sky right now: day or night with the real sunrise and sunset, the moon in its real phase, and the weather as it is, rain, snow, fog, or thunderstorms included. The Skytree changes color every night, like the real one.', '東京の空。このMacを45秒放っておくと、いまの空の下の東京が現れます。実際の日の出・日の入りに合わせた昼と夜、本当の月齢の月、そして雨や雪、霧、雷まで、いまの天気そのまま。スカイツリーは本物と同じく、夜ごとに色が変わります。'],
  ['.tokyo-night .after-dark-setting:has([data-option="speed"])', 'How fast the clouds drift, how often stars fall, and how busy the offices are.', '雲の流れる速さ、流れ星の頻度、オフィスの忙しさ。'],
  ['.tokyo-night .after-dark-sleep', 'Starts the screensaver now. So does moving the pointer into the bottom-left corner of the screen.', '今すぐスクリーンセーバーを始めます。ポインタを画面の左下隅に動かしても始まります。'],
  ['.speak .close-box', 'Close box. Hangs up and puts the phone away until you reload.', 'クローズボックス。電話を切って、再読み込みするまでしまっておきます。'],
  ['.speak-phone', 'A desk phone for Justin’s site. Pick it up and ask about Justin, his apps, or Tokyo. The voice on the other end is an AI assistant, not Justin, and calls last two minutes.', 'このサイトのデスク電話。受話器を取って、ジャスティンのこと、アプリのこと、東京のことを聞いてみてください。電話に出るのはAIアシスタントで、本人ではありません。通話は2分までです。'],
  ['.speak-transcript', 'What’s been said on this call. Your voice isn’t recorded. ElevenLabs, who runs the call, keeps the text for 30 days so Justin can see what people ask.', 'この通話で話した内容。声は録音されません。通話を運営するElevenLabsが文字の記録を30日間保管し、ジャスティンがどんな質問があったか確認できます。'],
  ['.speak-text-call', 'No microphone, or somewhere quiet? Call and type instead. The desk types back.', 'マイクがない、または声を出せない場所なら、文字で電話できます。デスクも文字で答えます。'],
  ['.speak-attribution', 'The voice and the conversation run on ElevenLabs. The desk only knows what’s on this site.', '音声と会話は ElevenLabs で動いています。デスクが知っているのは、このサイトに載っていることだけです。'],
  ['.seismograph .close-box', 'Close box. Puts the seismograph away until you reload. The earthquakes keep going, but you don’t have to watch.', 'クローズボックス。再読み込みするまで地震計をしまいます。地震は続きますが、見なくて済みます。'],
  ['.seismograph-paper', 'A drum recorder for Japan. When an earthquake is reported, the pen shakes about as hard as it was felt. Most days it just hums along. Japan sits where four tectonic plates meet, so not for long.', '日本の地震計。地震が発表されると、揺れの強さに合わせてペンが振れます。ふだんは静かに記録しているだけ。でも日本は4つのプレートが出会う場所なので、それも長くは続きません。'],
  ['.seismograph-latest', 'Shindo is how hard the ground shook where people are, from 1 to 7. Magnitude is how much energy the quake let out. A deep quake can have a big magnitude and barely be felt.', '震度は人のいる場所でどれだけ揺れたか（1〜7）。マグニチュードは地震が出したエネルギーの大きさ。深い地震は、マグニチュードが大きくてもほとんど揺れないことがあります。'],
  ['.seismograph-list', 'Recent earthquakes in Japan, newest first, with the strongest Shindo felt. Click one to play it back.', '日本で最近起きた地震。新しい順で、観測された最大震度つき。クリックすると再生します。'],
  ['.seismograph-attribution', 'Earthquake reports from P2PQuake, which relays the Japan Meteorological Agency’s bulletins. Outlook: mostly stable, with a chance of aftershocks.', '地震情報は P2P地震情報 より。気象庁の発表を中継しています。見通し：おおむね安定、ところにより余震。'],
  ['.clock-widget .close-box', 'Close box. This one doesn’t work. Filed as FB1984. Status: Investigating.', 'クローズボックス。でも効きません。FB1984として報告済み。ステータス：調査中。'],
  ['button.close-box', 'Close box. To close this window, click here.', 'クローズボックス。このウインドウを閉じるには、ここをクリックします。'],
  ['.title-bar, .clock-title-bar', 'Title bar. Double-click to roll this window up into its title bar. Double-click again to roll it back down.', 'タイトルバー。ダブルクリックすると、ウインドウがタイトルバーだけに巻き上がります。もう一度ダブルクリックで元に戻ります。'],
  ['#stack-counter', 'Which card of this stack you’re on. HyperCard died in 2004. This stack never got the memo.', 'このスタックの何枚目のカードか。HyperCardは2004年に亡くなりましたが、このスタックはまだ知りません。'],
  ['.made-in-japan-badge', 'Made in Japan. Designed by me in Tokyo. Assembled in your browser.', '日本製。東京でデザインし、あなたのブラウザで組み立てています。'],
  ['.weather-attribution', 'Weather from Open-Meteo. Tonight: clear, with a chance of kernel panic.', '天気は Open-Meteo より。今夜の予報は晴れ、一時カーネルパニック。'],
  ['.stack-index-shortcut[data-stack-jump="0"]', 'Goes to the Index card, which lists every card in this stack.', '目次カードへ。このスタックのすべてのカードが並んでいます。'],
  ['#qr-code-button', 'Shows a QR code for this page, so it can follow you to your phone.', 'このページのQRコードを表示します。あなたのスマホまでついていきます。'],
  ['#recent-updates-button', 'Shows or hides my recent posts.', '最近の投稿を表示したり隠したりします。'],
  ['.stack-card-index h2', 'Pick a card. Any card. An AI would pick all of them and give you a summary.', 'カードを選んで。AIなら全部選んで要約するところです。'],
  ['.stack-visitor-counter', 'How many people have visited this page. Unlike your iCloud storage, there’s always room for one more.', 'このページを訪れた人の数。iCloudストレージと違って、あと一人分の空きはいつでもあります。'],
  ['[data-feature-window="recommendations-window"]', 'Opens a window where you can tell me your app ideas, Tokyo spots, and more.', 'アプリのアイデアや東京のおすすめなどを聞かせてもらうウインドウを開きます。'],
  ['[data-feature-window="wrapped-window"]', 'Opens my 2026 in Japan, counted from where I took photos.', '写真を撮った場所から数えた、2026年の日本での一年を開きます。'],
  ['.wrapped-stat[data-wrapped-list]', 'Lists them. Click again to put the list away.', '一覧を出します。もう一度クリックでしまいます。'],
  ['.wrapped-highlight', 'Zooms the map in on this. Click again to zoom back out.', '地図でここを拡大します。もう一度クリックで元に戻ります。'],
  ['.wrapped-segment', 'Switches the map between all of Japan and a close-up of Kantō.', '地図を全国と関東の拡大で切り替えます。'],
  ['[data-feature-window="mud-window"]', 'Opens a tiny text adventure set in Tokyo.', '東京が舞台の小さなテキストアドベンチャーを開きます。'],
  ['[data-feature-window="puzzle-window"]', 'Opens a sliding puzzle. Something waits for whoever solves it.', 'スライドパズルを開きます。解いた人を何かが待っています。'],
  ['#map-zoom-out', 'Zooms the map out.', '地図を縮小します。'],
  ['#map-zoom-in', 'Zooms the map in.', '地図を拡大します。'],
  ['.clock-row .clock-content', (target) => `The time and weather in ${balloonCity(target)} right now.`, (target) => `${BALLOON_CITIES[balloonCity(target)] || balloonCity(target)}の今の時刻と天気。`],
  ['[data-language-value="en"]', 'Shows this page in English.', 'このページを英語で表示します。'],
  ['[data-language-value="ja"]', 'Shows this page in Japanese.', 'このページを日本語で表示します。'],
  ['[data-clock-mode-value="analog"]', 'Shows the clocks with hands.', '時計を針で表示します。'],
  ['[data-clock-mode-value="digital"]', 'Shows the clocks as numbers.', '時計を数字で表示します。'],
  ['[data-weather-unit-value="metric"]', 'Shows temperatures in °C.', '気温を摂氏（°C）で表示します。'],
  ['[data-weather-unit-value="imperial"]', 'Shows temperatures in °F.', '気温を華氏（°F）で表示します。'],
  ['.balloon-help-toggle', 'Balloon Help: Apple’s AI assistant, 1991 edition. While this is checked, balloons explain whatever you point at. Real Macs hid things behind the Option key.', 'バルーンヘルプ：1991年版のAppleのAIアシスタント。チェックしている間、指したものをバルーンが説明します。本物のMacは、Optionキーの奥に何かを隠していました。'],
];
// Hold Option, the classic Mac way into hidden things, and every balloon turns blue and says this,
// after System 7's hidden "being held prisoner" message from its team, the Blue Meanies.
const BALLOON_PRISONER = [
  'Help! Help! We’re being held prisoner in a system software factory! (Still.)\n—The Blue Meanies',
  '助けて！助けて！システムソフトウェア工場に閉じ込められています！（今も）\n—ブルー・ミーニーズ',
];

// A rounded rectangle with a straight tail from its bottom edge (or its top, when it hangs below
// the thing it explains) to `tip`. Drawn with the tail on the left; `flip` mirrors it. Both shapes
// get a thick outline first and then their fills, which covers the outline where they overlap,
// so they read as one.
const classicBalloonShape = {
  // The tip sits 7px in from the balloon's left edge and 10px past its bottom edge.
  reach: { x: -7, y: 10 },
  svg(width, height, tip, below, flip) {
    const x = flip ? width - tip.x : tip.x;
    const edge = below ? 2 : height - 2;
    const tail = `M12 ${edge}L${x} ${tip.y}L25 ${edge}Z`;
    const body = `<rect width="${width}" height="${height}" rx="9"/>`;
    const shapes = `<path d="${tail}"/>${body}`;
    return `
      <g${flip ? ` transform="translate(${width} 0) scale(-1 1)"` : ''}>
        <g class="help-balloon-outline">${shapes}</g>
        <g class="help-balloon-fill">${shapes}</g>
      </g>`;
  },
};

const rootClasses = document.documentElement.classList;
const halloweenBalloons = rootClasses.contains('halloween') ? window.halloweenBalloonHelp : null;
const christmasBalloons = rootClasses.contains('christmas') ? window.christmasBalloonHelp : null;
const hatsumodeBalloons = rootClasses.contains('hatsumode') ? window.hatsumodeBalloonHelp : null;
const seasonalBalloons = halloweenBalloons || christmasBalloons || hatsumodeBalloons;
const balloonHelp = [...(seasonalBalloons?.help || []), ...BALLOON_HELP];
const balloonPrisoner = seasonalBalloons?.prisoner || BALLOON_PRISONER;
const balloonShape = seasonalBalloons?.shape || classicBalloonShape;
const balloonHelpCheckbox = document.getElementById('balloon-help-checkbox');
const balloon = document.createElement('div');
balloon.className = `help-balloon${halloweenBalloons ? ' is-ghost' : christmasBalloons ? ' is-christmas' : hatsumodeBalloons ? ' is-mochi' : ''}`;
balloon.setAttribute('aria-hidden', 'true');
balloon.hidden = true;
balloon.innerHTML = '<svg class="help-balloon-shape"></svg><span class="help-balloon-text"></span>';
document.body.append(balloon);
const balloonSvg = balloon.querySelector('svg');
const balloonText = balloon.querySelector('.help-balloon-text');
let balloonHelpEnabled = true;
let hoveredForBalloon = null;
let balloonHiddenTitle = null;
let balloonTimer;
let balloonPointerX = 0;
let optionKeyDown = false;
let shownBalloon = null;

try {
  balloonHelpEnabled = localStorage.getItem(BALLOON_HELP_STORAGE_KEY) !== 'off';
} catch {}
if (balloonHelpCheckbox) balloonHelpCheckbox.checked = balloonHelpEnabled;

function balloonHelpFor(element) {
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    const entry = balloonHelp.find(([selector]) => node.matches(selector));
    if (entry) return { target: node, entry };
  }
  return null;
}

// Point at the item's middle, or for wide things like title bars, at the pointer along it.
// The balloon floats above and to the right, and moves left or below when there's no room.
function showBalloon(found) {
  const { target, entry: [, en, ja] } = found;
  const [english, japanese] = optionKeyDown ? balloonPrisoner : [en, ja];
  const text = currentLanguage === 'ja' ? japanese : english;
  balloonText.textContent = typeof text === 'function' ? text(target) : text;
  balloon.classList.toggle('is-meanie', optionKeyDown);
  shownBalloon = found;
  balloon.style.paddingTop = '';
  balloon.style.paddingBottom = '';
  balloon.hidden = false;
  const fitted = balloonShape.fit?.(balloon);
  const rect = target.getBoundingClientRect();
  const width = balloon.offsetWidth;
  const height = balloon.offsetHeight;
  const margin = 6;
  const { reach } = balloonShape;
  const x = rect.width > 120
    ? Math.min(Math.max(balloonPointerX, rect.left + 8), rect.right - 8)
    : rect.left + rect.width / 2;
  const below = rect.top - reach.y - height < margin;
  const tipY = below ? rect.bottom - 3 : rect.top + 3;
  let left = x + reach.x;
  const flip = left + width > innerWidth - margin;
  if (flip) left = x - reach.x - width;
  left = Math.max(margin, left);
  const top = below ? tipY + reach.y : tipY - reach.y - height;
  balloon.style.left = `${left}px`;
  balloon.style.top = `${top}px`;
  balloonSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  balloonSvg.innerHTML = balloonShape.svg(width, height, { x: x - left, y: tipY - top }, below, flip, fitted);
  balloon.classList.toggle('is-below', below);
}

function hideBalloon() {
  clearTimeout(balloonTimer);
  balloon.hidden = true;
  shownBalloon = null;
  if (balloonHiddenTitle) {
    balloonHiddenTitle.element.title = balloonHiddenTitle.title;
    balloonHiddenTitle = null;
  }
  hoveredForBalloon = null;
}

balloonHelpCheckbox?.addEventListener('change', () => {
  balloonHelpEnabled = balloonHelpCheckbox.checked;
  try {
    localStorage.setItem(BALLOON_HELP_STORAGE_KEY, balloonHelpEnabled ? 'on' : 'off');
  } catch {}
  if (!balloonHelpEnabled) hideBalloon();
});

document.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  balloonPointerX = event.clientX;
  optionKeyDown = event.altKey;
  const showable = balloonHelpEnabled
    && !document.documentElement.classList.contains('sad-mac-boot')
    && !document.documentElement.classList.contains('christmas-boot')
    && !document.documentElement.classList.contains('hatsumode-boot');
  const found = showable ? balloonHelpFor(event.target) : null;
  if (found?.target === hoveredForBalloon) return;
  hideBalloon();
  if (!found) return;
  hoveredForBalloon = found.target;
  // The balloon says it instead of the browser's own tooltip.
  if (hoveredForBalloon.title) {
    balloonHiddenTitle = { element: hoveredForBalloon, title: hoveredForBalloon.title };
    hoveredForBalloon.removeAttribute('title');
  }
  balloonTimer = setTimeout(() => showBalloon(found), 300);
});
// Clicking often moves or changes things, so the balloon comes back once the pointer moves again.
document.addEventListener('pointerdown', hideBalloon);
document.addEventListener('pointerout', (event) => {
  if (!event.relatedTarget) hideBalloon();
});
window.addEventListener('scroll', hideBalloon, { capture: true, passive: true });
window.addEventListener('resize', hideBalloon);
window.addEventListener('blur', hideBalloon);
// Pressing or letting go of Option changes what the balloon already showing says.
['keydown', 'keyup'].forEach((type) => {
  window.addEventListener(type, (event) => {
    if (event.key !== 'Alt' || optionKeyDown === (type === 'keydown')) return;
    optionKeyDown = type === 'keydown';
    if (shownBalloon) showBalloon(shownBalloon);
  });
});

// Keeps .desktop at least as tall as the left and right desk-accessory stacks on wide screens,
// where those widgets use negative bottom margins so they don't push the center column down.
function setupDesktopSideHeight() {
  const desktop = document.querySelector('.desktop');
  if (!desktop || !bottomRow) return;

  const clocks = bottomRow.querySelector('.clock-row');
  const settings = document.getElementById('appearance-panel');

  function sync() {
    let leftBottom = clocks ? 36 + clocks.offsetHeight : 0;
    ['#speak', '.left-accessory', '#karui-desk'].forEach((selector) => {
      const el = bottomRow.querySelector(selector);
      if (el && el.offsetHeight > 0) leftBottom += 12 + el.offsetHeight;
    });

    let rightBottom = settings ? 36 + settings.offsetHeight : 0;
    bottomRow.querySelectorAll('.desk-accessory:not(.left-accessory)').forEach((el) => {
      if (el.offsetHeight > 0) rightBottom += 12 + el.offsetHeight;
    });

    const tallest = Math.max(leftBottom, rightBottom);
    desktop.style.setProperty('--desktop-side-height', tallest > 0 ? `${tallest}px` : '0px');
  }

  const observer = new ResizeObserver(sync);
  const observeChildren = () => {
    [...bottomRow.children].forEach((child) => observer.observe(child));
    sync();
  };
  observeChildren();
  new MutationObserver(observeChildren).observe(bottomRow, { childList: true });
  document.addEventListener('desk-layout', sync);
  document.addEventListener('left-accessory-layout', sync);
}

const savedLanguage = localStorage.getItem('site-language');
const preferredLanguage = navigator.languages?.[0] || navigator.language || 'en';
const initialLanguage = savedLanguage || (preferredLanguage.toLowerCase().startsWith('ja') ? 'ja' : 'en');
shufflePuzzle();
setLanguage(initialLanguage);
updateStackCard();
setClockMode(getSavedClockMode());
setWeatherUnit(getSavedWeatherUnit());
window.addEventListener('resize', setMapTransform);
setMapTransform();
prepareMapSvg();
setupDesktopSideHeight();
bootAboutWindow();
updateClocks();
fetchWeather();
fetchVisitorCount();
bindFeedScrollFade(xFeedElement);
fetchXSnapshot();
fetchGuestbook();
fetchGuestbookSignatures();
fetchTokyoRecommendations();
setInterval(updateClocks, 1000);
setInterval(fetchWeather, 30 * 60 * 1000);
