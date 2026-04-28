ALTER TABLE "users" ADD COLUMN "email" varchar(254);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_hash" varchar(255);--> statement-breakpoint
UPDATE "users"
SET
	"email" = lower("username") || '-' || substring("id"::text from 1 for 8) || '@legacy.meowlab.local',
	"password_hash" = '$argon2id$v=19$m=65536,t=2,p=1$L72gG3ZNllM9MCN4oqpu2fjkUA5QRvdtf0cXUVKshBk$KShNHL+gn7lSPe23lu8Y4GSBPJKW0aNQAkGaaWkk1/8'
WHERE "email" IS NULL OR "password_hash" IS NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree ("email");
