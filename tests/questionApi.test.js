import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import Answer from '../src/models/Answer.js';
import Question from '../src/models/Question.js';
import Tag from '../src/models/Tag.js';
import User from '../src/models/User.js';

process.env.JWT_SECRET = 'question-api-test-secret';

let author;
let tag;
let token;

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
    token = jwt.sign({ id: author._id }, process.env.JWT_SECRET);
});

describe('Questions API', () => {
    it('lists questions publicly with populated author and tags and answer counts', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
            tags: [tag._id],
        });
        await Answer.create([
            { questionId: question._id, answerText: 'First answer', author: author._id },
            { questionId: question._id, answerText: 'Second answer', author: author._id },
        ]);

        const response = await request(app).get('/api/questions');

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].author.name).toBe('Question Author');
        expect(response.body.data[0].tags[0].name).toBe('javascript');
        expect(response.body.data[0].answerCount).toBe(2);
    });

    it('gets a question publicly with all answers and increments its views', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
            tags: [tag._id],
        });
        await Answer.create({
            questionId: question._id,
            answerText: 'Helpful answer',
            author: author._id,
        });

        const response = await request(app).get(`/api/questions/${question._id}`);
        const secondResponse = await request(app).get(`/api/questions/${question._id}`);

        expect(response.status).toBe(200);
        expect(response.body.data.author.name).toBe('Question Author');
        expect(response.body.data.tags[0].name).toBe('javascript');
        expect(response.body.data.answers).toHaveLength(1);
        expect(response.body.data.answers[0].answerText).toBe('Helpful answer');
        expect(response.body.data.answers[0].author.name).toBe('Question Author');
        expect(response.body.data.views).toBe(1);
        expect(secondResponse.body.data.views).toBe(2);
        expect((await Question.findById(question._id)).views).toBe(2);
    });

    it('returns 404 when a valid question ID does not exist', async () => {
        const missingId = new Question()._id;
        const response = await request(app).get(`/api/questions/${missingId}`);

        expect(response.status).toBe(404);
        expect(response.body.success).toBe(false);
    });

    it('rejects malformed question IDs', async () => {
        const response = await request(app).get('/api/questions/not-an-id');

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
    });

    it('creates an authenticated question using existing tag names', async () => {
        const response = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({
                title: 'New question',
                description: 'Question details',
                tags: 'javascript',
            });

        expect(response.status).toBe(201);
        expect(response.body.data.title).toBe('New question');
        expect(response.body.data.author.name).toBe('Question Author');
        expect(response.body.data.tags[0].name).toBe('javascript');
        expect(await Question.countDocuments()).toBe(1);
    });

    it('requires authentication to create a question', async () => {
        const response = await request(app)
            .post('/api/questions')
            .send({ title: 'New question', description: 'Question details' });

        expect(response.status).toBe(401);
        expect(await Question.countDocuments()).toBe(0);
    });

    it('creates missing tags and returns them populated on a new question', async () => {
        const response = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({
                title: 'New question',
                description: 'Question details',
                tags: 'javascript, nodejs',
            });

        expect(response.status).toBe(201);
        expect(response.body.data.tags.map(({ name }) => name)).toEqual(['javascript', 'nodejs']);
        expect(await Tag.countDocuments()).toBe(2);
        expect(await Question.countDocuments()).toBe(1);
        expect((await Question.findOne()).tags.map(String)).toContain(
            String((await Tag.findOne({ name: 'nodejs' }))._id),
        );
    });

    it('allows the question owner to update question fields', async () => {
        const question = await Question.create({
            title: 'Original title',
            description: 'Original description',
            author: author._id,
            tags: [tag._id],
        });

        const response = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ title: 'Updated title' });

        expect(response.status).toBe(200);
        expect(response.body.data.title).toBe('Updated title');
        expect(response.body.data.description).toBe('Original description');
        expect(String(response.body.data.author._id)).toBe(String(author._id));
    });

    it('updates tags from a comma-separated string and creates missing tags', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
            tags: [tag._id],
        });

        const response = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`)
            .send({ tags: 'javascript, nodejs, db' });

        expect(response.status).toBe(200);
        expect(response.body.data.tags.map(({ name }) => name))
            .toEqual(['javascript', 'nodejs', 'db']);
        const updatedQuestion = await Question.findById(question._id);
        const savedTags = await Tag.find({ name: { $in: ['javascript', 'nodejs', 'db'] } });
        expect(updatedQuestion.tags.map(String).sort())
            .toEqual(savedTags.map(({ _id }) => String(_id)).sort());
    });

    it('allows admins but rejects other users from updating a question', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });
        const otherToken = jwt.sign({ id: otherUser._id }, process.env.JWT_SECRET);

        const forbiddenResponse = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${otherToken}`)
            .send({ title: 'Unauthorized title' });

        expect(forbiddenResponse.status).toBe(403);

        const admin = await User.create({
            name: 'Admin User',
            email: 'admin@example.com',
            password: 'password',
            isAdmin: true,
        });
        const adminToken = jwt.sign({ id: admin._id }, process.env.JWT_SECRET);
        const adminResponse = await request(app)
            .put(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ title: 'Admin title' });

        expect(adminResponse.status).toBe(200);
        expect(adminResponse.body.data.title).toBe('Admin title');
    });

    it('deletes a question and its answers for the owner', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });
        await Answer.create({
            questionId: question._id,
            answerText: 'Answer to remove',
            author: author._id,
        });

        const response = await request(app)
            .delete(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(await Question.countDocuments()).toBe(0);
        expect(await Answer.countDocuments()).toBe(0);
    });

    it('rejects deletion by a non-owner', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });
        const otherToken = jwt.sign({ id: otherUser._id }, process.env.JWT_SECRET);

        const response = await request(app)
            .delete(`/api/questions/${question._id}`)
            .set('Authorization', `Bearer ${otherToken}`);

        expect(response.status).toBe(403);
        expect(await Question.countDocuments()).toBe(1);
    });

    it('upvotes a question once and switches a vote when the user downvotes', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });

        const upvoteResponse = await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);
        const repeatedUpvoteResponse = await request(app)
            .post(`/api/questions/${question._id}/upvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(upvoteResponse.status).toBe(200);
        expect(repeatedUpvoteResponse.body.data.upvotes).toHaveLength(1);
        expect(repeatedUpvoteResponse.body.data.voteCount).toBe(1);

        const downvoteResponse = await request(app)
            .post(`/api/questions/${question._id}/downvote`)
            .set('Authorization', `Bearer ${token}`);

        expect(downvoteResponse.status).toBe(200);
        expect(downvoteResponse.body.data.upvotes).toHaveLength(0);
        expect(downvoteResponse.body.data.downvotes).toHaveLength(1);
        expect(downvoteResponse.body.data.voteCount).toBe(-1);
    });

    it('lists answers publicly and creates an answer for an authenticated user', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });
        await Answer.create({
            questionId: question._id,
            answerText: 'Existing answer',
            author: author._id,
        });

        const listResponse = await request(app).get(`/api/questions/${question._id}/answers`);

        expect(listResponse.status).toBe(200);
        expect(listResponse.body.data).toHaveLength(1);
        expect(listResponse.body.data[0].author.name).toBe('Question Author');

        const createResponse = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ answerText: '  New answer  ' });

        expect(createResponse.status).toBe(201);
        expect(createResponse.body.data.answerText).toBe('New answer');
        expect(createResponse.body.data.author.name).toBe('Question Author');
        expect(await Answer.countDocuments({ questionId: question._id })).toBe(2);
    });

    it('requires authentication to create an answer and validates the answer text', async () => {
        const question = await Question.create({
            title: 'Question title',
            description: 'Question description',
            author: author._id,
        });

        const unauthenticatedResponse = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .send({ answerText: 'Answer' });
        const invalidAnswerResponse = await request(app)
            .post(`/api/questions/${question._id}/answers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ answerText: '   ' });

        expect(unauthenticatedResponse.status).toBe(401);
        expect(invalidAnswerResponse.status).toBe(400);
        expect(await Answer.countDocuments()).toBe(0);
    });
});
