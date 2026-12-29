# Setting up Azure for shared runs and the cloud backup

This guide sets up `share.draf.run`: the page that shows shared runs, and the API for shared runs and the
encrypted cloud backup. You do it once. **Does `share.draf.run` already work?** Then you only need
[Adding the cloud backup](#adding-the-cloud-backup).
You need a browser, an [Azure subscription](https://azure.microsoft.com/free/), access to the DNS
records of `draf.run`, and admin rights on this GitHub repository. Nothing has to be installed.

Do steps 1 to 4 **before** merging the change that adds sharing. That merge also releases a new
version of the app, and its Share button needs the server.

| What the template makes | Name | Price |
|---|---|---|
| Static Web App, free plan: the page and the API | `draf` | Free, up to 100 GB of traffic a month |
| Storage account in West Europe: the encrypted shared runs and backups | `draf…` | See [Costs](#costs) |
| A second Static Web App, for trying pull requests. It cannot reach the runs | `draf-trial` | Free |
| Rules that delete old files | | Free |
| A budget that warns you by email | `draf` | Free |

## 1. Create everything in Azure

1. Sign in to [portal.azure.com](https://portal.azure.com) and open **Cloud Shell**, the `>_` icon at
   the top. Choose **Bash**, and **No storage account required** if it asks.
2. If you have more than one subscription, choose the right one:

   ```sh
   az account set --subscription "<name of the subscription>"
   ```

3. Get this repository. Before the change is merged, add `--branch share-run`:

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
   az deployment group create --resource-group draf --name share --template-file infra/share.bicep --parameters alertEmail=<your email address>
   ```

7. Show the address you need in the next step. It ends with `azurestaticapps.net`:

   ```sh
   az deployment group show --resource-group draf --name share --query properties.outputs.siteAddress.value --output tsv
   ```

## 2. Connect share.draf.run

1. Go to the DNS records of `draf.run`, at the company where you manage the domain. Add:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `share` | the address from step 1.7 |

   Leave the other records as they are: they belong to the website `draf.run`.
2. Wait a few minutes. Then connect the name in Cloud Shell:

   ```sh
   az staticwebapp hostname set --resource-group draf --name draf --hostname share.draf.run
   ```

   If Azure cannot find the record yet, try again later. Azure also makes the HTTPS certificate,
   which can take some time.
3. Open https://share.draf.run. A standard page of Azure is fine for now.

## 3. Let GitHub publish

You make two secrets on GitHub: open this repository, then **Settings**, **Secrets and variables**,
**Actions**, **New repository secret**. The value of each is a token from the Azure portal: open the
Static Web App, choose **Manage deployment token** and copy it.

| Name of the secret | Token of this Static Web App |
|---|---|
| `AZURE_STATIC_WEB_APPS_API_TOKEN` | `draf` |
| `AZURE_STATIC_WEB_APPS_TRIAL_TOKEN` | `draf-trial` |

Do not swap them, and do not put them anywhere else: anyone who has the first one can replace the page.

## 4. Try it before merging

1. On GitHub, open **Actions**, **Publish Web & API**, the newest run of the pull request, and choose
   **Re-run all jobs**.
2. The job **Publish to Azure** now puts the page and API on `draf-trial` in Azure. It must turn green. This is the first real test of the API on the free plan.

If **Publish to Azure** fails with "Failed to deploy the Azure Functions", it has already tried three times.
Azure [sometimes refuses good files](https://github.com/Azure/static-web-apps/issues/1820): try again
an hour later. If it keeps failing, do not merge.

The trial has no storage key, so sharing does not work there. The job fails if a trial can reach any
storage. The trial disappears when the pull request is closed.

## 5. Merge and check

1. Merge the pull request. Wait until **Publish Web & API** is green under **Actions** on GitHub.
2. In Cloud Shell, in the folder `draf`:

   ```sh
   node scripts/check-share.mjs https://share.draf.run
   ```

   It uploads random test files, reads them and removes them. It must say `Sharing works.` and
   `Cloud backup works.`
3. Share a run from the new version of the app and open the link on another device.

## 6. Check the limit per address

Azure does not document how it passes on the address of a sender. If the setting is wrong, everyone
together can share only 20 runs per hour, or one sender can avoid the limit of 20. The limit of 200 a day
always works.

1. Wait for a new hour, so that you start with an empty folder. Run the check of step 5.2 again.
2. In the portal, open the storage account `draf…`, **Storage browser**, **Blob containers**,
   `counters`, `address`, and the folder with the newest hour (in UTC). Count the files.
3. Within the same hour, share a run from your phone on mobile data. Refresh and count again.

| Files after the check | Files after the phone | Meaning |
|---|---|---|
| 1 | 2 | The setting is right |
| 1 | 1 | The server sees an address of Azure instead of the sender. Raise `SHARE_TRUSTED_PROXIES` by 1 |
| 2 | 3 | The server believes a made-up address. Lower `SHARE_TRUSTED_PROXIES` by 1 |

It starts at 0. Change it as described below, and repeat this check. If no value works, set it to 0
and open an issue.

## Adding the cloud backup

For an environment from before version 1.1. Do steps 1 to 4 **before** merging version 1.1. Until then, the API
answers that the backup is not available; shared runs keep working.

1. In the portal, open the Static Web App `draf`, **Settings**, **Environment variables**. Write down
   `SHARE_TRUSTED_PROXIES`, and every other `SHARE_` setting that you changed yourself: the template puts them
   back to their start values. Leave out `SHARE_STORAGE`, which has a key and is filled in again by itself.
2. In Cloud Shell (step 1.1), get the version of the pull request in a new folder:

   ```sh
   git clone --depth 1 --branch version-1.1 https://github.com/dev-marc/draf.git draf-1.1 && cd draf-1.1
   ```

3. Run the template. Fill in your email address and the number from step 1. For `budgetStart`, fill in the first
   day of the month in which you first ran the template:

   ```sh
   az deployment group create --resource-group draf --name share --template-file infra/share.bicep --parameters alertEmail=<your email address> trustedProxies=<number> budgetStart=2026-12-01
   ```

4. Check in the portal that the storage account now has a container `backups`, and that the environment variables have
   the `BACKUP_` settings.
5. After the merge, wait until **Publish Web & API** is green under **Actions** on GitHub, and check it in Cloud Shell:

   ```sh
   node scripts/check-share.mjs https://share.draf.run
   ```

   It must say `Sharing works.` and `Cloud backup works.`

## Changing a setting

Open the Static Web App `draf` in the portal, then **Settings**, **Environment variables**,
environment **Production**. Change the value and choose **Apply**. It works within a few minutes,
without a new version of the app.

| Setting | Start value | |
|---|---|---|
| `SHARE_ENABLED` | `true` | **The switch.** `false` stops new uploads. Existing links keep working and can be removed |
| `SHARE_MAX_PER_HOUR` | `20` | Uploads per hour from one IP address |
| `SHARE_MAX_PER_DAY` | `200` | Uploads per day from everyone together |
| `SHARE_TRUSTED_PROXIES` | `0` | See step 6 |
| `SHARE_STORAGE` | | Has the key of the storage. Never share it |
| `BACKUP_ENABLED` | `true` | **The switch of the cloud backup.** `false` stops new backups and uploads. Restoring and deleting keep working |
| `BACKUP_MAX_NEW_PER_ADDRESS` | `5` | New backups per day from one IP address |
| `BACKUP_MAX_NEW_PER_DAY` | `50` | New backups per day from everyone together |
| `BACKUP_MAX_UPLOADS_PER_BACKUP` | `1000` | Uploads per day for one backup |
| `BACKUP_MAX_UPLOADS_PER_DAY` | `5000` | Uploads per day from everyone together |

The limit of 1 GB per backup and the period of a year are in the code.

Do not run the template again for this: it puts all settings back to the values in the template.

If the storage key leaks, open the storage account, **Access keys**, and rotate **key1**. Then put the
new connection string of key1 in `SHARE_STORAGE`.

## Using the storage account for something else

You can, but keep in mind:

- Put other files in their own containers. Rules delete old files in `runs` after 7 days and in
  `counters` after about a day. The API deletes files in `backups`. Do not add a rule for `backups`: it would
  delete older runs of runners who still use their backup.
- The API has the key of the whole storage account, so a mistake or leak there also
  affects the other files. Use a second storage account for files that must stay private or safe.
- Deleted files cannot be restored. The template turns that off, so that a removed run is really gone.
- The budget warnings count everything in the resource group, so also your other files.
- Running the template again puts the clean-up rules and these options back. Add your own rules to
  `infra/share.bicep`, not only in the portal.
- Running it again also resets every `SHARE_` and `BACKUP_` setting: both are switched on again and
  `SHARE_TRUSTED_PROXIES` becomes 0. Pass the values you want to keep with `--parameters`.
- In a later month, Azure may refuse the new start date of the budget. Then add the first day of the month
  in which you first ran the template, for example `budgetStart=2026-12-01`.

## Removing one shared run

For example after a complaint. You need the part of the link between `#` and the dot. Do not ask for
the rest: that is the key.

In the portal, open the storage account, **Storage browser**, **Blob containers**, `runs`. Search for
that part, select the file and choose **Delete**. The link stops working at once.

## Removing one backup

Only the runner can say which backup is theirs, and the app does not show its name. The runner can remove it in
the app: **Settings**, **Encrypted cloud backup**, **Turn off backup**. Someone who lost the phone can first restore
it on another phone, with the password. Without both, it disappears about a year after the last use.

## Costs

Prices of 25 December 2026 in West Europe, without VAT: €0.0179 per GB of storage a month,
€0.0492 per 10,000 uploads and €0.0039 per 10,000 downloads.

**Shared runs:** with every limit used all the time there is about 9 GB of storage and 30,000 write actions a month.
That is about €0.35 a month.

**Cloud backup:** a run is usually far below 1 MB. A thousand runners with 200 runs of 0.5 MB each use 100 GB, about
€1.80 a month. Backups stay, so the costs grow with the number of runners. Someone who uses every limit on purpose
could add up to 25 GB a day, about €13 a month extra for each month that it goes on. Then use the switch
`BACKUP_ENABLED`.

Normal use costs a few cents at first. The budget warns you at €2.50, or when
Azure expects €5. It does not stop anything; the switch does.

Above 100 GB of traffic a month, the free plan stops the page until the next month.

## Removing everything

This deletes all shared runs and all cloud backups, and cannot be undone. The app then says that sharing does not work.

1. First delete the CNAME record of `share` at your DNS provider. Otherwise someone else could take over
   the address it points to.
2. Then delete the resource group `draf` with everything in it, also other files in the storage account.
   First check in the portal that it has nothing that you want to keep:

   ```sh
   az group delete --name draf
   ```

3. Delete the two GitHub secrets.
