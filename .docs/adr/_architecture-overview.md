# Draf architecture overview

This document provides a high-level map of Draf's architecture and links to
the decisions that define its parts. It is not a catch-all decision record;
subsequent ADRs add or supersede decisions as the system evolves.

## System overview

Draf consists of:

- A React Native/Expo Android recorder for GPS runs and GPX sharing.
- A Dutch-first React/Vite web application for GPX analysis and activity views.
- A C# Azure Functions API and processing library.
- Azure Storage services for future run and processing persistence.
- Docker Compose and Azurite for local development.

The Android app and the GPX analysis screen are implemented. The larger
run-ingestion, account, and Azure deployment architecture remains proposal
and implementation work unless an ADR says otherwise.

## Accepted decisions

- [ADR 002: Azure Storage persistence](adr-002-azure-storage-persistence.md)
  records the persistence mechanism for run metadata, raw files, queues, and
  processing state.
- The Android-first recorder and React web interface follow the
  [architecture proposal](../designs/architecture-proposal.md).
- The interface is Dutch first and uses existing translation files.
- Android distribution is by directly installed APK.

## Architecture details

The [architecture proposal](../designs/architecture-proposal.md) describes the
intended component boundaries and processing flow. The
[Android app v1 build contract](../designs/android-app-v1.md) defines the
first recorder behavior and build constraints.

Specific hosting, identity, security, and storage layouts must be recorded in
separate ADRs as decisions are made. Open questions or proposed defaults do
not become accepted ADR decisions merely by appearing in a proposal.
