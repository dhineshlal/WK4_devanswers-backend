import '../../setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import Answer from '../../../src/models/Answer.js';
import Question from '../../../src/models/Question.js';
import Tag from '../../../src/models/Tag.js';
import User from '../../../src/models/User.js';
import {
    createQuestionService,
    deleteQuestionService,
    getAllQuestionsService,
    getQuestionByIdService,
    updateQuestionService,
    voteQuestionService,
} from '../../../src/services/questionService.js';

let author;
let tag;

const createQuestion = (overrides = {}) => Question.create({
    title: 'Question title',
    description: 'Question description',
    author: author._id,
    ...overrides,
});

const ownerRequester = () => ({ id: author._id, isAdmin: false });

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
});

describe('getAllQuestionsService', () => {
    it('returns an empty list when there are no questions', async () => {
        await expect(getAllQuestionsService()).resolves.toEqual([]);
    });

    it('populates authors and tags and counts related answers', async () => {
        const question = await createQuestion({ tags: [tag._id] });
        await Answer.create([
            { questionId: question._id, answerText: 'First answer', author: author._id },
            { questionId: question._id, answerText: 'Second answer', author: author._id },
        ]);

        const result = await getAllQuestionsService();

        expect(result).toHaveLength(1);
        expect(result[0].author.name).toBe('Question Author');
        expect(result[0].tags[0].name).toBe('javascript');
        expect(result[0].answerCount).toBe(2);
    });

    it('sorts questions newest first', async () => {
        const older = await createQuestion({ createdAt: new Date('2024-01-01') });
        const newer = await createQuestion({ createdAt: new Date('2025-01-01') });

        const result = await getAllQuestionsService();

        expect(result.map(({ _id }) => String(_id)))
            .toEqual([String(newer._id), String(older._id)]);
    });
});

describe('getQuestionByIdService', () => {
    it('returns populated question and answers and increments views', async () => {
        const question = await createQuestion({ tags: [tag._id] });
        await Answer.create({
            questionId: question._id,
            answerText: 'Helpful answer',
            author: author._id,
        });

        const result = await getQuestionByIdService(String(question._id));

        expect(result.author.name).toBe('Question Author');
        expect(result.tags[0].name).toBe('javascript');
        expect(result.answers[0].answerText).toBe('Helpful answer');
        expect(result.answers[0].author.name).toBe('Question Author');
        expect(result.views).toBe(1);
    });

    it('rejects malformed IDs', async () => {
        await expect(getQuestionByIdService('not-an-id'))
            .rejects.toMatchObject({ message: 'Invalid question ID', statusCode: 400 });
    });

    it('reports a valid but missing ID', async () => {
        await expect(getQuestionByIdService(String(new Question()._id)))
            .rejects.toMatchObject({ message: 'Question not found', statusCode: 404 });
    });
});

describe('createQuestionService', () => {
    it('trims question text and creates missing tags', async () => {
        const result = await createQuestionService({
            title: '  New question  ',
            description: '  Details  ',
            tags: 'javascript, nodejs, javascript',
            author: author._id,
        });

        expect(result.title).toBe('New question');
        expect(result.description).toBe('Details');
        expect(result.tags.map(({ name }) => name)).toEqual(['javascript', 'nodejs']);
        expect(await Tag.countDocuments()).toBe(2);
    });

    it('creates a question with no tags when tags are omitted', async () => {
        const result = await createQuestionService({
            title: 'Question',
            description: 'Details',
            author: author._id,
        });

        expect(result.tags).toEqual([]);
        expect(await Question.countDocuments()).toBe(1);
    });

    it('rejects missing text and malformed tags without creating a question', async () => {
        await expect(createQuestionService({
            title: ' ',
            description: 'Details',
            author: author._id,
        })).rejects.toMatchObject({ message: 'Title and description are required', statusCode: 400 });
        await expect(createQuestionService({
            title: 'Question',
            description: 'Details',
            tags: ['javascript', ' '],
            author: author._id,
        })).rejects.toMatchObject({
            message: 'Tags must be a comma-separated string',
            statusCode: 400,
        });
        expect(await Question.countDocuments()).toBe(0);
    });
});

describe('updateQuestionService', () => {
    it('updates and trims text fields for the owner', async () => {
        const question = await createQuestion();

        const result = await updateQuestionService(question._id, {
            title: '  Updated title  ',
            description: '  Updated details  ',
        }, ownerRequester());

        expect(result.title).toBe('Updated title');
        expect(result.description).toBe('Updated details');
    });

    it('updates tags and creates missing tag records', async () => {
        const question = await createQuestion();

        const result = await updateQuestionService(question._id, {
            tags: 'javascript, nodejs',
        }, ownerRequester());

        expect(result.tags.map(({ name }) => name)).toEqual(['javascript', 'nodejs']);
        expect(await Tag.countDocuments()).toBe(2);
    });

    it('rejects non-owners and invalid updates', async () => {
        const question = await createQuestion();
        await expect(updateQuestionService(question._id, { title: 'Other title' }, {
            id: new User()._id,
            isAdmin: false,
        })).rejects.toMatchObject({
            message: 'You are not allowed to update this question',
            statusCode: 403,
        });
        await expect(updateQuestionService(question._id, { author: author._id }, ownerRequester()))
            .rejects.toMatchObject({ statusCode: 400 });
        await expect(updateQuestionService(question._id, {}, ownerRequester()))
            .rejects.toMatchObject({ statusCode: 400 });
        expect((await Question.findById(question._id)).title).toBe('Question title');
    });
});

describe('deleteQuestionService', () => {
    it('deletes the owner question and its related answers', async () => {
        const question = await createQuestion();
        await Answer.create({
            questionId: question._id,
            answerText: 'Answer to delete',
            author: author._id,
        });

        const result = await deleteQuestionService(question._id, ownerRequester());

        expect(String(result._id)).toBe(String(question._id));
        expect(await Question.findById(question._id)).toBeNull();
        expect(await Answer.countDocuments()).toBe(0);
    });

    it('allows an admin to delete a question', async () => {
        const question = await createQuestion();

        await expect(deleteQuestionService(question._id, {
            id: new User()._id,
            isAdmin: true,
        })).resolves.toMatchObject({ _id: question._id });
        expect(await Question.findById(question._id)).toBeNull();
    });

    it('rejects a non-owner and reports a malformed ID', async () => {
        const question = await createQuestion();
        await expect(deleteQuestionService(question._id, {
            id: new User()._id,
            isAdmin: false,
        })).rejects.toMatchObject({
            message: 'You are not allowed to delete this question',
            statusCode: 403,
        });
        await expect(deleteQuestionService('not-an-id', ownerRequester()))
            .rejects.toMatchObject({ message: 'Invalid question ID', statusCode: 400 });
        expect(await Question.findById(question._id)).not.toBeNull();
    });
});

describe('voteQuestionService', () => {
    it('records an upvote and populates the question author', async () => {
        const question = await createQuestion();

        const result = await voteQuestionService(question._id, author._id, 'upvote');

        expect(result.author.name).toBe('Question Author');
        expect(result.upvotes.map(String)).toContain(String(author._id));
        expect(result.voteCount).toBe(1);
    });

    it('switches an existing upvote to a downvote', async () => {
        const question = await createQuestion();
        await voteQuestionService(question._id, author._id, 'upvote');

        const result = await voteQuestionService(question._id, author._id, 'downvote');

        expect(result.upvotes).toHaveLength(0);
        expect(result.downvotes.map(String)).toContain(String(author._id));
        expect(result.voteCount).toBe(-1);
    });

    it('rejects malformed and missing question IDs', async () => {
        await expect(voteQuestionService('not-an-id', author._id, 'upvote'))
            .rejects.toMatchObject({ message: 'Invalid question ID', statusCode: 400 });
        await expect(voteQuestionService(new Question()._id, author._id, 'upvote'))
            .rejects.toMatchObject({ message: 'Question not found', statusCode: 404 });
    });
});
