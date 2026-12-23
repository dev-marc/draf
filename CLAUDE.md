# Draf

@AGENTS.md

The shared workflow and approval gates are in [docs/ai-sdlc.md](docs/ai-sdlc.md).
Start implementation planning in Claude Code plan mode when available.

- Backend: .NET Azure Functions and the GPX processing library in `src/`.
- Web: React in `web/`; mobile: React Native and Expo in `mobile/`.
- Backend tests: `dotnet test Draf.slnx`.
- Web: from `web/`, `npm run typecheck` and `npm test`.
- Mobile: from `mobile/`, `npm run typecheck` and `npm test`.
- Android APK: `.\scripts\build-android.ps1`; see `docker/android-build/README.md`.
