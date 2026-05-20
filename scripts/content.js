const locationCache = new Map();
const flagCache = new Map();
const processedTweets = new WeakSet();
const requestQueue = [];
let isProcessingQueue = false;
let lastRequestTime = 0;
let rateLimitResetTime = 0;
const MIN_INTERVAL = 500;

async function loadFlags() {
    try {
        const res = await fetch('https://restcountries.com/v3.1/all?fields=name,flag');
        const countries = await res.json();
        countries.forEach(c => flagCache.set(c.name.common.toLowerCase(), c.flag));
    } catch (_) {}
}

function getFlag(location) {
    if (!location) return '';
    const loc = location.toLowerCase();
    if (flagCache.has(loc)) return flagCache.get(loc);
    for (const [name, flag] of flagCache) {
        if (loc.includes(name) || name.includes(loc)) return flag;
    }
    return '';
}

function injectPageScript() {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('scripts/pageScript.js');
    (document.head || document.documentElement).appendChild(script);

    window.addEventListener('message', (event) => {
        if (event.source !== window) return;
        if (event.data?.type === '__rateLimitInfo') {
            rateLimitResetTime = event.data.resetTime;
        }
    });
}

function makeLocationRequest(screenName) {
    return new Promise((resolve) => {
        const requestId = Date.now() + Math.random();

        const handler = (event) => {
            if (event.source !== window) return;
            if (event.data?.type === '__locationResponse' &&
                event.data.screenName === screenName &&
                event.data.requestId === requestId) {
                window.removeEventListener('message', handler);
                resolve(event.data.location || null);
            }
        };

        window.addEventListener('message', handler);
        window.postMessage({ type: '__fetchLocation', screenName, requestId }, '*');

        setTimeout(() => {
            window.removeEventListener('message', handler);
            resolve(null);
        }, 10000);
    });
}

async function processQueue() {
    if (isProcessingQueue || requestQueue.length === 0) return;

    const now = Math.floor(Date.now() / 1000);
    if (rateLimitResetTime > now) {
        setTimeout(processQueue, (rateLimitResetTime - now) * 1000);
        return;
    }

    isProcessingQueue = true;

    while (requestQueue.length > 0) {
        const elapsed = Date.now() - lastRequestTime;
        if (elapsed < MIN_INTERVAL) {
            await new Promise(r => setTimeout(r, MIN_INTERVAL - elapsed));
        }
        const { screenName, resolve } = requestQueue.shift();
        lastRequestTime = Date.now();
        const location = await makeLocationRequest(screenName);
        locationCache.set(screenName, location);
        resolve(location);
    }

    isProcessingQueue = false;
}

function getLocation(screenName) {
    if (locationCache.has(screenName)) return Promise.resolve(locationCache.get(screenName));
    return new Promise((resolve) => {
        requestQueue.push({ screenName, resolve });
        processQueue();
    });
}

function getScreenName(tweetEl) {
    const nameBlock = tweetEl.querySelector('[data-testid="User-Name"]');
    if (!nameBlock) return null;

    const IGNORE = new Set(['home', 'explore', 'notifications', 'messages', 'settings', 'i', 'search', 'bookmarks', 'lists', 'communities']);

    for (const a of nameBlock.querySelectorAll('a[href^="/"]')) {
        const m = a.getAttribute('href').match(/^\/([^/?#]+)$/);
        if (m && !IGNORE.has(m[1])) return m[1].toLowerCase();
    }
    return null;
}

function addBadge(tweetEl, location, flag) {
    if (tweetEl.querySelector('.tr-badge')) return;
    const nameBlock = tweetEl.querySelector('[data-testid="User-Name"]');
    if (!nameBlock) return;
    const badge = document.createElement('span');
    badge.className = 'tr-badge';
    badge.textContent = `${flag} ${location}`;
    nameBlock.appendChild(badge);
}

async function shouldHide(location) {
    return new Promise((resolve) => {
        chrome.storage.sync.get(['blocklist'], (result) => {
            const blocklist = result.blocklist || [];
            const loc = location.toLowerCase();
            resolve(blocklist.some(term => loc.includes(term.toLowerCase())));
        });
    });
}

async function processTweet(tweetEl) {
    if (processedTweets.has(tweetEl)) return;
    processedTweets.add(tweetEl);

    const screenName = getScreenName(tweetEl);
    if (!screenName) return;

    const location = await getLocation(screenName);
    if (!location) return;

    const flag = getFlag(location);
    const blocked = await shouldHide(location);

    if (blocked) {
        tweetEl.style.display = 'none';
    } else {
        addBadge(tweetEl, location, flag);
    }
}

const observer = new MutationObserver((mutations) => {
    for (const { addedNodes } of mutations) {
        for (const node of addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches?.('[data-testid="tweet"]')) processTweet(node);
            node.querySelectorAll?.('[data-testid="tweet"]').forEach(processTweet);
        }
    }
});

async function init() {
    await loadFlags();
    injectPageScript();

    setTimeout(() => {
        document.querySelectorAll('[data-testid="tweet"]').forEach(processTweet);
    }, 2000);

    observer.observe(document.documentElement, { childList: true, subtree: true });

    let lastUrl = location.href;
    new MutationObserver(() => {
        if (location.href !== lastUrl) {
            lastUrl = location.href;
            setTimeout(() => {
                document.querySelectorAll('[data-testid="tweet"]').forEach(processTweet);
            }, 2000);
        }
    }).observe(document, { subtree: true, childList: true });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}