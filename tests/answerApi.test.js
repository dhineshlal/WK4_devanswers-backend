import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import Answer from '../src/models/Answer.js';
import Question from '../src/models/Question.js';
import Tag from '../src/models/Tag.js';
import User from '../src/models/User.js';

process.env.JWT_SECRET = 'answer-api-test-secret';

let author;
let authorToken;
let question;

const createToken = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET);

const createAnswer = (answerAuthor = author) => Answer.create({
    questionId: question._id,
    answerText: 'Original answer',
    author: answerAuthor._id,
});

beforeEach(async () => {
    await Promise.all([
        Answer.deleteMany({}),
        Question.deleteMany({}),
        Tag.deleteMany({}),
        User.deleteMany({}),
    ]);

    author = await User.create({
        name: 'Answer Author',
        email: 'author@example.com',
        password: 'password',
    });
    authorToken = createToken(author);
    question = await Question.create({
        title: 'Question title',
        description: 'Question description',
        author: author._id,
    });
});

describe('Answers API', () => {
    it('allows the answer owner to update answerText', async () => {
        const answer = await createAnswer();

        const response = await request(app)
            .put(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${authorToken}`)
            .send({ answerText: '  Updated answer  ' });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.data.answerText).toBe('Updated answer');
        expect(response.body.data.author.name).toBe('Answer Author');
    });

    it('allows admins to update answers and rejects updates by other users', async () => {
        const answer = await createAnswer();
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });
        const forbiddenResponse = await request(app)
            .put(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${createToken(otherUser)}`)
            .send({ answerText: 'Unauthorized update' });

        const admin = await User.create({
            name: 'Admin User',
            email: 'admin@example.com',
            password: 'password',
            isAdmin: true,
        });
        const adminResponse = await request(app)
            .put(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${createToken(admin)}`)
            .send({ answerText: 'Admin update' });

        expect(forbiddenResponse.status).toBe(403);
        expect(adminResponse.status).toBe(200);
        expect(adminResponse.body.data.answerText).toBe('Admin update');
    });

    it('rejects invalid update fields and empty answer text', async () => {
        const answer = await createAnswer();
        const invalidFieldResponse = await request(app)
            .put(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${authorToken}`)
            .send({ author: author._id });
        const emptyTextResponse = await request(app)
            .put(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${authorToken}`)
            .send({ answerText: '   ' });

        expect(invalidFieldResponse.status).toBe(400);
        expect(emptyTextResponse.status).toBe(400);
        expect((await Answer.findById(answer._id)).answerText).toBe('Original answer');
    });

    it('allows the answer owner or an admin to delete an answer', async () => {
        const ownerAnswer = await createAnswer();
        const ownerResponse = await request(app)
            .delete(`/api/answers/${ownerAnswer._id}`)
            .set('Authorization', `Bearer ${authorToken}`);

        const admin = await User.create({
            name: 'Admin User',
            email: 'admin@example.com',
            password: 'password',
            isAdmin: true,
        });
        const adminAnswer = await createAnswer();
        const adminResponse = await request(app)
            .delete(`/api/answers/${adminAnswer._id}`)
            .set('Authorization', `Bearer ${createToken(admin)}`);

        expect(ownerResponse.status).toBe(200);
        expect(adminResponse.status).toBe(200);
        expect(await Answer.countDocuments()).toBe(0);
    });

    it('rejects answer deletion by a non-owner', async () => {
        const answer = await createAnswer();
        const otherUser = await User.create({
            name: 'Other User',
            email: 'other@example.com',
            password: 'password',
        });

        const response = await request(app)
            .delete(`/api/answers/${answer._id}`)
            .set('Authorization', `Bearer ${createToken(otherUser)}`);

        expect(response.status).toBe(403);
        expect(await Answer.countDocuments()).toBe(1);
    });

    it('upvotes once and switches a vote when downvoted', async () => {
        const answer = await createAnswer();
        const upvoteResponse = await request(app)
            .post(`/api/answers/${answer._id}/upvote`)
            .set('Authorization', `Bearer ${authorToken}`);
        const repeatedUpvoteResponse = await request(app)
            .post(`/api/answers/${answer._id}/upvote`)
            .set('Authorization', `Bearer ${authorToken}`);

        expect(upvoteResponse.status).toBe(200);
        expect(repeatedUpvoteResponse.body.data.upvotes).toHaveLength(1);
        expect(repeatedUpvoteResponse.body.data.voteCount).toBe(1);

        const downvoteResponse = await request(app)
            .post(`/api/answers/${answer._id}/downvote`)
            .set('Authorization', `Bearer ${authorToken}`);

        expect(downvoteResponse.status).toBe(200);
        expect(downvoteResponse.body.data.upvotes).toHaveLength(0);
        expect(downvoteResponse.body.data.downvotes).toHaveLength(1);
        expect(downvoteResponse.body.data.voteCount).toBe(-1);
    });

    it('requires authentication and reports invalid or missing answer IDs', async () => {
        const answer = await createAnswer();
        const unauthenticatedResponse = await request(app)
            .post(`/api/answers/${answer._id}/upvote`);
        const invalidIdResponse = await request(app)
            .delete('/api/answers/not-an-id')
            .set('Authorization', `Bearer ${authorToken}`);
        const missingIdResponse = await request(app)
            .put(`/api/answers/${new Answer()._id}`)
            .set('Authorization', `Bearer ${authorToken}`)
            .send({ answerText: 'Updated answer' });

        expect(unauthenticatedResponse.status).toBe(401);
        expect(invalidIdResponse.status).toBe(400);
        expect(missingIdResponse.status).toBe(404);
    });
});
