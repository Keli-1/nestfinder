# NestFinder — Real-estate listings

![Screenshot](docs/screenshot.webp)

Homes for rent and sale with search filters, saved homes and viewing requests that go straight to the listing agent.

**Live demo:** https://keli-nestfinder.onrender.com *(free hosting: the first visit after a quiet spell can take up to a minute to wake up, and demo data resets then)*

## Features
- Search by location, type, price, bedrooms; sort by price or popularity
- Photo galleries, amenities, similar homes
- Save favourites; send viewing requests with a preferred date
- Agent dashboard: publish listings with photos, track views and enquiries

## Demo accounts
Password for all: `password` (there are one-click buttons on the login page)

| Role | Email |
|------|-------|
| House hunter | user@nestfinder.test |
| Agent | agent@nestfinder.test |

## Tech
- **Back end:** Node.js 22 with zero npm dependencies: a custom HTTP router, built-in `node:sqlite` database, scrypt password hashing, HMAC-signed tokens, role and ownership checks on every route
- **Front end:** vanilla JavaScript single-page app with hash routing and escaped HTML templates

## Run locally
```bash
node server.js          # http://localhost:3002
```
Requires Node.js 22.5+. The database (`data/app.db`) is created and filled with demo data on first start.

## Credits
Original code by [Ernest Kekeli Wemegah](https://keli-1.github.io), inspired by the features of real-estate projects. Photos from [Unsplash](https://unsplash.com).
