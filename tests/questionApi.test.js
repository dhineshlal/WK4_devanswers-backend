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

    it('gets a question publicly with all answers and their authors', async () => {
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

        expect(response.status).toBe(200);
        expect(response.body.data.author.name).toBe('Question Author');
        expect(response.body.data.tags[0].name).toBe('javascript');
        expect(response.body.data.answers).toHaveLength(1);
        expect(response.body.data.answers[0].answerText).toBe('Helpful answer');
        expect(response.body.data.answers[0].author.name).toBe('Question Author');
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
                tags: ['javascript'],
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

    it('rejects question creation with unknown tags without creating the question', async () => {
        const response = await request(app)
            .post('/api/questions')
            .set('Authorization', `Bearer ${token}`)
            .send({
                title: 'New question',
                description: 'Question details',
                tags: ['not-a-tag'],
            });

        expect(response.status).toBe(400);
        expect(await Question.countDocuments()).toBe(0);
    });
});
