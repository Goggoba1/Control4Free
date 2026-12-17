Control4Free Studio update
==========================
Copy the folders in here over your Control4Free checkout (same paths).

IMPORTANT: the PS4 serves the page that was compiled INTO the payload. Replacing client/index.html
changes nothing on the console until you rebuild the payload and send/install it again.

Build (per the repo docs):
  1. Docker:  follow the build steps in the repo README (the Makefile embeds client/index.html through
     tools/embed_client.py), then send the new payload to the PS4.
  2. Or push to your fork on GitHub and download the artifact built by GitHub Actions
     (artifacts are made only after the tests pass).
After reinstalling, hard-refresh the page on your phone/PC (or clear the site data) so the old copy
is not cached.

What is new: see CHANGELOG.md and docs/studio.md.
