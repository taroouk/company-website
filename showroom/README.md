# Techno Showroom

Multi-branch showroom sales and reception system. Separate from the company
website at the repository root: it has its own packages, checks and deployment.

## Run locally

```bash
npm install
npm run dev
```

Open <http://localhost:5180>. The first run creates a local PostgreSQL database
in `.data/` (nothing to install) and fills it with one dealership, three
branches and a user for each role, and prints their emails and password once.
Set `DEV_PASSWORD` (10 characters or more) to choose it yourself.

Showroom screens open <http://localhost:5180/screen> and are paired with a code
from the Screens page.
"Content" on that page sets each screen's sections, welcome message and ticker;
screens pick changes up within 15 seconds.

The screen's four sections:

- **Cars**: available cars grouped by trim and condition, from the inventory.
- **Finance**: instalments on a reducing balance, using each plan's yearly rate
  from the "Offers and finance" page. A plan without a rate shows no instalment.
- **Reception**: registers the customer and gives them to the available
  salesperson of that branch who has waited longest. Staff follow up on the
  "Customers" page: admins see all, reception its branch, sales their own.
- **Offers**: the offer and plans from the "Offers and finance" page. Until an
  admin saves it, screens show samples from `apps/web/src/lib/demoContent.ts`.

Anything made up is labelled as sample data on the screen.

## Accounts

- **A showroom signs up** at `/signup`. It cannot sign in until Techno approves it.
- **Techno** (its own admin account) has: an overview, every showroom
  (approve, add, edit, suspend, reset a password), website messages and content,
  and its staff. It sees counts, never a showroom's customers.
  Techno's "Employee" role does the daily work (overview, approving and adding
  showrooms, website messages) but cannot suspend a showroom, reset a password,
  change the website or manage Techno's staff.
- **An owner** finds a getting-started list and their logo under "My showroom",
  and can add up to 500 cars at once from a CSV sheet on the inventory page.

There is no email password reset yet; Techno resets it from the dashboard.

## Company website

Techno has its own account (`dealerships.is_platform`), whose admins see only
the website's pages: contact messages, message delivery, and texts and images.
Dealership accounts are refused all of them. The website reads
`GET /api/v1/website` and posts to `POST /api/v1/website/messages`; the
dashboard reads what is editable from the website's `/content-fields.json`.

- `WEBSITE_URL` is the website's address (default locally:
  <http://localhost:3100>), and the website's `NEXT_PUBLIC_DASHBOARD_API` is
  this API's address.
- New messages are emailed only when `SMTP_URL` and `MAIL_FROM` are set.
- `npm start` creates no accounts. For a new deployment, run
  `create-admin` (see [docs/deployment.md](docs/deployment.md)).

The first start also adds 154 sample cars (148 in stock, 6 sold), all with VINs
starting with `TEST`, from `apps/api/scripts/sampleInventory.ts`. It does nothing
once the catalogue holds any model.

To open it from a phone or tablet on the same Wi-Fi, run `npm run dev:lan`
instead and use the "Network" address it prints. Everyone on that network can
then reach the sign-in page over plain HTTP, so use it on trusted networks only.

Hosting it: [docs/deployment.md](docs/deployment.md).

## Layout

| Path              | Contents                                  |
| ----------------- | ----------------------------------------- |
| `apps/api`        | Express API; SQL migrations in `db/`      |
| `apps/web`        | React app: staff dashboard and screens    |
| `packages/shared` | Validation schemas and types used by both |

## Checks

`npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check`,
`npm run build`. Tests start their own temporary PostgreSQL server.

## Rules worth knowing

- Every query is limited to the caller's dealership. Composite foreign keys
  also stop a user or screen from pointing at another dealership's branch.
- Role and active state are read on every request, so deactivating someone
  takes effect immediately.
- Applied migrations are never edited; add a new numbered file.
