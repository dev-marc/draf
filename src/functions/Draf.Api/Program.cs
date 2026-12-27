using Draf.Api;
using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

var builder = FunctionsApplication.CreateBuilder(args);
var options = SharingOptions.From(builder.Configuration);
// Without storage every request answers 503, so that a missing setting is easy to recognize.
var store = options.CreateStore(TimeProvider.System);
// In Azure the template makes the containers.
if (store is not null && builder.Environment.IsDevelopment()) await store.CreateContainersAsync();
builder.Services.AddSingleton(new SharedRunApi(store, options.TrustedProxies));
// The same for the cloud backup. Shared runs keep working without it.
var backups = BackupOptions.From(builder.Configuration)?.CreateStore(TimeProvider.System);
if (backups is not null && builder.Environment.IsDevelopment()) await backups.CreateContainersAsync();
builder.Services.AddSingleton(new BackupApi(backups, options.TrustedProxies));
builder.Services.AddSingleton<Responder>();
builder.Build().Run();
