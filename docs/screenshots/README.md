# Screenshots

Screenshots of the staff app and the public website, taken from the sample data. They are the originals for the in-app help and the product website.

- `desktop/` 1600 x 1000 PNG (captured at 1440 x 900, double resolution, then scaled).
- `phone/` 780 x 1688 PNG (a 390 x 844 phone at double resolution).

Object screens use **OBJ-000015** (Model spaceship, heart of gold) and stocktake screens use **ST-000001**.

## Where they are used

- **In-app help:** `npm run screenshots:sync` (in `app/collection-mgr`) copies every screenshot to `app/collection-mgr/static/admin/help-images/` as WebP. A help topic shows one with `![Alt text](screen:name)`. The help check fails if a topic shows a missing screenshot, or a screenshot is not shown by any topic.
- **Product website:** the same command copies the ones listed in `PRODUCT_SITE` in `app/collection-mgr/scripts/sync-screenshots.ts` to `app/product-site/public/screens/`. The carousels list them in `app/product-site/src/data/screens.ts`.

The product website also keeps a few older images that need data or states the sample data does not have: `loan-out`, `phone-loan`, `phone-stocktake` (scanning), `phone-offline` and `phone-synced`.

## Taking new screenshots

1. Run the app with the sample data (see [development.md](../development.md)) and publish the website.
2. Sign in as a sample user, not a real person, so no personal details appear. Add one in Settings, Users with an address you can read.
3. Capture:

   ```sh
   cd docs/screenshots
   npm i --no-save playwright-core
   BASE=https://192.168.68.100 node capture.mjs sample.user@example.org
   ```

   Type the emailed sign in code when asked. Add a name as the second argument to take one screenshot only, for example `object-record`.
4. Run `npm run screenshots:sync` in `app/collection-mgr`. It also scales the new desktop shots from 2880 x 1800 to 1600 x 1000. Check the help and the product website, and commit.
