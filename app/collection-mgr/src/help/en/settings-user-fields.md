---
title: User fields
summary: Add as many extra fields as you need to objects, collections and stories, and choose where they show and who sees them.
section: Admin guide
order: 74
---
User fields hold information the standard record does not cover, such as a former owner, a donor's reference or the date an object was last exhibited. There is no limit on how many you add. Only Admins can manage them, in **Settings, User fields**.

## Add a field

Choose **Add field** and fill in:

- **Name:** the label staff see on the record. It is also the column heading in CSV files, so two active fields on the same kind of record cannot share a name.
- **Description:** a short hint shown under the field on the edit form, so everyone fills it in the same way.
- **Data type:** Text (one line), Long text (several lines), Number, Date, Yes/No (a tick box), Pick list (you type the choices, one per line) or Web link.
- **Required:** staff must fill it in before they can save the edit form. CSV and JSON imports are not held back by it. Yes/No fields cannot be required.
- **Record:** Objects, Collections or Stories. This is fixed once the field is added.
- **Page section:** where the field sits. On objects: Core record, Size, Condition, More fields, How it came in or Staff notes. On collections: Details or More fields. On stories: Details (with the title and storyteller) or More fields (after the story text). The field shows in that card on the record, in the same part of the edit form, and next to the matching details on the website.
- **Restricted (Admins only):** only Admins see and edit it, in the app and in exports. A restricted field never goes on the website or the open API.
- **Show on website** and **Show in the open API:** shown on Public records when the website is next published, or in the open API when it is switched on. Each switch is separate.

Each field gets a permanent system id, such as **UF-0001**. It never changes, so renaming a field does not break CSV or JSON files or anyone using the open API.

## Change, reorder or retire

- Choose a field's name or **Edit** to change it. The data type can only change while no record holds a value; after that, add a new field instead.
- Use the arrows to change the order of fields within a section.
- **Retire** hides a field from records, forms, the website and the API. Values already entered are kept and come back when you **Restore** it. Nothing is ever deleted.

## The old custom fields

Before user fields there were three fixed text fields and two date fields. Any of them that had a label or held a value became a user field in the **More fields** section, with its values, hint and website switch. Old CSV columns such as custom_text_1 and old JSON files still import into the field that replaced them.
