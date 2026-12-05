---
title: A stocktake's page
summary: Progress, the list of objects to find, ticking objects off, phones, finishing, scans that arrive late, and reviewing misplaced objects.
section: Everyday tasks
order: 8.1
spectrum: Inventory
---
Each stocktake has one page that shows its progress while it is in progress and becomes its report when it finishes.

![A finished stocktake, with its totals and the list of objects found](screen:stocktake)

## The totals

- **Found:** how many objects on the list have been found, with a progress bar.
- **Not found yet** (or **Missing** once finished): objects on the list nobody has found.
- **Misplaced:** objects found somewhere other than their recorded location. See below.
- **Unknown codes:** scans that matched no object, such as an old label or another organisation's label.

## The list

Use the tabs to see **To find**, **Found**, **Misplaced**, **Unknown codes**, **Arrived late** (only when there are some) or **All**. Each column can be sorted and filtered like any [table](help:working-with-tables).

While the stocktake is in progress:

- press **Found** beside an object to tick it, or **Undo** to take the tick off
- select several and press **Mark as found** or **Not found after all**
- choose **Found in** first to record which shelf or box you are checking; it starts as the stocktake's own location

An object marked **Not on list** was not recorded in this location when the stocktake started, but someone found it here.

## Phones

**Phones** lists each phone that has worked on the stocktake, who used it, when it last checked in and whether it still holds scans that have not been sent (**waiting**). A phone holding scans is usually offline: ask the person to connect and open the scan page. It turns red when its scans have waited longer than the limit in [Settings, Stocktake](help:settings-stocktake), and it notes a phone whose clock is out.

![A stocktake on a phone](screen:phone-stocktake)

## Finishing

Press **Finish stocktake** when everyone is done. The dialog shows the totals and, if any phone still holds waiting scans, lists them, because scans that arrive after you finish are not counted. You can wait, or press **Finish anyway**.

## Scans that arrive late

A scan that reaches the server after the stocktake finished or was cancelled, usually from a phone that was offline, is kept but not counted. The **Arrived late** tab lists these with who made them, where and when. If an object marked Missing by this stocktake was really there, press **Mark as found** beside it: this clears its Missing badge and moves it to where it was scanned, with a note in its history. Late scans are also in the CSV and the printed report.

## Misplaced objects

An object is misplaced when it was found somewhere other than its recorded location or a place inside it. Finding an object in the store room when it is recorded on a shelf in that store room is fine; finding it on another shelf, or finding an object from another room, is misplaced.

In the **Misplaced** tab, select the objects and press:

- **Update location** to move them to where they were found. This writes their normal movement history, with the stocktake number as the reason.
- **Leave as recorded** to clear the flag, for example when the object was only out for a moment.

You can review misplaced objects during the stocktake or after it finishes.

## Exports

**CSV** downloads every object with its result, locations, who found it, condition and note, then the unknown codes, then any scans that arrived late. **Print or PDF** opens the [printable report](help:stocktake-report).

## Details and history

Change the name and notes under **Details**. **History** lists when the stocktake started, finished, was exported or printed, and when locations were updated.
