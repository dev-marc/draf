// The Azure environment for shared runs and the encrypted cloud backup: share.draf.run. infra/README.md describes how
// to use it. The choices are in .docs/adr/adr-008-shared-runs-on-azure.md and adr-010-cloud-backup-with-one-password.md.

@description('Receives the budget warnings.')
param alertEmail string

@description('Warn when the costs of a month reach this amount, in the currency of the subscription.')
param monthlyBudget int = 5

@description('Whether new runs can be shared. Existing links always keep working.')
param sharingEnabled bool = true

param maxUploadsPerHourPerAddress int = 20
param maxUploadsPerDay int = 200

@description('Whether the cloud backup accepts new backups and runs. Restoring and deleting always keep working.')
param backupEnabled bool = true

param maxNewBackupsPerDayPerAddress int = 5
param maxNewBackupsPerDay int = 50
param maxBackupUploadsPerDayPerBackup int = 1000
param maxBackupUploadsPerDay int = 5000

@description('How many addresses Azure adds after the address of the sender. See "Check the limit per address" in the guide.')
param trustedProxies int = 0

param location string = 'westeurope'

@description('The first day of the budget. It must be the first day of this month.')
param budgetStart string = utcNow('yyyy-MM-01')

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  // Must be unique in all of Azure, so it ends with 13 characters that are always the same for this resource group.
  name: 'draf${uniqueString(resourceGroup().id)}'
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }

  resource blobs 'blobServices' = {
    name: 'default'
    properties: {
      // A removed run must really be gone.
      deleteRetentionPolicy: { enabled: false }
      containerDeleteRetentionPolicy: { enabled: false }
      isVersioningEnabled: false
    }

    resource runs 'containers' = { name: 'runs' }
    resource counters 'containers' = { name: 'counters' }
    // No rule deletes these by age: the API deletes backups that were not used for a year.
    resource backups 'containers' = { name: 'backups' }
  }

  // Azure applies these rules about once a day, so files can exist somewhat longer.
  resource cleanUp 'managementPolicies' = {
    name: 'default'
    dependsOn: [ blobs ]
    properties: {
      policy: {
        rules: [
          {
            name: 'delete-expired-runs'
            type: 'Lifecycle'
            definition: {
              filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'runs/' ] }
              actions: { baseBlob: { delete: { daysAfterCreationGreaterThan: 7 } } }
            }
          }
          {
            name: 'delete-old-counters'
            type: 'Lifecycle'
            definition: {
              filters: { blobTypes: [ 'appendBlob' ], prefixMatch: [ 'counters/' ] }
              actions: { baseBlob: { delete: { daysAfterModificationGreaterThan: 1 } } }
            }
          }
        ]
      }
    }
  }
}

resource site 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'draf'
  location: location
  sku: { name: 'Free', tier: 'Free' }
  properties: {
    // GitHub Actions publishes with a token. Azure gets no access to the repository.
    provider: 'Custom'
    // Trials of pull requests go to the other site: Azure copies the settings of a site to its temporary
    // environments, and these have the storage key.
    stagingEnvironmentPolicy: 'Disabled'
  }

  resource settings 'config' = {
    name: 'appsettings'
    properties: {
      SHARE_STORAGE: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'
      SHARE_ENABLED: string(sharingEnabled)
      SHARE_MAX_PER_HOUR: string(maxUploadsPerHourPerAddress)
      SHARE_MAX_PER_DAY: string(maxUploadsPerDay)
      SHARE_TRUSTED_PROXIES: string(trustedProxies)
      BACKUP_ENABLED: string(backupEnabled)
      BACKUP_MAX_NEW_PER_ADDRESS: string(maxNewBackupsPerDayPerAddress)
      BACKUP_MAX_NEW_PER_DAY: string(maxNewBackupsPerDay)
      BACKUP_MAX_UPLOADS_PER_BACKUP: string(maxBackupUploadsPerDayPerBackup)
      BACKUP_MAX_UPLOADS_PER_DAY: string(maxBackupUploadsPerDay)
    }
  }
}

// Runs the version of a pull request before it is merged. It has no settings on purpose: with SHARE_STORAGE here,
// code that is not merged yet could reach the shared runs.
resource trial 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'draf-trial'
  location: location
  sku: { name: 'Free', tier: 'Free' }
  properties: {
    provider: 'Custom'
    stagingEnvironmentPolicy: 'Enabled'
  }
}

// Only warns. It does not stop anything.
resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: 'draf'
  properties: {
    category: 'Cost'
    amount: monthlyBudget
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStart }
    notifications: {
      half: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: [ alertEmail ]
      }
      expected: {
        enabled: true
        operator: 'GreaterThanOrEqualTo'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: [ alertEmail ]
      }
    }
  }
}

@description('The CNAME record of share.draf.run points here.')
output siteAddress string = site.properties.defaultHostname
output siteName string = site.name
output trialName string = trial.name
output storageName string = storage.name
