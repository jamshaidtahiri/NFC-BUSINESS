# TapDukaan business page

The page where TapDukaan is run: next steps, shops, stands and print files, stock, invoices, money, decisions, notes and the business plan. It isn't a shop. Nobody buys or pays for anything here; an invoice is a record to print or save as a PDF.

**Open it:** the GitHub Pages address of this repository. Anyone who has it can read everything on the page. There is no password. Saving needs a GitHub key.

**Change something:** press an **Add** button, or tap a name to change it. In the business plan, press **Edit plan** and tap any words. The first save on each device asks for a GitHub key and links to the page that makes one.

**Where things are**

- `main` branch: the page itself. Nothing about the business is in here, apart from the shop pages below.
- `s/` folder: one small public page for each shop, which its tag and QR code open. They are made on the **Tap pages** page and hold only what the shop's customers should see. `s/sample-cafe` is a made-up shop.
- `setup/offers.sql`: the database for discount offers, for Supabase. Customers' names and numbers live only there, never in this repository.
- `data` branch, `data/plan.json`: everything you write. Anyone can read it here too.
- `data` branch, `data/files/`: attached files. The page opens them; the keys it needs are in `plan.json`.
- `check.html`: checks whether a phone or computer can run the page.

**The new site** is in `app/`. It opens a demo with made-up shops and prices. With a private sign-in (Supabase, set up by `app/database.sql`) it holds the real business; nothing about the business is in this repository. `app/config.js` may hold the database's address and publishable key, which are public by design. Never put a secret key there.

**Good to know**

- Every save stays in the history of the `data` branch, also after something is deleted on the page.
- Never save a GitHub key or a customer's details on the page.
- Now and then, download a backup under Settings. It doesn't include attached files.
- When two people save at the same time, their changes are joined. If they changed the same words, the page asks which to keep.
- To add a box to a form, add a line to `fields` in `assets/hub.js`.
- Fonts: Baloo 2, Rubik, Marhey and Hanken Grotesk, under the SIL Open Font License 1.1 (see `assets/fonts/OFL.txt`).
