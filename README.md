# DevAnswers Backend

A Node.js REST API for a developer Q&A application. It supports user registration and login, questions and answers, voting, and tag-based discovery. The API is built with Express 5 and MongoDB using Mongoose.

## Requirements

- Node.js and npm
- A running MongoDB instance

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file in the project root:

   ```dotenv
   MONGODB_URI=mongodb://127.0.0.1:27017/devanswers
   JWT_SECRET=replace-with-a-long-random-secret
   JWT_EXPIRATION=1d
   PORT=3000
   ```

   `MONGODB_URI`, `JWT_SECRET`, and `JWT_EXPIRATION` are required. `PORT` is optional and defaults to `3000`. Keep your secret values private.

3. Start the API:

   ```bash
   npm start
   ```

   For development with automatic restarts:

   ```bash
   npm run dev
   ```

The API will be available at `http://localhost:3000` unless you configure a different port.

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the API |
| `npm run dev` | Start the API with nodemon |
| `npm test` | Run the Vitest test suite |
| `npm run lint` | Run ESLint |
| `npm run populate` | Replace database contents with the provided seed data |

> **Warning:** `npm run populate` deletes all existing users, questions, answers, and tags in the configured database before inserting seed data. Use it only with a database you are prepared to overwrite.

## API

All endpoints are prefixed with `/api`. Requests and responses use JSON. Successful responses use the form `{ "success": true, "message": "...", "data": ... }`; errors use `{ "success": false, "message": "..." }`.

Endpoints marked **Bearer token required** require an `Authorization: Bearer <token>` header. Obtain a token from the login endpoint.

### Authentication

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a user |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT |

Example registration body:

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "choose-a-password"
}
```

Example login body:

```json
{
  "email": "ada@example.com",
  "password": "choose-a-password"
}
```

Use the returned `data.token` as the bearer token for protected endpoints.

### Questions and answers

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/questions` | Public | List questions |
| `GET` | `/api/questions/:id` | Public | Get a question and its answers; increments its view count |
| `POST` | `/api/questions` | Bearer token required | Create a question |
| `PUT` | `/api/questions/:id` | Bearer token required | Update a question (owner or admin) |
| `DELETE` | `/api/questions/:id` | Bearer token required | Delete a question and its answers (owner or admin) |
| `POST` | `/api/questions/:id/upvote` | Bearer token required | Upvote a question |
| `POST` | `/api/questions/:id/downvote` | Bearer token required | Downvote a question |
| `GET` | `/api/questions/:id/answers` | Public | List a question's answers |
| `POST` | `/api/questions/:id/answers` | Bearer token required | Add an answer |
| `PUT` | `/api/answers/:answerId` | Bearer token required | Update an answer (owner or admin) |
| `DELETE` | `/api/answers/:answerId` | Bearer token required | Delete an answer (owner or admin) |
| `POST` | `/api/answers/:answerId/upvote` | Bearer token required | Upvote an answer |
| `POST` | `/api/answers/:answerId/downvote` | Bearer token required | Downvote an answer |

Example question body:

```json
{
  "title": "How do JavaScript promises work?",
  "description": "I'm looking for an explanation of promise states.",
  "tags": "javascript, async"
}
```

`tags` is a comma-separated string. Creating a question creates any tag names that do not already exist.

Example answer body:

```json
{
  "answerText": "A promise represents the eventual result of an asynchronous operation."
}
```

### Tags

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/tags` | Public | List tags and their question counts |
| `GET` | `/api/tags/:tagId/questions` | Public | List questions for a tag |

## Development

The Postman collection is available at [`postman/devanswers-backend.postman_collection.json`](./postman/devanswers-backend.postman_collection.json). The application applies Helmet security headers, CORS, JSON body parsing, and a rate limit of 100 requests per IP per 15 minutes.
