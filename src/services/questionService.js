import mongoose from 'mongoose';
import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import Tag from '../models/Tag.js';
import { createAppError } from '../utils/createAppError.js';

const questionPopulation = [
    { path: 'author', select: 'name' },
    { path: 'tags' },
];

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
    if (!mongoose.isValidObjectId(questionId)) {
        throw createAppError('Invalid question ID', 400);
    }

    const question = await Question.findById(questionId).populate(questionPopulation);
    if (!question) {
        throw createAppError('Question not found', 404);
    }

    const answers = await Answer.find({ questionId: question._id })
        .populate({ path: 'author', select: 'name' });

    return { ...question.toObject(), answers };
};

export const createQuestionService = async ({ title, description, tags = [], author }) => {
    if (typeof title !== 'string' || !title.trim()
        || typeof description !== 'string' || !description.trim()) {
        throw createAppError('Title and description are required', 400);
    }

    if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || !tag.trim())) {
        throw createAppError('Tags must be an array of tag names', 400);
    }

    const tagNames = [...new Set(tags.map((tag) => tag.trim()))];
    const foundTags = await Tag.find({ name: { $in: tagNames } });
    if (foundTags.length !== tagNames.length) {
        throw createAppError('One or more tags were not found', 400);
    }

    const question = await Question.create({
        title: title.trim(),
        description: description.trim(),
        tags: foundTags.map((tag) => tag._id),
        author,
    });

    return Question.findById(question._id).populate(questionPopulation);
};