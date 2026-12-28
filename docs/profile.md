# Designer profile and account settings

After creating the authentication role, apply the extra column permissions before restarting the API. From the project root run the following command.

```sh
docker compose exec -T db psql -U trapbuti < backend/prisma/profile-role.sql
```

Open Settings to edit your full name, optional company or shop and WhatsApp number. Indian ten-digit mobile numbers are saved with +91. International numbers need the country code preceded by +. Your sign-in email remains read-only.

The dashboard saves changes to language and theme to your designer account. On initial use the existing database preferences take precedence over browser-only settings. Select your preferred options once if needed. Other devices read your saved preferences when the dashboard loads.

Choose Change password, enter your current password and confirm a different password of 12 to 128 characters. All sessions are signed out and unused password reset codes are invalidated. Use the new password to sign in. Profile edits and password changes write audit events.

For integration tests use an isolated migrated database ending in _test with the authentication and profile grants, NODE_ENV=test and a private TEST_MAIL_DIR. Run the API and frontend with APP_ORIGIN pointing to the local frontend. From backend run node test/auth.mjs with the same test environment.
