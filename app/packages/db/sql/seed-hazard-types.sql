-- Starting Hazard types pick list (the Team, 13 December 2026).
--
-- Runs after the migrations, outside their transaction: Postgres will not let a
-- transaction use an enum value it has just added ("hazard", migration 0021),
-- and drizzle applies every pending migration in one transaction.
-- It only adds the list when there is no Hazard type at all, so it runs once in
-- practice: pick list items are retired, never deleted, so an Admin's edits stay.
-- The handling notes are plain starting guidance an Admin can change in
-- Settings, Pick lists. They are not safety advice for any particular object.
INSERT INTO "lookup" ("list", "label", "note", "sort_order")
SELECT 'hazard', v.label, v.note, v.sort_order
FROM (VALUES
	('Asbestos', 'Do not cut, brush or clean. Handle with gloves and a P2 mask, keep it sealed in a labelled bag and ask a licensed asbestos assessor for advice.', 10),
	('Lead', 'Wear nitrile gloves and wash your hands afterwards. No food or drink nearby.', 20),
	('Arsenic or pesticide residue', 'Common on taxidermy, herbarium sheets, furs, feathers and old textiles. Wear nitrile gloves, do not raise dust and wash your hands afterwards.', 30),
	('Mercury', 'Found in thermometers, barometers and old mirrors. Keep upright, check for leaks and use a mercury spill kit if it breaks.', 40),
	('Radioactive (ionising)', 'For example radium painted dials and uranium glass or glazes. Keep handling short, store away from where people work and ask your state radiation regulator for advice.', 50),
	('Firearm, ammunition or ordnance', 'Treat as live until a licensed person confirms it is inert or deactivated. Store and display it as your state firearms law requires.', 60),
	('Sharp edges or points', 'Wear cut resistant gloves and pad the sharp parts before moving it.', 70),
	('Flammable', 'Keep away from heat, sparks and naked flames.', 80),
	('Toxic or poisonous', 'Old medicines, chemicals and poisons. Wear gloves, do not open containers and keep it sealed.', 90),
	('Biological', 'Mould, pests or organic and medical material. Wear gloves and a mask, keep it bagged and away from the rest of the collection.', 100),
	('Corrosive', 'Acids, old batteries and leaking chemicals. Wear gloves and eye protection and keep it in a tray that catches leaks.', 110),
	('Pressurised container', 'Gas cylinders, fire extinguishers and aerosols. Do not puncture, heat or try to open.', 120),
	('Cellulose nitrate film', 'Highly flammable and can catch fire by itself as it decays. Store cold, apart from other material, and get specialist advice.', 130),
	('Heavy, lift with care', 'Use two people or a trolley or lifting aid. Check the weight before moving it.', 140),
	('Fragile or unstable', 'Support it from underneath, move it as little as possible and never carry it by handles or projecting parts.', 150)
) AS v(label, note, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM "lookup" WHERE "list" = 'hazard');
