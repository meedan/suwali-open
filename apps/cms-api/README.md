# Suwali: CMS/API Service

This is the CMS/API service for the Suwali platform. It provides APIs for registration, login, content management of knowledge hubs, and handling conversations.

## Running locally for development

### 1. Copy environment variables

```bash
cp .env.sample .env
```

### 2. Set the credentials file for the Google service account

To use the Google Drive Folder source ingestor, you must have a `config/credentials.json` file for a Google service account. Either:
- Create `config/credentials.json` file manually, or
- Add it to `$GOOGLE_DRIVE_CREDENTIALS_JSON` environment variable (which will create the file automatically when Sidekiq starts).

### 3. Set the Google credentials for the Google Drive data source wizard

The wizard signs the user in with Google and lets them pick the documents to add, then creates a folder in their Drive and shares it with the service account above. It needs a Google OAuth client and a Google Picker key, which are read from `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_PICKER_API_KEY` and `GOOGLE_PICKER_APP_ID`. Add them to `.env`.

These values are exposed to the browser by `/api/about` on purpose: the Google Picker runs client-side. They grant no access on their own: the OAuth client only works from our authorized origins, and the Picker key is restricted to the Google Picker API. Do not add an HTTP referrer ("Websites") restriction to the key — Firefox does not reliably send a referrer for the Picker request, and the Picker then fails with "The API developer key is invalid". When these values are missing, the wizard tells the user that Google Drive is not available, and no Google Drive data source can be created.

### 4. Build and run with Docker Compose

```bash
docker compose -f docker-compose-development.yml up --build
```

#### Run tests while developing

```bash
$ docker compose -f docker-compose-development.yml exec -e RAILS_ENV=test cms-api bundle exec rspec
```

### 5. Health Endpoint: make sure everything is running smoothly
```bash
$ curl http://localhost:3000/health # Main application
{"status":"ok"}
$ curl http://localhost:9393/health # Sidekiq - healthcheck not available outside the Docker network
{"status":"ok"}
```

### Public URL for webhooks

Messaging integrations like Telegram, WhatsApp and SMS call the CMS API from the internet, so port 3000 must be reachable at a public HTTPS URL.

1. Expose port 3000 with a tunnel, such as `cloudflared tunnel --url http://localhost:3000` or ngrok.
2. Set `CMS_API_EXTERNAL_URL` to the tunnel's URL in `.env`, then recreate the container. Stop the stack and start it again. `make restart` does not reload `.env`.

### 6. Seeding data
The seeds are there to help development; they aren't meant as an accurate demo. Creating everything through the
Knowledge Service proved too slow, and its answers vary from run to run, so the seeds create only data that doesn't
depend on it: organizations, hubs, members, sources and notes. End-user conversations and the bot's answers in them
come from a masked snapshot of real conversations instead (see "Adding end-user conversations" below); the few
answers seeded directly are short fixed text about the preloaded FAQ. Documents aren't committed either: each source
fetches them from its live feed or site when the seeds create it, and every 30 minutes after that while it's active,
so seeding needs network access. That keeps the repository free of bulk content.

`rails db:seed` creates a hub for each directory in [db/seeds/data](db/seeds/data) that has a `hub.yml`, from
one YAML file per entity, and prints every seeded login. Every password is `xyz123@@`. To add a hub, add a
directory with at least `organization.yml`, `hub.yml` and `users.yml`; no code change is needed.

| Directory | Admin login | Plan | What it covers |
| --- | --- | --- | --- |
| `vazio_hub` | `francis@example.org` | free, in trial | Empty state: one admin and only the document every new hub gets |
| `expired_trial_hub` | `expired-trial-admin@example.org` | free, trial ended 7 days ago | Expired trial: creating content is blocked. Shows what members left behind during the trial: the preloaded FAQ, a question each answered from it, notebooks and notes, but no messaging channel. Editor: `expired-trial-editor@example.org` |
| `struggling_cso_hub` | `struggling-cso-admin@example.org` | subsidized | Trouble getting started: a feed source that never syncs (its address can't resolve) beside the preloaded FAQ, a WhatsApp number stuck in setup (display name and a template rejected, business verification and templates in review), an invitation never accepted and one expired. Editor: `struggling-cso-editor@example.org` |
| `canceled_hub` | `canceled-admin@example.org` | free, canceled from standard 38 days ago | Churned while still around: signed up 420 days ago, paid for standard from the end of its trial, then canceled, which started a fresh trial that has since ended. Creating content is blocked, and what it left behind stays: product blog posts from a paused feed source, the preloaded FAQ, questions answered over the paid months, notebooks and notes, and both plan changes in the platform admin's activity timeline. Editor: `canceled-editor@example.org` |
| `deleted_hub` | None; deleted | free when deleted, canceled from standard | Churned and gone: signed up 300 days ago, paid for standard, canceled, and was deleted once the fresh trial it got had lapsed past the grace period. It exists only in the audit log, so it shows on the platform admin's Churned hubs page and in its deleted-hub details, with the plan changes, a feed source and its members in the activity timeline. Its admin was deleted with it; its editor, `struggling-cso-editor@example.org`, keeps their account through `struggling_cso_hub` |
| None | `nohub@example.org` | None | A user with no hub, for the hub welcome onboarding |

Each reseed moves `expired_trial_hub`'s trial end back to 7 days ago, and its conversations, notebooks and notes with
it. Seeding it downloads the preloaded FAQ from `PRELOADED_PDF_DOCUMENT_URL`; without it, the hub seeds with no
document and uncited answers. The daily trial-deletion job deletes a hub 30 days after its trial ends, so if you don't reseed for a few
weeks the hub disappears until you do.
`canceled_hub` moves the same way: its post-cancel trial always ended 8 days ago. Its feed is fetched only on the run
that creates the hub, while it is still paying; later runs keep those posts.
`deleted_hub` is seeded after the other hubs and deleted on the run that creates it, so its deletion is dated that
day; later runs skip it while the audit log has its deletion. Deleting any seeded hub to reseed it leaves the same
record, so the old copy also shows on the Churned hubs page.

#### Fake messaging integrations
Seeded integrations have fake credentials, so nothing they send is delivered. The seeds insert them without
callbacks, so no webhook is registered, no number is provisioned and no Signal account is linked. Each carries a
`seeded: true` credential, and in development its provider status reads are faked: WhatsApp shows a connected,
verified number with approved templates, and SMS an approved registration. A WhatsApp integration can pick
another scenario with a `fake_status` credential, such as `setup_problems` (see `FakeWhatsappService`). An
integration you connect yourself has no such credential, so a real one still shows its real statuses alongside the
seed data.

#### Populating everything at once
After `rake db:seed`, `rake populate_hubs` runs the three steps below in order. Each also runs on its own — see `lib/tasks/populate_hubs.rake`.

#### Adding end-user conversations
To add a partial end-user conversation, you can either use the latest snaphost in the repo, or export from staging.

- Export
  - If in development, run: `rake enduser_conversation_snapshot:export[<hub_name>,<hub_dir>]`
  - If in staging, run: `RAILS_ENV=production bundle exec rake enduser_conversation_snapshot:export[<hub_name>,<hub_dir>]`
  - Download the file from S3
  - Save it in apps/cms-api/db/seeds/data/<hub_data_directory>/enduser_conversation_snapshot
  - Important notes:
    - The export includes the topics assigned to the exported messages, and strips
      `Message#metadata["entities"]` and `["retrieved_chunks"]` — Knowledge Service debug output that
      nothing reads back and that accounts for roughly half the file size.
    - On top of the five most recently active end users, the export reaches for up to five
      conversations that contain contributions, and carries the whole four-message contribution flow.
    - The export refuses to upload if anything identifying survives masking, listing what
      escaped. See `EnduserConversationMasker.leaks`.
    - Hub names can differ between environments — pass the name as it is in the environment you
      are exporting from.
- Import
  - In development, run: `rake populate_hubs:conversations`, or
    `rake enduser_conversation_snapshot:import[<hub_name>,<hub_data_directory>]` for a single hub
  - Important notes:
    - The import uses `UPSERT`, keyed on the source environment's primary keys. If a local
      record already holds one of those ids it will be overwritten — re-run `rake db:seed` afterwards
      if a seeded external user disappears.
    - The import rewrites every timestamp so the newest lands at import time and the whole
      timeline fits the last 30 days. Ordering is preserved, and so is the timing within each
      conversation — only the long silences between conversations are compressed. This happens on
      import rather than on export so that a snapshot committed months ago still seeds
      recent-looking conversations. See `db/seeds/enduser_conversation_timeshifter.rb`.
    - Topics are matched by name in the target hub, so importing into a hub that already
      curates the same topics reuses them instead of creating duplicates.
    - Imported contributions are queued for ingestion into the Knowledge Service, and paused
      ones for topic extraction, so that service and Sidekiq need to be running. A dozen
      contributions take roughly a minute and a half to reach `complete`.
    - The import resets the id sequences for external users, conversations and messages.
      Without it the next record created locally collides.

#### Adding topic subscriptions
- Run `rake populate_hubs:topic_subscriptions`, after the conversations import has created the topics
- Subscriptions are never exported, so they are made up locally to give the hub dashboard an audience

#### Generating Top Questions
- Run `rake top_questions:backfill`

### 7. Access the CMS-API service: Manage access and create new hubs

#### Authenticate and ensure you're logged in
```bash
# get token (from response header `Authorization`)
$ curl -i -X POST -H 'Accept: application/json' -H 'Content-Type: application/json' -d '{"user":{"email":"user@example.org","password":"xyz123@@"}}' http://localhost:3000/api/login
$ curl -H 'Content-Type: application/json' -H 'Authorization: Bearer <returned above>' http://localhost:3000/api/me
{"user":{"id":1,"name":"Test User","email":"user@example.org","hubs":[{"id":1,"name":"Meedan Hub"}]}}
```

#### Create a new hub
```bash
# Open Rails Console, create a hub/organization and add yourself to it; the first member becomes its admin
$ docker compose -f docker-compose-development.yml exec cms-api bundle exec rails c
irb> hub = Hub.create!(name: "Hub Name", organization: Organization.create!(name: "Organization Name"))
irb> HubMembership.create!(hub: hub, user: User.find_by!(email: "user@example.org"), approved: true)
```

#### Super admins
Confirmed users whose email domain is in `SUPER_ADMIN_EMAIL_DOMAINS` can read every hub. Write access is granted per user, and the first one has to be granted in the Rails console; after that, a write admin can grant it from the admin pages:
```bash
irb> User.find_by!(email: "you@your-domain.org").update!(admin_write_access: true)
```

### 8. Access other services

#### Swagger: API endpoints
You can try the API endpoints by going to the Swagger UI: http://localhost:3000/api-docs/index.html.

#### Mailcatcher: Check emails
You can check emails sent by the application by using [Mailcatcher](https://mailcatcher.me/). Just open http://localhost:1080 in your browser.

#### Sidekiq: Manage background jobs
You can manage Sidekiq (background jobs) through Sidekiq Web: http://localhost:3000/sidekiq.

#### Silo: Manage object store
Silo console is available at http://localhost:9001.

## Running linter, full tests and coverage

### 1. Copy environment variables

```bash
cp .env.sample .env.test
```

### 2. Build and run tests with Docker Compose

```bash
docker compose -f docker-compose-test.yml build
docker compose -f docker-compose-test.yml run cms-api bin/run-linter-and-tests-with-coverage.sh
```

## Running only linter and unit tests

### 1. Build and run tests with Docker

```bash
docker build -t suwali-cms-api .
docker run --rm -e RAILS_ENV=test suwali-cms-api bin/run-linter-and-unit-tests.sh
```
