CREATE TABLE "stocktake_device" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stocktake_device_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"stocktake_id" integer NOT NULL,
	"device_id" text NOT NULL,
	"user_id" text NOT NULL,
	"waiting" integer DEFAULT 0 NOT NULL,
	"oldest_waiting_at" timestamp with time zone,
	"clock_offset_ms" integer,
	"user_agent" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stocktake_device" ADD CONSTRAINT "stocktake_device_stocktake_id_stocktake_id_fk" FOREIGN KEY ("stocktake_id") REFERENCES "public"."stocktake"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stocktake_device" ADD CONSTRAINT "stocktake_device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stocktake_device_uq" ON "stocktake_device" USING btree ("stocktake_id","device_id","user_id");