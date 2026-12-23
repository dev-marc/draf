# Local development only. On Azure the API is deployed as a code package.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/ src/
RUN dotnet publish src/functions/Draf.Api/Draf.Api.csproj -c Release -o /app

FROM mcr.microsoft.com/azure-functions/dotnet-isolated:4.1056.260-0-dotnet-isolated10.0
ENV AzureWebJobsScriptRoot=/home/site/wwwroot \
    AzureFunctionsJobHost__Logging__Console__IsEnabled=true
COPY --from=build /app /home/site/wwwroot
