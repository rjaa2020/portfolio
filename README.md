# Rahul Jain — Portfolio

Personal site built with [Astro](https://astro.build), including writing, research, and experience pages plus semantic site search.

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build to dist/
npm run test     # run vitest suite
```

## Branches & deploys

Every branch deploys automatically, each to its own URL:

- `main` deploys to the repo's GitHub Pages root (`rjaa2020.github.io/portfolio/`).
- Any other branch deploys to `rjaa2020.github.io/portfolio/{branch}/` (e.g. `dev` -> `/portfolio/dev/`).

Pushing to any branch triggers `.github/workflows/deploy-portfolio.yml`, which discovers every branch on the repo, builds each one with the right base path, and republishes the combined site via GitHub Pages. To remove a branch's deployed preview, delete the branch and manually re-run the workflow from the Actions tab (deletion alone doesn't trigger a redeploy).

See `HOW_TO_ADD_A_POST.md` for adding writing posts and `TESTING.md` for the search test suite.
