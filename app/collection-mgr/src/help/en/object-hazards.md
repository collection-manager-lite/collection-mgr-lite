---
title: Hazardous objects
summary: Flagging objects that need special handling, the warning staff see, and the hazard icon on labels.
section: Everyday tasks
order: 5.2
---
Some objects can hurt the people who handle them: asbestos in an old heater, radium paint on a clock dial, arsenic on taxidermy, a firearm, a leaking battery. Flag these so everyone who opens the record or picks up the object is warned first.

## Flagging an object

1. Open the object and choose **Edit**.
2. Under **Handling**, tick every hazard that applies. An object can have as many as it needs.
3. Add **Handling notes** for anything specific to this object, for example "radium paint on the dial; keep handling short".
4. Choose **Save record**.

![The Handling section of the edit page, with two hazards ticked and handling notes](screen:object-edit-handling)

To clear the warning, untick every hazard and save. Every change is kept in the change log on the History tab.

## What people see

- **On the record:** a yellow **Warning: Hazardous object** box at the top of the page, for every user who can open it. It lists each hazard with its handling note from the Hazard types list, then the object's own handling notes. A **Hazardous** badge sits beside the status.

![The warning at the top of a hazardous object's record](screen:object-hazard-warning)
- **On the Summary tab:** the **Handling** card lists the hazards and notes, and the hazard icon shows beside the barcode.
- **On the Objects page:** a small warning triangle before the title and a **Hazards** column. Use the filter in the Hazards column heading to show objects with **Any hazard**, with **No hazards**, or with one hazard type, such as Asbestos. The **Hazardous** button above the list is a shortcut for Any hazard. Exports and label printing from the list follow the same filter, so you can print labels for every hazardous object at once.
- **On labels:** a yellow warning triangle on the left of the label, on every label sheet, with or without the QR code. See [Barcode labels](help:object-labels).

Hazards are for staff. They are never shown on the public website or in the open API, even when the object is Public.

## Hazard types

The list of hazards is a pick list that Admins look after in **Settings**, **Pick lists**, **Hazard types**. It starts with common museum hazards, such as asbestos, lead, arsenic or pesticide residue, mercury, radioactive (ionising) material, firearms and ammunition, cellulose nitrate film, sharp, heavy and fragile objects. Each type has a short **handling note** that appears in the warning. See [Pick lists](help:settings-pick-lists).

![Settings, Pick lists showing the Hazard types with their handling notes](screen:settings-hazard-types)

The starting notes are general reminders, not safety advice for a particular object. Follow your organisation's work health and safety procedures, and get specialist advice for asbestos, radioactive material, firearms and unknown chemicals.

## Importing and exporting

CSV files have a `hazards` column (names separated by semicolons, for example `Asbestos; Lead`) and a `hazard_note` column. JSON files have `hazards` and `hazardNote`. Names are matched to the Hazard types list, and new names are added to it. The eHive importer puts eHive's **Handling details** into handling notes, and a **Hazards** column can be mapped to hazard types.
