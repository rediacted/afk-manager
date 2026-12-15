# Deployment

The workflow in `.github/workflows/pages.yml` deploys the repository root to GitHub Pages on pushes to `main`.

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **GitHub Actions**.
3. Open the **Actions** tab and check the latest **Deploy AFK Manager to GitHub Pages** run.
4. When the run succeeds, the site URL is shown in the workflow's deployment environment.

Before using account sign-in, configure `src/config.js` with a Supabase project URL and publishable key, and add the Pages URL to the Supabase Auth redirect allow-list.

The game client is intentionally not included. Add a client you are authorized to host at `game/index.html`.
