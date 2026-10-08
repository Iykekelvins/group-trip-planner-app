CREATE TABLE "login_code_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"ip" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "login_code_requests_email_idx" ON "login_code_requests" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "login_code_requests_ip_idx" ON "login_code_requests" USING btree ("ip","created_at");