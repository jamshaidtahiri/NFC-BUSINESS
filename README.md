# TapDukaan business page

The page where TapDukaan is run: next steps, shops, stands and print files, stock, invoices, money, decisions, notes and the business plan. It isn't a shop. Nobody buys or pays for anything here; an invoice is a record to print or save as a PDF.

**Open it:** the GitHub Pages address of this repository. If it is locked, it asks for the password first. **Settings** has both **Open to everyone** and **Lock it with a password**.

**Change something:** press an **Add** button, or tap a name to change it. In the business plan, press **Edit plan** and tap any words. The first save on each device asks for a GitHub key and links to the page that makes one.

**Where things are**

- `main` branch: the page itself. Nothing about the business is in here, apart from the shop pages below.
- `s/` folder: one small public page for each shop, which its tag and QR code open. They are made on the **Tap pages** page and hold only what the shop's customers should see. `s/sample-cafe` is a made-up shop.
- `setup/offers.sql`: the database for discount offers, for Supabase. Customers' names and numbers live only there, never in this repository.
- `data` branch, `data/plan.json`: everything you write. When it's open to everyone, anyone can read it here too. When it's locked, it can't be read without the password (AES-256-GCM, with a key made from the password by PBKDF2-SHA-256, 700,000 rounds).
- `data` branch, `data/files/`: attached files, each one locked with its own key. The keys are in `plan.json`, so when that is open, the files are too.
- `check.html`: checks whether a phone or computer can run the page.

**Good to know**

- Earlier versions stay in the history of the `data` branch, readable if they were saved while the page was open.
- Nobody can reset the password. Now and then, download a backup under Settings and keep it private, because a backup isn't locked. It doesn't include attached files.
- Unless the page is meant to be open to everyone, never put a backup or an unlocked file in this repository. Everything saved here stays in its history.
- When two people save at the same time, their changes are joined. If they changed the same words, the page asks which to keep.
- To add a box to a form, add a line to `fields` in `assets/hub.js`.
- Fonts: Baloo 2, Rubik, Marhey and Hanken Grotesk, under the SIL Open Font License 1.1 (see `assets/fonts/OFL.txt`).
