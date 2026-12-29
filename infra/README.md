# Setting up Azure for the Cloud API

This guide sets up `cloud.draf.run`: the API of the encrypted cloud backup. You do it once. **Did you use `share.draf.run` before
version 1.4.0?** Then you only need [Moving to cloud.draf.run](#moving-to-clouddrafrun).
You need a browser, an [Azure subscription](https://azure.microsoft.com/free/), access to the DNS
records of `draf.run`, and admin rights on this GitHub repository. Nothing has to be installed.

| What the template makes | Name | Price |
|---|---|---|
| Static Web App, free plan: the API | `draf` | Free, up to 100 GB of traffic a month |
| Storage account in West Europe: the encrypted backups | `draf…` | See [Costs](#costs) |
| A second Static Web App, for trying a version before it is merged. It cannot reach the backups | `draf-trial` | Free |
| A rule that deletes old counters | | Free |
| A budget that warns you by email | `draf` | Free |

## Moving to cloud.draf.run

For an environment from before version 1.4.0. The backups stay where they are.

**Before** merging version 1.4.0 to `main`:

1. **DNS:** add a CNAME record `cloud` with the same value as the record `share`.
2. **Domain:** in the [Azure portal](https://portal.azure.com), open the Static Web App `draf`, **Custom domains**, **Add**, and add
   `cloud.draf.run`. Wait until it is validated.
3. **Settings:** in the same place, open **Environment variables**. Add `CLOUD_STORAGE` with the value of `SHARE_STORAGE`, and
   `CLOUD_TRUSTED_PROXIES` with the value of `SHARE_TRUSTED_PROXIES`. Keep the old ones for now, because the current version uses them.
4. **GitHub:** make the environment `Cloud API` with its secret; see [step 3](#3-let-github-publish).

**After** version 1.4.0 is published and your own phone has made a backup with it:

1. **First** delete the DNS record `share`. **Then** remove `share.draf.run` under **Custom domains**. The other way around, someone else
   could take over the address for a while.
2. Delete the settings that start with `SHARE_`.
3. A week later, delete the container `runs` in the storage account. The last shared activities are gone by then.
4. Delete the repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN` on GitHub. The one in the environment stays.

## 1. Create everything in Azure

1. Sign in to [portal.azure.com](https://portal.azure.com) and open **Cloud Shell**, the `>_` icon at
   the top. Choose **Bash**, and **No storage account required** if it asks.
2. If you have more than one subscription, choose the right one:

   ```sh
   az account set --subscription "<name of the subscription>"
   ```

3. Get this repository:

   ```sh
   git clone --depth 1 https://github.com/dev-marc/draf.git && cd draf
   ```

4. Allow the subscription to use the services. This can take a few minutes:

   ```sh
   for p in Microsoft.Web Microsoft.Storage Microsoft.Consumption; do az provider register --namespace $p --wait; done
   ```

5. Create a resource group. Everything goes in there, so it is easy to remove again:

   ```sh
   az group create --name draf --location westeurope
   ```

6. Run the template. Fill in the email address for the budget warnings:

   ```sh
   az deployment group create --resource-group draf --name cloud --template-file infra/cloud.bicep --parameters alertEmail=<your email address>
   ```

7. Show the address you need in the next step. It ends with `azurestaticapps.net`:

   ```sh
   az deployment group show --resource-group draf --name cloud --query properties.outputs.siteAddress.value --output tsv
   ```

## 2. Connect cloud.draf.run

1. Go to the DNS records of `draf.run`, at the company where you manage the domain. Add:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `cloud` | the address from step 1.7 |

   Leave the other records as they are: they belong to the website `draf.run`.
2. Wait a few minutes. Then connect the name in Cloud Shell:

   ```sh
   az staticwebapp hostname set --resource-group draf --name draf --hostname cloud.draf.run
   ```

   If Azure cannot find the record yet, try again later. Azure also makes the HTTPS certificate,
   which can take some time.
3. Open https://cloud.draf.run. A standard page of Azure is fine for now.

## 3. Let GitHub publish

The value of each secret is a token from the Azure portal: open the Static Web App, choose **Manage deployment token** and copy it.

1. On GitHub, open **Settings**, **Environments**, and make the environment `Cloud API`. Under **Deployment branches and tags**, choose **Selected
   branches and tags** and add only `main`. Then add the secret `AZURE_STATIC_WEB_APPS_API_TOKEN` to it, with the token of `draf`.
2. Open **Secrets and variables**, **Actions**, **New repository secret**, and add `AZURE_STATIC_WEB_APPS_TRIAL_TOKEN` with the token of `draf-trial`.

Do not swap them, and never make the first one a repository secret: pull requests could then replace the API.

## 4. Try it before merging

While the pull request of a version to `main` is open, the workflow **Integration Test Cloud API** makes, fills, restores and deletes a backup with
simulated storage. It also puts the API on `draf-trial` in Azure. Both must turn green.

If **Try the version in Azure** fails with "Failed to deploy the Azure Functions", it has already tried three times.
Azure [sometimes refuses good files](https://github.com/Azure/static-web-apps/issues/1820): try again
an hour later. If it keeps failing, do not merge.

The trial has no storage key, so a backup does not work there. The job fails if a trial can reach any
storage. The trial disappears when the pull request is closed.

## 5. Merge and check

1. Merge the pull request. Wait until **Publish Cloud API** is green under **Actions** on GitHub. It only checks that the API answers.
2. To check the storage too, run this in Cloud Shell, in the folder `draf`:

   ```sh
   node scripts/check-cloud.mjs https://cloud.draf.run
   ```

   It makes a backup with random test files, restores it and deletes it. That counts as one of the new backups of that day.
3. Turn on the cloud backup in the app, or record an activity if it is already on. The page of the backup then shows that it worked.

## 6. Check the limit per address

Azure does not document how it passes on the address of a sender. If the setting is wrong, everyone
together can make only 5 new backups a day, or one sender can avoid the limit of 5. The limit of 50 new backups a day
always works.

1. Start on a day (in UTC) on which nobody made a new backup yet. Run the check of step 5.2.
2. In the portal, open the storage account `draf…`, **Storage browser**, **Blob containers**,
   `counters`, `backup-new-address`, and the folder with today's date. Count the files.
3. On the same day, turn on a new cloud backup on a phone on mobile data, for example in Draf PR. Refresh and count again.

| Files after the check | Files after the phone | Meaning |
|---|---|---|
| 1 | 2 | The setting is right |
| 1 | 1 | The server sees an address of Azure instead of the sender. Raise `CLOUD_TRUSTED_PROXIES` by 1 |
| 2 | 3 | The server believes a made-up address. Lower `CLOUD_TRUSTED_PROXIES` by 1 |

It starts at 0. Change it as described below, and repeat this check on another day. If no value works, set it to 0
and open an issue.

## Changing a setting

Open the Static Web App `draf` in the portal, then **Settings**, **Environment variables**,
environment **Production**. Change the value and choose **Apply**. It works within a few minutes,
without a new version of the app.

| Setting | Start value | |
|---|---|---|
| `CLOUD_TRUSTED_PROXIES` | `0` | See step 6 |
| `CLOUD_STORAGE` | | Has the key of the storage. Never share it |
| `BACKUP_ENABLED` | `true` | **The switch of the cloud backup.** `false` stops new backups and uploads. Restoring and deleting keep working |
| `BACKUP_MAX_NEW_PER_ADDRESS` | `5` | New backups per day from one IP address |
| `BACKUP_MAX_NEW_PER_DAY` | `50` | New backups per day from everyone together |
| `BACKUP_MAX_UPLOADS_PER_BACKUP` | `1000` | Uploads per day for one backup |
| `BACKUP_MAX_UPLOADS_PER_DAY` | `5000` | Uploads per day from everyone together |

The limit of 1 GB per backup and the period of a year are in the code.

Do not run the template again for this: it puts all settings back to the values in the template.

If the storage key leaks, open the storage account, **Access keys**, and rotate **key1**. Then put the
new connection string of key1 in `CLOUD_STORAGE`.

## Using the storage account for something else

You can, but keep in mind:

- Put other files in their own containers. A rule deletes old files in
  `counters` after about a day. The API deletes files in `backups`. Do not add a rule for `backups`: it would
  delete older runs of runners who still use their backup.
- The API has the key of the whole storage account, so a mistake or leak there also
  affects the other files. Use a second storage account for files that must stay private or safe.
- Deleted files cannot be restored. The template turns that off, so that a removed activity is really gone.
- The budget warnings count everything in the resource group, so also your other files.
- Running the template again puts the clean-up rule and these options back. Add your own rules to
  `infra/cloud.bicep`, not only in the portal.
- Running it again also resets every `CLOUD_` and `BACKUP_` setting: the backup is switched on again and
  `CLOUD_TRUSTED_PROXIES` becomes 0. Pass the values you want to keep with `--parameters`.
- In a later month, Azure may refuse the new start date of the budget. Then add the first day of the month
  in which you first ran the template, for example `budgetStart=2026-12-01`.

## Removing one backup

Only the runner can say which backup is theirs, and the app does not show its name. The runner can remove it in
the app: **Settings**, **Encrypted cloud backup**, **Turn off backup**. Someone who lost the phone can first restore
it on another phone, with the password. Without both, it disappears about a year after the last use.

## Costs

Prices of 25 December 2026 in West Europe, without VAT: €0.0179 per GB of storage a month,
€0.0492 per 10,000 uploads and €0.0039 per 10,000 downloads.

A run is usually far below 1 MB. A thousand runners with 200 runs of 0.5 MB each use 100 GB, about
€1.80 a month. Backups stay, so the costs grow with the number of runners. Someone who uses every limit on purpose
could add up to 25 GB a day, about €13 a month extra for each month that it goes on. Then use the switch
`BACKUP_ENABLED`.

Normal use costs a few cents at first. The budget warns you at €2.50, or when
Azure expects €5. It does not stop anything; the switch does.

Above 100 GB of traffic a month, the free plan stops the API until the next month.

## Removing everything

This deletes all cloud backups, and cannot be undone. The activities on the phones stay.

1. First delete the CNAME record of `cloud` at your DNS provider. Otherwise someone else could take over
   the address it points to.
2. Then delete the resource group `draf` with everything in it, also other files in the storage account.
   First check in the portal that it has nothing that you want to keep:

   ```sh
   az group delete --name draf
   ```

3. Delete the environment `Cloud API` and the secret `AZURE_STATIC_WEB_APPS_TRIAL_TOKEN` on GitHub.
