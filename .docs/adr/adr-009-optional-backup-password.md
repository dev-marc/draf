# ADR 009: Local backups are exports, with an optional password

- **Status:** Accepted
- **Decision date:** 2026-12-26
- **Record date:** 2026-12-26

## Context

[ADR 003](adr-003-phone-first-storage.md) says that a local backup is always a zip with a password. The
owner wants runners to choose. Whoever loses the password loses the backup, and some runners keep the file
in a place that they already trust.

Runs on the phone are in Draf's private storage. Other apps cannot read it, and Android does not copy it to
Google or to another phone. Draf does not encrypt it again. Uninstalling Draf erases it.

## Decision

- A local backup is made only when the runner exports one. Draf makes no backups by itself. The app calls the file
  an export.
- An export leaves Draf only through Android's share menu. Draf no longer saves it in a folder that the runner picks.
- The runner chooses whether the file gets a password. The password is on by default, and Draf remembers the
  choice.
- With a password, nothing changes: AES-256, with the password that Draf creates and shows once.
- Without a password, the file is a normal zip that anyone can read. Before exporting, Draf warns that it shows
  all routes, including where the runner lives.
- Draf restores both kinds. A file without a password is checked just as strictly before anything is added.
- An online backup, if it is ever built, is always encrypted. This decision is only about local files.

This replaces only two parts of ADR 003 about local backups: that the file always has a password, and that the
runner can save it wherever they like without another app.

## Alternatives

- **Always a password, as now:** safest for the file, but the runner cannot choose, and a lost password means
  lost runs.
- **An automatic backup after each run:** considered on 2026-12-26 and dropped by the owner, who prefers
  runs to stay in private storage until the runner exports them.
- **Keep saving in a folder next to sharing:** works on every phone and lets Draf check the file. The owner prefers
  one action, the same as for sharing a run.
- **A password chosen by the runner:** often weak enough to guess, as ADR 003 explains.
- **Encrypting the database on the phone too:** the key would be on the same phone, and losing it would lose
  every run.

## Consequences

- A runner can make a file that shows every route to whoever finds it. The warning and the default reduce that
  risk, but do not remove it.
- Draf cannot check whether the file arrived, so it has to ask. Storing it on the phone itself depends on the apps in
  the share menu.
- Texts may no longer say that every backup is encrypted.
- Versions before 1.0 cannot restore a backup without a password.
- Runs that were not exported are lost with the phone, so the app keeps reminding.

## Sources

- The owner's answers in the interview of 2026-12-26.
