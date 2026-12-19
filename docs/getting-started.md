# Getting started

This guide takes you from an empty server to a working collection: install the container, finish the setup wizard, set up the app for your organisation, build your locations, add your staff, then bring in your objects.

In short, there are seven steps, and the order matters:

1. **Install** the Docker container with one `data` folder ([step 1](#1-install-the-container)).
2. **Finish the setup wizard**, which creates the first Admin and the mail settings ([step 2](#2-finish-the-setup-wizard)).
3. **Set up your organisation:** branding, defaults and numbering, pick lists, user fields and rights ([step 3](#3-set-up-your-organisation)).
4. **Build the location tree.** This must happen before any import, because imports never create locations ([step 4](#4-build-the-location-tree)).
5. **Add your staff** as Users or Admins ([step 5](#5-add-your-staff)).
6. **Load your objects** from a spreadsheet (with an optional images zip), a JSON file, by hand, or try it first with sample data ([step 6](#6-load-your-objects)).
7. **Keep it safe:** backups, upgrades, and installing the app on staff devices ([step 7](#7-keep-it-running)).

[Installing Collection Manager Lite](install.md) is the reference for every container setting, running behind another proxy, phone testing over a local network and recovering access. This guide links to it rather than repeating it.

## Before you start

You need:

- A computer or server with [Docker](https://docs.docker.com/get-docker/) and Docker Compose. A modest server with 2 CPUs and 4 GB of memory handles about 100,000 objects comfortably; allow disk space for your images.
- For a real installation: a domain name such as `collection.example.org` pointing at the server, with ports 80 and 443 open to the internet so HTTPS certificates can be fetched automatically.
- Mail server (SMTP) details: host, port, security type, username and password. The app signs people in with emailed codes, so email has to work. Your IT provider or email host can give you these.
- A list of the places your objects are kept (buildings, rooms, cases, shelves), each with a short code. You will need it in step 4.

Only want to try it on your own computer? You can skip the domain and the mail server: see [Trying it out](#trying-it-out-on-your-own-computer).

## 1. Install the container

Collection Manager Lite is one Docker container holding the app, its PostgreSQL database and Caddy, a web server that gets HTTPS certificates automatically. Everything it stores lives in one `data` folder next to `docker-compose.yml`.

### Option A: the published image (recommended)

Each release is published as a ready built image for amd64 and arm64 at `ghcr.io/collection-manager-lite/collection-mgr-lite`, tagged with its version number (for example `0.6.0`), the minor version (`0.6`) and `latest`. The image is public, so no GitHub account or sign in is needed to pull it. Find the newest version under the repository's **Packages**, `collection-mgr-lite`.

1. Make a folder for the installation and go into it:

   ```
   mkdir collection-mgr && cd collection-mgr
   ```

2. Create `docker-compose.yml` with this content, using the newest version in place of `0.6.0` and your domain in `SITE_ADDRESS`:

   ```yaml
   services:
     collection-mgr:
       image: ghcr.io/collection-manager-lite/collection-mgr-lite:0.6.0
       container_name: collection-mgr
       restart: unless-stopped
       stop_grace_period: 30s
       shm_size: 256mb
       ports:
         - "80:80"
         - "443:443"
       environment:
         SITE_ADDRESS: "collection.example.org"
       volumes:
         - ./data:/data
   ```

   Use a version number rather than `latest`, so upgrades only happen when you choose.

3. Start it:

   ```
   docker compose up -d
   ```

### Option B: build from the source code

```
git clone https://github.com/collection-manager-lite/collection-mgr-lite.git
cd collection-mgr-lite
```

Open `docker-compose.yml`, set `SITE_ADDRESS` to your domain, then build and start:

```
docker compose up -d --build
```

### About SITE_ADDRESS and HTTPS

- **Your domain**, for example `collection.example.org`: Caddy fetches and renews a certificate for it automatically. The domain must already point at the server, and ports 80 and 443 must be reachable from the internet.
- **`:80`**: plain HTTP. Use it on your own computer, or when another proxy (Traefik, nginx, a hosting panel) already handles HTTPS; then also set `ORIGIN` to the public `https://` address and `XFF_DEPTH` to `2`. See [Behind an existing proxy](install.md#behind-an-existing-proxy), which has an nginx example.

Other container settings (external database, memory sizing, secrets) are listed in [Settings you can pass to the container](install.md#settings-you-can-pass-to-the-container). Everything else is set inside the app.

### The data folder

On first start the container creates these folders inside `./data`:

| Folder | What it holds |
| --- | --- |
| `db` | The PostgreSQL database |
| `media` | Images, video, audio, documents and logos |
| `secrets` | Keys generated on first start (sign in sessions, encrypted mail password) |
| `backups` | Nightly and manual database backups, and the copy made before each upgrade or restore |
| `site` | The generated public website (can be rebuilt) |
| `site-templates` | Optional overrides for the website templates |
| `caddy` | HTTPS certificates (fetched again if lost) |

Keep `db`, `media` and `secrets` safe: together they are your collection. See [The data folder](install.md#the-data-folder) for what to back up.

## 2. Finish the setup wizard

1. Read the setup code from the log. It protects a fresh install so only the person who installed it can finish setup:

   ```
   docker compose logs collection-mgr | grep "setup code"
   ```

2. Open your address in a browser, for example `https://collection.example.org`. The setup wizard opens.
3. **Organisation:** enter the setup code and your organisation's name.
4. **First Admin:** your name and email. This person becomes the first Admin and signs in with this email.
5. **Email:** your mail server details. Press **Send test email** and check it arrives before you go on.
6. **Finish:** check the details and create the account.
7. Sign in with your email. The app emails a 6 digit code each time; there are no passwords.

Can't get email working yet? You can finish without it and print a one time sign in code from the server with `cml-recover`. See [Locked out?](install.md#locked-out) Then fix the mail settings in **Settings, Email**.

## 3. Set up your organisation

Everything here is in **Settings** (Admins only) and can be changed at any time. Each page has a **?** button with help. Work through them in this order:

1. **Branding:** organisation name, logos (light and dark), header and accent colours, and the website footer text (for example an Acknowledgement of Country). The installed app's name, icon and colour come from here too.
2. **Defaults and numbering:** units (metric to start), date format (YYYY-MM-DD to start), week start, time zone, currency for valuations, upload limit, object number prefix (OBJ-000123), receipt, loan and stocktake number prefixes, the visibility of new records (Private to start) and rows per page in tables. Set these **before importing**: measurements in a CSV are read in these units, and numbers use these prefixes. Changing a prefix later only affects new records.
3. **Pick lists:** object types, materials, condition, hazard types, restricted reasons, entry reasons, acquisition methods and exit reasons. Hazard types start with fifteen common museum hazards, each with a short handling note shown on hazardous objects; check the notes match your own safety procedures. Add your organisation's terms and retire the ones you don't use. Imports match values by name and add any that are missing, so tidying the lists first saves cleaning up near duplicates later.
4. **User fields:** add as many extra fields as you need to objects, collections or stories (text, long text, number, date, Yes/No, pick list or web link), each in the page section you choose, and decide whether it is Admins only, on the website or in the open API. Add them before you import if your spreadsheet has data for them: each becomes a CSV import column headed by its name.
5. **Licences and rights:** the default rights statement for new images, which imported images take too, and the licence for public object descriptions.
6. **Media sizes:** the thumbnail, medium and large sizes made from each image. Before a big images zip import, raise **Images made at the same time** to the number of processors on your server.
7. **Features:** the weekly reminder email to Admins about waiting objects (on to start).
8. Optional, when you need them: **Labels** (barcode label sheets), **Loans**, **Stocktake**, and **Sign in security** (limits on sign in codes; the starting values suit most collections, but raise **Codes for one device address** if many staff sign in from one office connection). The **Website** and **Open API** settings come later, in [Going public](#going-public).

## 4. Build the location tree

Every object must have a location, and both CSV and JSON imports refer to locations by **code only**. Imports never create locations, for Admins or Users. If any row names a code that does not exist, or a retired location, the whole file is held back until it is fixed. So build the tree before you import anything.

1. Open **Locations** in the Admin part of the menu (Admins only).
2. Choose **Add location** for each site or building, then **Inside** on a row to add rooms, cases, shelves, drawers or boxes within it.
3. Give each a short, unique **code** such as `STORE-B2`. A code is suggested from the name; change it to match the codes in your spreadsheet.
4. Turn on **Public display** for places visitors can see.

Two locations are built in and can be renamed but not retired: **Intake**, where new arrivals wait until they are moved, and **On loan**, used by loans out.

Locations are never deleted. **Retire** hides one you no longer use.

## 5. Add your staff

Open **Users** in the Admin part of the menu, enter each person's name and email, choose a role and press **Send invitation**.

- **User** does all collection work: recording, accessioning, cataloguing, moving objects between existing locations, media, imports and exports, labels, loans, stocktakes and publishing the website.
- **Admin** can also change Settings, manage locations and users, and make corrections such as changing an accession number.
- **Staff** see only the roster, roster messages, their own profile and help (only profile and help while the roster and messages are switched off). Use it for volunteers and casual staff who do not work with the collection.

Tick **Manage Roster** for any User or Staff member who should add and change roster entries; Admins always can. The roster and in-app messages are optional and off at install: to use them, switch on **Staff roster** in **Settings**, **Roster** (and check the duty names and defaults there) and **Messages** in **Settings**, **Messages**. The Manage Roster tick appears once either is on; it also decides who reads the messages.

Have at least two Admins, so someone can always get in. The app will not let you deactivate yourself, or deactivate or change the role of the last active Admin. Users are never deleted; make someone inactive instead.

## 6. Load your objects

Pick the route that fits what you have. All of them can be repeated, and every import can be undone.

| You have | Use |
| --- | --- |
| A spreadsheet of an existing catalogue or a batch of arrivals | [CSV import](#csv-import), optionally with an [images zip](#adding-images-with-a-zip) |
| A collection in eHive | [Import from eHive](#import-from-ehive) |
| Records from another system or a script, or changes to objects you already have | [JSON import](#json-import) |
| A few objects | **Object entry, New entry** in the app |
| Nothing yet, and you want to try the app | [Sample data](#sample-data) |

### CSV import

1. Open **Objects**, press **Import**, then **Import CSV**, and press **Download template**. It lists every column the import understands, with an example row and the units from your Defaults in the headings.
2. Fill it in with one object per row. Only `title` and `location_code` are required. Other columns include `accession_number`, `description`, `object_type`, `materials` and `subject_tags` (several values separated by semicolons), `maker`, dates (always YYYY-MM-DD), measurements, `condition`, `collection`, `visibility`, `source`, acquisition and entry details, `notes`, `images`, and any user fields you added. Your own column headings work too; they are matched for you, and you can change the matching before importing.
3. Save it as CSV (in Excel: File, Save As, **CSV UTF-8**). A file can hold up to 5,000 rows and 10 MB; split bigger collections into several files.
4. Choose what is in the file:
   - **Existing collection:** objects you already own. They come in as **Accessioned** and keep their accession numbers exactly as written.
   - **New arrivals:** objects just received. They come in as **Received** in Object entry and share one receipt number.
5. Press **Upload and check**. Nothing is saved yet: a **dry run** lists any problems by row. Common ones are an unknown location code, an accession number already used, and dates not written as YYYY-MM-DD.
6. Fix the file and upload it again, or change the column matching and press **Check again**.
7. When the dry run passes, press **Import**. Every row goes in together, or none do. Every object gets a new object number.

Pick list values, collections and donors or vendors are matched by name and added when missing. Locations are not: see [step 4](#4-build-the-location-tree).

If an import went wrong, open it from **Recent imports** and press **Undo this import**. Its objects are marked Deleted (nothing is erased) and their accession numbers are freed, so you can fix the file and import again.

### Adding images with a zip

Put the photos in a zip file and choose it in **Images zip** when you upload the CSV. A zip can be up to 500 MB; for more, split the CSV and its images into batches. JPEG, PNG, WebP, TIFF, AVIF, GIF and HEIC are used.

Each row finds its images either from an `images` column (file names separated by semicolons) or, when that is empty, by accession number: `1987.12.3.jpg` first, then files such as `1987.12.3-2.jpg` or `1987.12.3_back.jpg`. The first image becomes the primary image. The dry run shows how many images matched and lists any that matched no row. Images take the object's visibility and the default rights statement, and their sizes are made in the background.

### Import from eHive

For a collection catalogued in eHive (Admins only).

1. In eHive, open **Total object records**, press **Create Report**, choose **CSV**, the **Detail** view and the **Pipe (|)** delimiter, and download the report when it is ready. Up to 5,000 records go in one import; for more, make a report for each part of the collection.
2. Here, open **Objects**, **Import**, **Import from eHive** and upload the report.
3. Choose where each eHive column goes (suggestions are filled in), a location code for each eHive location, and the options (visibility, deaccessioned records, what wins on a later import). Press **Save and check**. New user fields you chose are made at this point.
4. Read the dry run, then press **Import**. eHive's object number becomes the accession number; every object gets a new object number.
5. Add images on the same page from a zip, with files named after the accession number or the eHive record id. eHive reports hold no images.

Import a newer report later to update the same objects. Undo works as for JSON. The help topic **Importing from eHive** has the details.

### JSON import

JSON holds whole records (stories, valuations, image details, location history) and can **update** objects you already have, which CSV cannot.

1. Export the objects you want to change from **Objects**, **Export**, **Export JSON**, so the file is in the right format. To write a file from another system, press **Download schema** on the Import JSON page; the format is described in [Objects JSON format](object-json.md).
2. Change the file, then open **Objects**, **Import**, **Import JSON** and press **Upload and check**.
3. Read the dry run (what will be updated and added), fix any problems, then press **Import**.

Objects are matched by object number, then accession number; anything unmatched is added. Locations follow the same rule as CSV: by code only, never created. Up to 5,000 objects and 50 MB go in at a time, and each import can be undone from **Recent JSON imports**.

### Sample data

To explore the app before your own records are ready, load the Hitchhiker's Guide sample set after signing in once:

```
docker exec -it collection-mgr cml-seed hitchhiker
```

It adds five locations and 24 objects in different stages. Running it twice is safe. It is the one loader that creates locations, so **never load sample data into a live collection**; use a separate test installation. See [app/collection-mgr/seed/README.md](../app/collection-mgr/seed/README.md) for what it loads.

For a bigger test, load the Hitchhiker's Guide set first (for its locations), then import [app/collection-mgr/seed/sci-fi/sci-fi-objects.json](../app/collection-mgr/seed/sci-fi/sci-fi-objects.json) with **Objects**, **Import**, **Import JSON**. It adds 2,000 objects in a new Sci-Fi collection and can be undone from **Recent JSON imports**. After that, open **Stories**, press **Import stories** and upload [sci-fi-stories.json](../app/collection-mgr/seed/sci-fi/sci-fi-stories.json) from the same folder to add 250 more stories to those objects (it needs the objects imported first, because it finds them by accession number). See [its README](../app/collection-mgr/seed/sci-fi/README.md).

To give every sample object a picture, run this after loading the sample data, then restart so the app makes the thumbnail and display sizes:

```
docker exec collection-mgr cml-seed-images
docker compose restart
```

About 230 Sci-Fi objects get an openly licensed stand in picture (public domain or Creative Commons, from Wikimedia Commons, with its licence and credit on the image record); every other sample object gets an original drawn picture with its title. It needs internet access for the licensed pictures and draws the rest if it cannot reach them. It only touches sample objects without media, so running it again is safe.

### After loading

- Check **Objects** and the dashboard cards, which show what is waiting at each stage.
- Accession new arrivals you keep, catalogue them and add more photos from each record.
- Print barcode labels from the Objects list if you plan to use stocktake or scanning.

## Going public

The public website and the open API are both **off** when the app is installed, and only objects (and their images, stories and attachments) marked **Public** are ever shown.

1. Mark the objects you want to share as Public.
2. In **Settings, Website**, set the home page words and layout.
3. Open **Website** in the menu, press **Publish website** and check the preview. Publishing works while the website is off, so nobody sees it yet.
4. Turn on **Public website** in **Settings, Website** when you are happy. Turn on **Auto publish** if you want it rebuilt nightly or after changes.
5. Turn on the read only **Open API** in **Settings, Open API** only if someone needs it.

## 7. Keep it running

### Backups

Nightly database backups are on from the start and go to `data/backups`; they hold records only. In **Settings, Backups**, an Admin can also **Back up database now** (do this before a big import) and **Download full backup**, one zip with the database and every file. Download a full backup regularly, for example monthly and before every upgrade, and keep it away from the server.

A restore loads the database with limited permissions, and website template overrides come back only from a backup made by the same installation (copy others into `data/site-templates` by hand). A backup does not include `data/secrets`. After restoring onto a different server, re-enter the mail password in **Settings, Email** (sign in with `cml-recover` first). Restore steps are in [The data folder](install.md#the-data-folder) and in the app's help for Backups.

### Upgrading

1. Download a full backup.
2. **Published image:** change the version number in `docker-compose.yml`, then run:

   ```
   docker compose pull
   docker compose up -d
   ```

   **Built from source:** run `git pull`, then `docker compose up -d --build`.

On start the app backs up the database to `data/backups`, then updates it. It refuses to start an older version against data from a newer one, so to go back a version you restore the backup taken before the upgrade. **About and licence**, at the bottom of the menu, shows the running version.

### Installing the app on staff devices

Staff can install the staff app so it opens from the home screen or dock in its own window with your logo:

- **Android (Chrome):** the **⋮** menu, then **Add to home screen** or **Install app**.
- **iPhone and iPad (Safari):** **Share**, then **Add to Home Screen**.
- **Windows, Mac or Linux (Chrome or Edge):** the install icon at the right of the address bar.

Browsers only offer this on an HTTPS address, which a normal installation with a domain has. The name, icon and colour come from **Settings, Branding**. The installed app needs a connection, except the stocktake scan page, which works offline once opened.

## Trying it out on your own computer

For a local trial with no domain and no mail server:

1. Install with Option A or B, leaving `SITE_ADDRESS` as `":80"` and adding `EMAIL_DEV_LOG: "1"` under `environment`.
2. Open `http://localhost`. In the Email step of the wizard leave the mail server blank and finish.
3. Read sign in codes from the log:

   ```
   docker compose logs -f collection-mgr | grep -A3 "email:dev"
   ```

4. Load the [sample data](#sample-data) to have something to look at.

Never use log only email on a server other people can reach. To test the phone camera, offline stocktake or installing the app over your local network, you need HTTPS: see [Testing stocktake on a phone](install.md#testing-stocktake-on-a-phone-over-your-local-network).

## Checklist

- [ ] Container running, `data` folder in place, HTTPS working on your domain
- [ ] Setup wizard finished and a test email received
- [ ] Branding, Defaults and numbering, Pick lists, User fields and Licences checked
- [ ] Location tree built, with codes that match your spreadsheet
- [ ] At least two Admins, and staff invited
- [ ] Database backed up, then objects imported and the dry run reviewed
- [ ] A full backup downloaded and stored away from the server
- [ ] Website and open API left off until you are ready to share


## Troubleshooting

### Ports already in use
- If the default dev server or API port is already occupied, stop the conflicting process or override the port in your local `.env` configuration before restarting.

### Dependencies or database connection errors
- Run `npm install` (or your package manager's install command) in the app directory after pulling new changes.
- Verify your database service is running and that `DATABASE_URL` in `.env` matches your local credentials.
