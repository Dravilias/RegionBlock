# Region Block

A browser extension that shows the verified "Account based in" location on tweets and lets you hide tweets from specific countries.

## How it works

Twitter/X exposes a verified country for each account based on IP and phone number — not the self-reported location field. This extension reads that data and displays it as a badge next to tweet author names. Accounts from countries on your blocklist are automatically hidden.

## Features

- Shows verified country + flag badge on every tweet
- Blocklist to automatically hide tweets from selected countries
- Country dropdown powered by the REST Countries API
- Caches location data to avoid repeated API calls
- Handles rate limiting gracefully

## Installation

1. Clone or download this repo
2. Open `helium://extensions`, `chrome://extensions`, or `brave://extensions`
3. Enable **Developer Mode**
4. Click **Load Unpacked** and select the project folder

## Usage

Click the extension icon to open the popup. Select a country from the dropdown and click **Add to blocklist**. Tweets from that country will be hidden automatically. Click **×** next to a country to remove it from the list.

## Notes

- You must be logged into Twitter/X for the extension to work
- Location data is determined by Twitter, not self-reported
- Accounts using a VPN may show an inaccurate location
- Uses Twitter's internal `AboutAccountQuery` GraphQL endpoint

## Stack

- Vanilla JS, no frameworks
- REST Countries API for country list and flag emojis
- `chrome.storage.sync` for persistent blocklist