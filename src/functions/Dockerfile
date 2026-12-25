# Only for testing on this computer: Azure Static Web Apps runs the real API.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY Draf.Api/ .
RUN dotnet publish -c Release -o /app

FROM mcr.microsoft.com/azure-functions/dotnet-isolated:4-dotnet-isolated10.0
ENV AzureWebJobsScriptRoot=/home/site/wwwroot AzureWebJobsSecretStorageType=files
COPY --from=build /app /home/site/wwwroot
