# HealthCard — Shopware Admin System Health Card

A Shopware 6 plugin that surfaces critical system metrics — Message Queue and Scheduled Tasks — directly on the Admin dashboard. No hunting through menus; every login starts with a clear green/orange/red status indicator.

## The problem it solves

Shopware shops fail silently. A stuck message queue or a frozen scheduled task can go unnoticed for days — until orders aren't confirmed, exports stop running, or caches never warm up. The typical workflow requires someone to know to open FroshTools and check manually.

This plugin adds a compact health card to the Admin start page. It is the first thing anyone sees when they log in.

## What it shows

| Indicator | Condition |
|---|---|
| **Critical** (red) | `failed` queue is non-empty, or any task is stuck |
| **Warning** (orange) | Any non-failed queue exceeds 500 messages |
| **OK** (green) | Everything within normal bounds |

A **stuck task** is one with status `queued` or `running` whose last execution time is older than twice its configured run interval — a conservative threshold to avoid false positives from brief delays.

The card auto-refreshes every 60 seconds and can be refreshed manually at any time.

## Requirements

| Dependency | Version |
|---|---|
| Shopware | 6.7+ |
| PHP | 8.2+ |
| [FroshTools](https://github.com/FriendsOfShopware/FroshTools) | ^3.4 |

FroshTools is a **hard dependency**. The plugin will refuse to install if FroshTools is not present, and its queue API (`GET /api/_action/frosh-tools/queue/list`) must be reachable at runtime. There is no fallback.

## Installation

### Via Composer (recommended)

```bash
composer require lwndcdr-health-card/health-card
bin/console plugin:refresh
bin/console plugin:install --activate LwndcdrHealthCard
bin/build-administration.sh
```

### Manual

1. Copy this repository into `custom/plugins/LwndcdrHealthCard/`
2. Run:
   ```bash
   bin/console plugin:refresh
   bin/console plugin:install --activate LwndcdrHealthCard
   bin/build-administration.sh
   ```

After activating, open the Admin and navigate to the dashboard (`/admin#/sw/dashboard/index`). The health card appears above the existing dashboard content.

## Local development

```bash
# Install & activate in a running Shopware instance
bin/console plugin:refresh
bin/console plugin:install --activate LwndcdrHealthCard

# Rebuild the Admin JS after any source change
bin/build-administration.sh

# Or use watch mode (faster iteration)
cd vendor/shopware/administration/Resources/app/administration
npm run dev
```

FroshTools must be installed and active in the same instance.

## Architecture

The plugin is intentionally minimal:

- **No PHP controllers** — queue data comes from FroshTools (`GET /api/_action/frosh-tools/queue/list`); scheduled task data from the Shopware DAL (`repositoryFactory.create('scheduled_task')`).
- **No custom routes or menu entries** — the card is injected into the existing `sw-dashboard-index` component via Shopware's override mechanism.
- **No Vuex store** — data is fetched fresh on each load and held in local component state.

## License

MIT
