---
title: Media sizes
summary: The image sizes made from every upload, and whether originals can be downloaded.
section: Admin guide
order: 76
---
When you upload an image the original is kept exactly as it was, and smaller copies are made in the background for lists, record pages and the website.

For each size (**thumbnail**, **medium** and **large**) set the longest edge in pixels, the **format** (WebP, JPEG or AVIF). Location details (GPS) are removed from the copies, never from the original.

**Profile pictures** are the staff pictures shown in the header and in Users. Set the **square size** in pixels (256 at install) and the **largest upload** in MB (10 at install). A new size applies to pictures uploaded after you save.

**Allow the public to download originals** is off by default.

After changing sizes, choose **Make all sizes again** to remake the copies for every image. This runs in the background and may take a while for a large collection. A single object's copies can be remade from its Media tab with **Make sizes again**.

**Images made at the same time** is 1 at install, which suits a small server. When loading a large batch of photos (for example an images zip in a CSV import), set it to the number of processors on your server so the copies are made faster; each extra one uses more memory while it works. The change applies straight away.
