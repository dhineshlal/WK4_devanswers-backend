import '../setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app.js';
import Answer from '../../src/models/Answer.js';
import Question from '../../src/models/Question.js';
import Tag from '../../src/models/Tag.js';
import User from '../../src/models/User.js';

process.env.JWT_SECRET = 'questions-integration-test-secret';

let author;
let tag;
let token;

const createToken = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);

const createQuestion = (overrides = {}) => Question.create({
    title: 'Question title',
    description: 'Question description',
    author: author._id,
    ...overrides,
});

beforeEach(async () => {
    await Promise.all([
        Answer.deleteMany({}),
        Question.deleteMany({}),
        Tag.deleteMany({}),
        User.deleteMany({}),
    ]);

    author = await User.create({
        name: 'Question Author',
        email: 'author@example.com',
        password: 'password',
    });
    tag = await Tag.create({ name: 'javascript' });
    token = createToken(author);
});

describe('GET /api/questions', () => {
    it('returns an empty list when there are no questions', async () => {
        const response = await request(app).get('/api/questions');

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data).toEqual([]);
    });

    it('populates authors and tags and includes answer counts', async () => {
        const question = await createQuestion({ tags: [tag._id] });
        await Answer.create([
            { questionId: question._id, answerText: 'First answer', author: author._id },
            { questionId: question._id, answerText: 'Second answer', author: author._id },
        ]);

        const response = await request(app).get('/api/questions');

        expect(response.status).toBe(200);
        expect(response.body.data[0].author.name).toBe('Question Author');
        expect(response.body.data[0].tags[0].name).toBe('javascript');
        expect(response.body.data[0].answerCount).toBe(2);
    });

    it('orders questions from newest to oldest', async () => {
        const older = await createQuestion({ createdAt: new Date('2024-01-01') });
        const newer = await createQuestion({ createdAt: new Date('2025-01-01') });

        const response = await request(app).get('/api/questions');

        expect(response.status).toBe(200);
        expect(response.body.data.map(({ _id }) => _id)).toEqual([
            String(newer._id),
            String(older._id),
        ]);
    });
});

describe('GET /api/questions/:id', () => {
    it('returns populated question details and increments views', async () => {
        const question = await createQuestion({ tags: [tag._id] });
        await Answer.create({
            questionId: question._id,
            answerText: 'Helpful answer',
            author: author._id,
        });

        const response = await request(app).get(`/api/questions/${question._id}`);

        expect(response.status).toBe(200);
        expect(response.body.data.author.name).toBe('Question Author');
        expect(response.body.data.tags[0].name).toBe('javascript');
        expect(response.body.data.answers[0].answerText).toBe('Helpful answer');
        expect(response.body.data.answers[0].author.name).toBe('Question Author');
        expect(response.body.data.views).toBe(1);
    });

    it('rejects a malformed question ID', async () => {
        const response = await request(app).get('/api/questions/not-an-id');

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
    });

    it('returns not found for a valid ID with no matching question', async () => {
        const response = await request(app).get(`/api/questions/${new Question()._id}`);

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
    });
});

describe('GET /api/questions/:id/answers', () => {
    it('returns answers with populated authors in newest-first order', async () => {
        const question = await createQuestion();
        await Answer.create([
            {
                questionId: question._id,
                answerText: 'Older answer',
                author: author._id,
                createdAt: new Date('2024-01-01'),
            },
            {
                questionId: question._id,
                answerText: 'Newer answer',
                author: author._id,
                createdAt: new Date('2025-01-01'),
            },
        ]);

        const response = await request(app).get(`/api/questions/${question._id}/answers`);

        expect(response.status).toBe(200);
        expect(response.body.data.map(({ answerText }) => answerText))
            .toEqual(['Newer answer', 'Older answer']);
        expect(response.body.data[0].author.name).toBe('Question Author');
    });

    it('returns an empty list when a question has no answers', async () => {
        const question = await createQuestion();

        const response = await request(app).get(`/api/questions/${question._id}/answers`);

        expect(response.status).toBe(200);
        expect(response.body.data).toEqual([]);
    });

    it('rejects malformed IDs and reports a missing question', async () => {
        const invalidResponse = await request(app).get('/api/questions/not-an-id/answers');
        const missingResponse = await request(app)
            .get(`/api/questions/${new Question()._id}/answers`);

        expect(invalidResponse.status).toBe(400);
        expect(missingResponse.status).toBe(404);
    });
});

describe('POST /api/questions/:id/answers', () => {
    it('creates an answer for the authenticated user and trims its text', async () => {
        const question = await createQuestion();

        const response = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ answerText: '  A useful answer  ' });

        expect(response.status).toBe(201);
        expect(response.body.data.answerText).toBe('A useful answer');
        expect(response.body.data.author.name).toBe('Question Author');
        expect(await Answer.countDocuments({ questionId: question._id })).toBe(1);
    });

    it('requires authentication', async () => {
        const question = await createQuestion();

        const response = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .send({ answerText: 'Answer text' });

        expect(response.status).toBe(401);
        expect(await Answer.countDocuments()).toBe(0);
    });

    it('rejects blank answer text and a missing question', async () => {
        const question = await createQuestion();
        const invalidResponse = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ answerText: '   ' });
        const missingResponse = await request(app)
            .post(`/api/questions/${new Question()._id}/answers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ answerText: 'Answer text' });

        expect(invalidResponse.status).toBe(400);
        expect(missingResponse.status).toBe(404);
        expect(await Answer.countDocuments()).toBe(0);
    });
});

describe('POST /api/questions', () => {
    it('creates a question with existing and newly created tags', async () => {
        const response = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({
                title: '  New question  ',
                description: '  Question details  ',
                tags: ['javascript', 'nodejs'],
            });

        expect(response.status).toBe(201);
        expect(response.body.data.title).toBe('New question');
        expect(response.body.data.description).toBe('Question details');
        expect(response.body.data.author.name).toBe('Question Author');
        expect(response.body.data.tags.map(({ name }) => name)).toEqual(['javascript', 'nodejs']);
        expect(await Tag.countDocuments()).toBe(2);
    });

    it('requires authentication', async () => {
        const response = await request(app)
            .post('/api/questions')
            .send({ title: 'Question', description: 'Details' });

        expect(response.status).toBe(401);
        expect(await Question.countDocuments()).toBe(0);
    });

    it('rejects missing required text and malformed tag input', async () => {
        const missingTextResponse = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Question', description: '   ' });
        const invalidTagsResponse = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Question', description: 'Details', tags: 'javascript' });

        expect(missingTextResponse.status).toBe(400);
        expect(invalidTagsResponse.status).toBe(400);
        expect(await Question.countDocuments()).toBe(0);
    });
});

describe('PUT /api/questions/:id', () => {
    it('allows the owner to update and trim question fields', async () => {
        const question = await createQuestion();

        const response = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ title: '  Updated title  ' });

        expect(response.status).toBe(200);
        expect(response.body.data.title).toBe('Updated title');
        expect(response.body.data.description).toBe('Question description');
    });

    it('allows an admin to update a question', async () => {
        const question = await createQuestion();
        const admin = await User.create({
            name: 'Admin User',
            email: 'admin@example.com',
            password: 'password',
            isAdmin: true,
        });

        const response = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${createToken(admin)}`)
            .send({ description: 'Admin updated this' });

        expect(response.status).toBe(200);
        expect(response.body.data.description).toBe('Admin updated this');
    });

    it('rejects unauthenticated, unauthorized, and invalid updates', async () => {
        const question = await createQuestion();
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });
        const unauthenticatedResponse = await request(app)
            .put(`/api/questions/${question._id}`)
            .send({ title: 'Unauthorized' });
        const forbiddenResponse = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${createToken(otherUser)}`)
            .send({ title: 'Unauthorized' });
        const invalidResponse = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ author: author._id });

        expect(unauthenticatedResponse.status).toBe(401);
        expect(forbiddenResponse.status).toBe(403);
        expect(invalidResponse.status).toBe(400);
        expect((await Question.findById(question._id)).title).toBe('Question title');
    });
});

describe('DELETE /api/questions/:id', () => {
    it('lets the owner delete a question and its answers', async () => {
        const question = await createQuestion();
        await Answer.create({
            questionId: question._id,
            answerText: 'Answer to delete',
            author: author._id,
        });

        const response = await request(app)
            .delete(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(await Question.countDocuments()).toBe(0);
        expect(await Answer.countDocuments()).toBe(0);
    });

    it('lets an admin delete a question', async () => {
        const question = await createQuestion();
        const admin = await User.create({
            name: 'Admin User',
            email: 'admin@example.com',
            password: 'password',
            isAdmin: true,
        });

        const response = await request(app)
            .delete(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${createToken(admin)}`);

        expect(response.status).toBe(200);
        expect(await Question.findById(question._id)).toBeNull();
    });

    it('rejects unauthenticated and non-owner deletion', async () => {
        const question = await createQuestion();
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });
        const unauthenticatedResponse = await request(app)
            .delete(`/api/questions/${question._id}`);
        const forbiddenResponse = await request(app)
            .delete(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${createToken(otherUser)}`);

        expect(unauthenticatedResponse.status).toBe(401);
        expect(forbiddenResponse.status).toBe(403);
        expect(await Question.findById(question._id)).not.toBeNull();
    });
});

describe('POST /api/questions/:id/upvote', () => {
    it('adds the authenticated user to the upvotes', async () => {
        const question = await createQuestion();

        const response = await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.data.upvotes).toContain(String(author._id));
        expect(response.body.data.voteCount).toBe(1);
    });

    it('does not count the same user upvoting more than once', async () => {
        const question = await createQuestion();
        const firstResponse = await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);
        const repeatedResponse = await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(firstResponse.status).toBe(200);
        expect(repeatedResponse.body.data.upvotes).toHaveLength(1);
        expect(repeatedResponse.body.data.voteCount).toBe(1);
    });

    it('requires authentication and reports invalid or missing IDs', async () => {
        const question = await createQuestion();
        const unauthenticatedResponse = await request(app)
            .post(`/api/questions/${question._id}/upvote`);
        const invalidResponse = await request(app)
            .post('/api/questions/not-an-id/upvote')
            .set('Authorization', `Bearer ${token}`);
        const missingResponse = await request(app)
            .post(`/api/questions/${new Question()._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(unauthenticatedResponse.status).toBe(401);
        expect(invalidResponse.status).toBe(400);
        expect(missingResponse.status).toBe(404);
    });
});

describe('POST /api/questions/:id/downvote', () => {
    it('adds the authenticated user to the downvotes', async () => {
        const question = await createQuestion();

        const response = await request(app)
            .post(`/api/questions/${question._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.data.downvotes).toContain(String(author._id));
        expect(response.body.data.voteCount).toBe(-1);
    });

    it('does not count the same user downvoting more than once', async () => {
        const question = await createQuestion();
        const firstResponse = await request(app)
            .post(`/api/questions/${question._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);
        const repeatedResponse = await request(app)
            .post(`/api/questions/${question._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(firstResponse.status).toBe(200);
        expect(repeatedResponse.body.data.downvotes).toHaveLength(1);
        expect(repeatedResponse.body.data.voteCount).toBe(-1);
    });

    it('switches an upvote and rejects invalid or missing IDs', async () => {
        const question = await createQuestion();
        await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);
        const switchedResponse = await request(app)
            .post(`/api/questions/${question._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);
        const invalidResponse = await request(app)
            .post('/api/questions/not-an-id/downvote')
            .set('Authorization', `Bearer ${token}`);
        const missingResponse = await request(app)
            .post(`/api/questions/${new Question()._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(switchedResponse.status).toBe(200);
        expect(switchedResponse.body.data.upvotes).toHaveLength(0);
        expect(switchedResponse.body.data.downvotes).toContain(String(author._id));
        expect(switchedResponse.body.data.voteCount).toBe(-1);
        expect(invalidResponse.status).toBe(400);
        expect(missingResponse.status).toBe(404);
    });
});
