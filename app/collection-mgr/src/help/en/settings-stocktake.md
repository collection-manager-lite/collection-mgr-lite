---
title: Stocktake settings
summary: Starting values for stocktakes, scanning feedback, phones working offline, and what happens when a stocktake finishes.
section: Admin guide
order: 77.7
---
These settings shape [stocktakes](help:stocktake). Only Admins can see this page.

- **Include sub-locations by default:** the starting value of Include sub-locations when someone starts a stocktake. On at install.
- **Parts are found with their whole:** scanning or ticking an assembly also marks its parts on the list as found. On at install. Turn it off to check each part on its own.
- **Beep after each scan** and **Vibrate after each scan:** feedback on the phone scan page. Both on at install. iPhones do not let web pages vibrate.
- **Show everyone's progress every (seconds):** how often stocktake pages and phones fetch what other people have found. 15 at install.
- **Warn about waiting scans after (hours):** the [scan page](help:stocktake-scan) warns when scans have waited on a phone this long without being sent, and the stocktake page shows that phone in red. 24 at install; 0 turns the warning off.
- **Warn about a wrong phone clock after (minutes):** scan times are corrected for a phone clock that is out, but the scan page asks the person to fix the clock when it is out by more than this. 2 at install; 0 turns the warning off.
- **Keep finished stocktakes on phones for (days):** after a stocktake finishes or is cancelled, phones delete their copy of its list and sent scans after this many days. Scans not yet sent are never deleted. 30 at install; 0 keeps them.
- **Mark objects not found as Missing:** when a stocktake finishes, objects on the list that were not found get a Missing badge on their record. On at install. When off, they are only listed in the report.
- **Update condition from the stocktake:** a condition picked and a note written while scanning become the object's condition and condition notes, dated the day it was found, when the stocktake finishes. A note on its own updates the condition notes; picking only a condition keeps the existing notes. On at install.

Stocktake numbers (ST-000001 to start) are set in [Defaults and numbering](help:settings-defaults). Condition labels come from the Condition list in [Pick lists](help:settings-pick-lists).
