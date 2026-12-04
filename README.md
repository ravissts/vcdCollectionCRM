# Interior CRM

Interior CRM manages sales leads, interior requirements, team members, and Excel lead imports.

## Local development

- Backend in `crmBackend`. Run `npm ci`, configure `MONGO_URI`, `JWT_SECRET`, and `PORT` in a local `.env` file, then run `npm run dev`.
- Frontend in `crmFrontend`. Run `npm ci`, set `VITE_API_URL` in a local `.env` file to the backend URL ending in `/api`, then run `npm run dev`.

To create the initial Admin, set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` locally and run `node src/seedAdmin.js` from `crmBackend`.
