# SPEC: nesp-hiring-system

Status: **UNKNOWN**. A Render production blueprint exists ([`render.yaml`](render.yaml)), but nothing in the repo proves the services are live.

## What it does
Applicant tracking system (ATS) and recruitment CRM built on the open-source OpenCATS project, customized for NESP. Tracks candidates, job orders, companies, contacts, and hiring workflows including questionnaires, phone screens, and interview scheduling.
- Core ATS: [`README.md`](README.md), [`index.php`](index.php)
- NESP customizations: [`lib/NESPWorkflow.php`](lib/NESPWorkflow.php), [`modules/nesp/`](modules/nesp/)

## Who relies on it
The owner and the NESP hiring team use the web interface to manage recruiting. Backend cron jobs run for board intake and questionnaire reminders without human action.
- Owner walkthrough and daily hiring checklist: in [`docs/nesp/`](docs/nesp/)

## Who maintains it
The owner owns the system. Maintenance is by agents following repo rules in [`AGENTS.md`](AGENTS.md) and [`CLAUDE.md`](CLAUDE.md). CI/CD pipeline runs on GitHub Actions.

## What starts it
- GitHub validates the current pull request title when the PR opens, its title or description changes, new commits arrive, or it reopens. The [title workflow](.github/workflows/pr-title-validation.yml) uses read-only pull request access and accepts the configured change types without a scope.
- Render auto-deploy on push to `master` when CI checks pass: [`render.yaml`](render.yaml) (`autoDeployTrigger: checksPass`) and CI workflow [`ci.yml`](.github/workflows/ci.yml).
- Render cron `nesp-board-intake-scheduler`: schedule `0 12,13,22,23 * * *`, runs [`scripts/nesp_board_intake_scheduler.php`](scripts/nesp_board_intake_scheduler.php) ([`render.yaml`](render.yaml)).
- Render cron `nesp-questionnaire-reminders`: schedule `0 13,14 * * *`, runs [`scripts/nesp_questionnaire_reminders.php`](scripts/nesp_questionnaire_reminders.php) ([`render.yaml`](render.yaml)).

## What it reads
- Candidates, companies, contacts, job orders, resumes, questionnaires, activity history stored in MariaDB database `cats` ([`render.yaml`](render.yaml) db service, [`db/cats_schema.sql`](db/cats_schema.sql)).
- Environment settings from Render service variables ([`render.yaml`](render.yaml)).
- External integrations: Missive webhook for board intake, VAPI for phone screens, Google Calendar freebusy, Koalendar, Zoom (e.g., [`lib/NESPBoardInboxIntegration.php`](lib/NESPBoardInboxIntegration.php), [`lib/NESPVapiIntegration.php`](lib/NESPVapiIntegration.php), [`lib/NESPGoogleCalendarFreeBusy.php`](lib/NESPGoogleCalendarFreeBusy.php)).

## What it produces
- Web UI for dashboard, candidates, job orders, reports ([`modules/home/Home.tpl`](modules/home/Home.tpl), [`modules/candidates/Candidates.tpl`](modules/candidates/Candidates.tpl), [`modules/reports/Reports.tpl`](modules/reports/Reports.tpl)).
- Scheduled phone screens and reminders via cron jobs ([`scripts/nesp_questionnaire_reminders.php`](scripts/nesp_questionnaire_reminders.php)).
- Logs and attachments in file system (gitignored, under `upload/`, `attachments/`).

## What depends on it
Nothing automated outside Render depends on it. It is a standalone ATS. The repo health workflow runs weekly and on pushes ([`.github/workflows/repo-health.yml`](.github/workflows/repo-health.yml)). If it stopped, the owner and the hiring team lose the ATS interface and scheduled reminders.

## How to know the main job worked
- To verify repository documentation, open the [Doc check run history](https://github.com/NESP22/nesp-hiring-system/actions/workflows/doc-check.yml). Match a successful push run to the commit on `master`. A pull request run verifies the proposed revision. GitHub Actions was re-enabled on December 7, 2026. The `master` workflow listens for pushes, so enabling the repository setting by itself produces no run.
- The Render web service `nesp-hiring-web` health check at `/render-health.txt` returns HTTP 200 (configured in [`render.yaml`](render.yaml)). This is the primary observable sign that the main web app is up.

## Limits and open gaps
- Unknown from the repo: whether the Render services are actually live, because only the blueprint (`render.yaml`) and workflows are present; no deployment state or uptime monitor is stored in the repo.
- Unknown from the repo: exact contents of many NESP-specific docs (e.g., `docs/nesp/*.md`) are not provided here, so claims about workflows are based on file names and config snippets.
- No THEBOSS tasks mention this repo in the provided list, and no Uptime Kuma monitor in the provided list clearly belongs to it.
- **PROPOSED, not built:** integration with external job boards (Indeed, SimplyHired) exists as XML templates in `modules/xml/` but no live posting is proven.

Diagram: [`docs/system.mmd`](docs/system.mmd).
