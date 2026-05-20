(function() {
    let twitterHeaders = null;
    let headersReady = false;

    function captureHeaders(headers) {
        if (!headers) return;
        const headerObj = {};
        if (headers instanceof Headers) {
            headers.forEach((value, key) => { headerObj[key] = value; });
        } else if (headers instanceof Object) {
            for (const [key, value] of Object.entries(headers)) {
                headerObj[key] = value;
            }
        }
        twitterHeaders = headerObj;
        headersReady = true;
    }

    const originalFetch = window.fetch;
    window.fetch = function(...args) {
        const url = args[0];
        const options = args[1] || {};
        if (typeof url === 'string' && url.includes('x.com/i/api/graphql')) {
            if (options.headers) captureHeaders(options.headers);
        }
        return originalFetch.apply(this, args);
    };

    const originalXHROpen = XMLHttpRequest.prototype.open;
    const originalXHRSend = XMLHttpRequest.prototype.send;
    const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;

    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        this._url = url;
        return originalXHROpen.apply(this, [method, url, ...rest]);
    };

    XMLHttpRequest.prototype.setRequestHeader = function(header, value) {
        if (!this._headers) this._headers = {};
        this._headers[header] = value;
        return originalSetRequestHeader.apply(this, [header, value]);
    };

    XMLHttpRequest.prototype.send = function(...args) {
        if (this._url && this._url.includes('x.com/i/api/graphql')) {
            const headers = {};
            if (this._headers) Object.assign(headers, this._headers);
            captureHeaders(headers);
        }
        return originalXHRSend.apply(this, args);
    };

    setTimeout(() => {
        if (!headersReady) {
            twitterHeaders = { 'Accept': 'application/json', 'Content-Type': 'application/json' };
            headersReady = true;
        }
    }, 3000);

    window.addEventListener('message', async function(event) {
        if (!event.data || event.data.type !== '__fetchLocation') return;

        const { screenName, requestId } = event.data;

        if (!headersReady) {
            let waitCount = 0;
            while (!headersReady && waitCount < 30) {
                await new Promise(r => setTimeout(r, 100));
                waitCount++;
            }
        }

        try {
            const variables = JSON.stringify({ screenName });
            const url = `https://x.com/i/api/graphql/XRqGa7EeokUU5kppkh13EA/AboutAccountQuery?variables=${encodeURIComponent(variables)}`;

            const headers = twitterHeaders || { 'Accept': 'application/json', 'Content-Type': 'application/json' };

            const response = await fetch(url, {
                method: 'GET',
                credentials: 'include',
                headers: headers,
                referrer: window.location.href,
                referrerPolicy: 'origin-when-cross-origin'
            });

            let location = null;
            if (response.ok) {
                const data = await response.json();
                location = data?.data?.user_result_by_screen_name?.result?.about_profile?.account_based_in || null;
            } else if (response.status === 429) {
                const resetTime = response.headers.get('x-rate-limit-reset');
                if (resetTime) {
                    window.postMessage({
                        type: '__rateLimitInfo',
                        resetTime: parseInt(resetTime),
                        waitTime: Math.max(0, parseInt(resetTime) * 1000 - Date.now())
                    }, '*');
                }
            }

            window.postMessage({
                type: '__locationResponse',
                screenName,
                location,
                requestId,
                isRateLimited: response.status === 429
            }, '*');
        } catch (_) {
            window.postMessage({ type: '__locationResponse', screenName, location: null, requestId }, '*');
        }
    });
})();