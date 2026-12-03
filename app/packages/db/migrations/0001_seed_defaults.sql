-- Starting values only. Every list below can be changed by an Admin later.

-- Intake: where new objects go until someone moves them.
INSERT INTO "location" ("name", "kind", "description", "sort_order")
VALUES ('Intake', 'storage', 'New arrivals wait here until they are moved. Rename it to suit you.', 10);
--> statement-breakpoint
INSERT INTO "setting" ("key", "value")
SELECT 'records', jsonb_build_object('intakeLocationId', id) FROM "location" WHERE "name" = 'Intake' LIMIT 1;
--> statement-breakpoint
INSERT INTO "lookup" ("list", "label", "sort_order") VALUES
	('condition', 'Good', 10),
	('condition', 'Fair', 20),
	('condition', 'Poor', 30),
	('object_type', 'Artwork', 10),
	('object_type', 'Ceramic', 20),
	('object_type', 'Clothing and textile', 30),
	('object_type', 'Document', 40),
	('object_type', 'Furniture', 50),
	('object_type', 'Photograph', 60),
	('object_type', 'Tool or equipment', 70),
	('object_type', 'Other', 900),
	('material', 'Ceramic', 10),
	('material', 'Glass', 20),
	('material', 'Leather', 30),
	('material', 'Metal', 40),
	('material', 'Paper', 50),
	('material', 'Plastic', 60),
	('material', 'Stone', 70),
	('material', 'Textile', 80),
	('material', 'Wood', 90),
	('restricted_reason', 'Aboriginal and Torres Strait Islander cultural material', 10),
	('restricted_reason', 'Culturally sensitive', 20),
	('restricted_reason', 'Donor condition', 30),
	('restricted_reason', 'Privacy', 40),
	('restricted_reason', 'Security', 50),
	('exit_reason', 'Return to owner', 10),
	('exit_reason', 'Deaccession and disposal', 20),
	('exit_reason', 'Transfer to another collection', 30),
	('exit_reason', 'Loan out', 40),
	('acquisition_method', 'Donation', 10),
	('acquisition_method', 'Purchase', 20),
	('acquisition_method', 'Bequest', 30),
	('acquisition_method', 'Field collection', 40),
	('acquisition_method', 'Transfer', 50),
	('entry_reason', 'Potential acquisition', 10),
	('entry_reason', 'Enquiry', 20),
	('entry_reason', 'Loan in', 30);
