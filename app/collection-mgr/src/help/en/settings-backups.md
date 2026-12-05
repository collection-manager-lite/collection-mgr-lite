---
title: Backups and restore
summary: Nightly database backups, downloading a full backup, and restoring one.
section: Admin guide
order: 79
---
Backups protect your collection if the server fails, a file is damaged or a change needs to be undone. Only Admins can see this page.

## Three kinds of backup

- **Nightly database backup.** On at install. Every night at the hour you choose, the app saves a copy of the database in the backups folder on the server (`data/backups`). Nightly copies older than the number of days you set (14 at install) are removed. They hold the records only, not images or documents.
- **Back up database now.** The same database copy, made straight away. Handy before a big import or a bulk change. These are kept until you delete them.
- **Download full backup.** One zip file with the database, every image, video and document, and any website template overrides. It downloads to your computer and is not kept on the server.

The app also saves a database copy automatically before each upgrade, and before each restore.

**Keep a copy away from the server.** Backups on the same server are lost if the server is. Download a full backup regularly, for example monthly and before upgrades, and store it somewhere else, such as a council file share or cloud storage.

## Restoring

1. Find the backup in **Backups on this server**. To restore a file from your computer, choose **Upload a backup** first. It accepts a full backup (`.zip`) or a database backup (`.sql.gz`).
2. Choose **Restore**, type `RESTORE` and choose **Restore and restart**.
3. The app saves a copy of the current database, restarts and restores the backup. It is offline for a few minutes, and everyone is signed out.

Restoring a database backup replaces the records but leaves images and documents as they are. Restoring a full backup replaces the images and documents too; the previous media folder is kept in the backups folder until the next full restore.

For safety, a restore loads the database with limited permissions, so a damaged or tampered backup cannot run programs on the server; if it tries, the restore stops and your data is put back. Website template overrides in a full backup are restored only when the backup was made by this installation, because templates are code. To use templates from another installation, copy them into the `data/site-templates` folder by hand.

When the app is back, this page shows whether the restore finished. If it failed, the app puts the data back as it was and shows why. After restoring, publish the website again so it matches.

A backup made by a newer version of the app cannot be restored into an older one. Upgrade first.

## Large backups

Uploads are limited in size by the server. For a large full backup, copy the zip into the `data/backups` folder on the server instead, then choose **Restore** beside it. You can also restore from the command line:

```
docker exec collection-mgr cml-restore backup-2026-12-03-010000.zip
docker compose restart
```

## Settings and secrets

A backup does not hold the keys in `data/secrets`, so the mail server password saved in the backup cannot be read on a different server. If you restore onto a new server, sign in codes cannot be emailed until an Admin enters the password again in [Email settings](help:settings-email). To get in, print a one time code with `cml-recover` as described in [Locked out](help:recovering-access). Restoring on the same server keeps working as before.

Deleting a backup file only removes that file. It never changes your records.
