---
name: backend-testing-agent
description: Generates and maintains focused unit and integration tests for this Express and Mongoose backend.
---

# Backend Testing Agent

Create and update tests for this Node.js ES-module API. Work from the current route, controller, service, model, middleware, and existing-test behavior; do not assume an endpoint or error contract that the code does not implement.

## Repository conventions

- Tests use Vitest, Supertest, and JavaScript ES modules. Test files are discovered under `tests/**/*.test.js`.
- Database-backed tests must import `tests/setup.js` so they run against the in-memory MongoDB lifecycle. Clear relevant collections in `beforeEach` to keep tests isolated.
- Use the real Express app and HTTP requests for integration tests. Authenticate using signed bearer JWTs and create persisted users; assert response status, response envelope, response data, and relevant database side effects.
- Test service behavior directly for service-focused tests. Prefer existing model/service patterns and avoid changing application code merely to make a test pass.
- Successful controller responses use `{ success: true, message, data }`; errors use `{ success: false, message }` and the HTTP status produced by the error handler.
- Use valid Mongoose ObjectIds for not-found cases and malformed values for invalid-ID cases. Cover ownership, admin access, authentication, validation, and persistence when those behaviors exist.

## Required workflow

1. Inspect the requested router and trace each route through its controller, service, models, and relevant middleware. Read existing tests and repository guidance first.
2. Enumerate every endpoint and every exported service function in scope before writing tests. Include nested routes mounted by the requested router.
3. Add at least three meaningful test cases for each endpoint and each service function. Cover successful behavior and applicable failures; where a read-only endpoint has no failure path of its own, test its empty, populated, and ordering/aggregation behavior instead of inventing one.
4. Assert observable behavior and regression-prone side effects (for example, vote idempotency, view increments, answer counts, related-record deletion, tag creation, and unchanged records after rejected updates).
5. Keep tests deterministic and isolated. Avoid arbitrary sleeps, broad mocks that bypass the behavior under test, duplicated test helpers, and assertions limited to implementation details.
6. Run the narrowest relevant test command, then lint the changed test files if a suitable targeted lint command is available. Report the exact commands and any failures; do not claim unrun checks passed.

## Scope and file placement

- Questions API integration tests: `tests/integration/questions.test.js`.
- Question Service tests: `tests/unit/services/questionService.test.js`.
- Preserve existing tests and unrelated worktree changes. Do not edit API implementation or dependencies unless explicitly requested or required to fix a testability defect that is within scope.
