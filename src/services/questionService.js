import mongoose from 'mongoose';
import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import Tag from '../models/Tag.js';
import { handleVote } from './voteService.js';
import { createAppError } from '../utils/createAppError.js';

const questionPopulation = [
    { path: 'author', select: 'name' },
    { path: 'tags' },
];

const validateQuestionId = (questionId) => {
    if (!mongoose.isValidObjectId(questionId)) {
        throw createAppError('Invalid question ID', 400);
    }
};

const getQuestion = async (questionId) => {
    validateQuestionId(questionId);
    const question = await Question.findById(questionId);
    if (!question) {
        throw createAppError('Question not found', 404);
    }

    return question;
};

const parseTagNames = (tags) => {
    if (typeof tags !== 'string') {
        throw createAppError('Tags must be a comma-separated string', 400);
    }

    return tags.trim() ? tags.split(',') : [];
};

const resolveTags = async (tags, createMissing = false) => {
    if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) {
        throw createAppError('Tags must be an array of tag names', 400);
    }

    const tagNames = [...new Set(tags.map((tag) => tag.trim()))];
    let foundTags = await Tag.find({ name: { $in: tagNames } });
    const foundTagNames = new Set(foundTags.map((tag) => tag.name));
    const missingTagNames = tagNames.filter((name) => !foundTagNames.has(name));
    if (missingTagNames.length && !createMissing) {
        throw createAppError('One or more tags were not found', 400);
    }

    if (missingTagNames.length) {
        const createdTags = await Tag.create(missingTagNames.map((name) => ({ name })));
        foundTags = [...foundTags, ...createdTags];
    }

    if (createMissing) {
        const tagsByName = new Map(foundTags.map((tag) => [tag.name, tag._id]));
        return tagNames.map((name) => tagsByName.get(name));
    }

    return foundTags.map((tag) => tag._id);
};

export const getAllQuestionsService = async () => {
    const questions = await Question.find({})
        .populate(questionPopulation)
        .sort({ createdAt: -1 });

    return Promise.all(questions.map(async (question) => ({
        ...question.toObject(),
        answerCount: await Answer.countDocuments({ questionId: question._id }),
    })));
};

export const getQuestionByIdService = async (questionId) => {
    validateQuestionId(questionId);
    const question = await Question.findByIdAndUpdate(
        questionId,
        { $inc: { views: 1 } },
        { new: true },
    );
    if (!question) {
        throw createAppError('Question not found', 404);
    }

    const answers = await Answer.find({ questionId: question._id })
        .populate({ path: 'author', select: 'name' });

    const populatedQuestion = await question.populate(questionPopulation);
    return { ...populatedQuestion.toObject(), answers };
};

export const createQuestionService = async ({ title, description, tags = '', author }) => {
    if (typeof title !== 'string' || !title.trim()
        || typeof description !== 'string' || !description.trim()) {
        throw createAppError('Title and description are required', 400);
    }

    const tagIds = await resolveTags(parseTagNames(tags), true);

    const question = await Question.create({
        title: title.trim(),
        description: description.trim(),
        tags: tagIds,
        author,
    });

    return Question.findById(question._id).populate(questionPopulation);
};

export const updateQuestionService = async (questionId, updates, requester) => {
    const question = await getQuestion(questionId);
    if (!requester.isAdmin && String(question.author) !== String(requester.id)) {
        throw createAppError('You are not allowed to update this question', 403);
    }

    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        throw createAppError('Question updates must be an object', 400);
    }

    const allowedFields = ['title', 'description', 'tags'];
    if (Object.keys(updates).some((field) => !allowedFields.includes(field))) {
        throw createAppError('Only title, description, and tags can be updated', 400);
    }
    if (Object.keys(updates).length === 0) {
        throw createAppError('At least one question field must be provided', 400);
    }

    if (Object.hasOwn(updates, 'title')) {
        if (typeof updates.title !== 'string' || !updates.title.trim()) {
            throw createAppError('Title must be a non-empty string', 400);
        }
        question.title = updates.title.trim();
    }
    if (Object.hasOwn(updates, 'description')) {
        if (typeof updates.description !== 'string' || !updates.description.trim()) {
            throw createAppError('Description must be a non-empty string', 400);
        }
        question.description = updates.description.trim();
    }
    if (Object.hasOwn(updates, 'tags')) {
        question.tags = await resolveTags(parseTagNames(updates.tags), true);
    }

    await question.save();
    return question.populate(questionPopulation);
};

export const deleteQuestionService = async (questionId, requester) => {
    const question = await getQuestion(questionId);
    if (!requester.isAdmin && String(question.author) !== String(requester.id)) {
        throw createAppError('You are not allowed to delete this question', 403);
    }

    await Answer.deleteMany({ questionId: question._id });
    await question.deleteOne();
    return question;
};

export const voteQuestionService = async (questionId, userId, voteType) => {
    validateQuestionId(questionId);
    const question = await handleVote(Question, questionId, userId, voteType);
    return question.populate(questionPopulation);
};