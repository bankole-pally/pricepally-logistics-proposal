# Pricepally Logistics proposal

The proposal for Pricepally Logistics order tracking, its business, product and technical breakdowns, and a review tool to read and review them.

**Online** (the GitHub Pages site for this repository):
- Review tool: https://pricepally.github.io/pricepally-logistics-proposal/
- Vision demo: https://pricepally.github.io/pricepally-logistics-proposal/vision/

| Document | For | Owner |
|---|---|---|
| [pricepally-logistics-proposal.md](pricepally-logistics-proposal.md) | Everyone: the full proposal | — |
| [BUSINESS.md](BUSINESS.md) | The business case and decisions requested | Company Lead (sponsor) |
| [PRODUCT.md](PRODUCT.md) | Users, features, journeys, requirements, milestones | Product Lead |
| [TECHNICAL.md](TECHNICAL.md) | Architecture, settings, security, ADRs | Tech Lead, Tech Team Lead |
| [docs/](docs/) | Working specs (FEATURES, PRD, ROADMAP, TECHNICAL), the source of truth after approval | As above |

`vision/` is a clickable demo of the finished product. Entering an order number opens a simulation of one delivery morning, viewable as the customer, driver, support, operations or admin; the chapters that follow cover each role (tracking page, driver, support, operations, admin, partners, architecture). `docs/templates/` keeps the original project templates, with their placeholders, for reference; it isn't published, and neither is `index.pre-lab.html`.

## How to review
1. Open the site and type your name at the top.
2. Open a document. **Read** shows it rendered; **Review** goes through it item by item, open decisions first. Keys `1` `2` `3` decide, the arrow keys move. Progress is saved in your browser.
3. Open **Export** and press **Submit as pull request** for each document you reviewed. GitHub opens a new file in `docs/reviews/`. Choose *Create a new branch… and start a pull request* (or *Propose changes* if you don't have write access), then **Propose changes** → **Create pull request**. For long reviews the text is copied to your clipboard; paste it into the file first.
4. No GitHub account? Press **Download** and send the file to the Product Lead, who submits it for you.

When a review is merged, the site rebuilds. Items accepted in it are carried forward, so the next review only shows what changed.

Comments on specific lines are welcome too: open a pull request that edits the document directly, or comment on another reviewer's pull request.

## Working locally
- Open `index.html` straight from disk; no server needed.
- After editing any document, run `node build-bundle.mjs` (or `node build-bundle.mjs --watch`) and press ↻ Reload in the tool.
- `node scripts/check-reviews.mjs` checks the files in `docs/reviews/`. CI runs it on every pull request.

## Publishing
`.github/workflows/pages.yml` builds `docs-bundle.js` and deploys the site on every push to `main`. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Everything published here is readable by anyone with the link (see the visibility note in the repository settings before making it public).
