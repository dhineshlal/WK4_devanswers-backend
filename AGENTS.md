## Project architecture

- This is a Node.js ES-module API built with Express 5 and Mongoose.
- `main.js` loads environment variables, connects to MongoDB through `db.js`, then starts the HTTP server in `server.js`. `src/app.js` configures middleware and exports the Express app.
- Requests are mounted under `/api`. `src/routes/index.js` mounts the auth and tag routers; route handlers delegate to controllers, and controllers call services for database operations and business logic. Keep HTTP response formatting in controllers and Mongoose operations in services.
- Successful controller responses use `{ success: true, message, data }`. Use `createAppError` for errors that need an HTTP status; `src/middleware/errorHandler.js` formats failures as `{ success: false, message }` and includes a stack only in development.
- Authentication uses bearer JWTs. `userService.js` hashes passwords with bcrypt and issues tokens; `authHandler.js` verifies tokens and places the authenticated user's `id` and `isAdmin` on `req.user`.
- Mongoose models are in `src/models/`. Questions reference users and tags, answers reference a question and user, and vote arrays contain user IDs. Preserve these references and field names when implementing related operations.
- `src/routes/questions.js` and `src/routes/answers.js` are placeholders and are not currently mounted. To expose those APIs, implement their routes and explicitly mount them through `src/routes/index.js`.

## Commands

- Start: `npm start`
- Development server with nodemon: `npm run dev`
- Populate the database: `npm run populate`
- Run tests: `npm test`
- Run one test file: `npm test -- tests/<file>.test.js`

Vitest runs in Node, discovers `tests/**/*.test.js`, disables file parallelism, and allows extended MongoDB setup timeouts. `tests/setup.js` provides an in-memory MongoDB lifecycle, but it is not configured as a Vitest `setupFiles` entry; import it from database-backed test files or explicitly configure it before relying on its hooks.

`npm run populate` deletes existing users, questions, answers, and tags before inserting the seed data. It requires `MONGODB_URI`; the server also uses `PORT`, `JWT_SECRET`, and `JWT_EXPIRATION` from the environment.
