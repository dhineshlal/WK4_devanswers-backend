import mongoose from 'mongoose';
import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import { createAppError } from '../utils/createAppError.js';

const validateQuestionId = (questionId) => {
    if (!mongoose.isValidObjectId(questionId)) {
        throw createAppError('Invalid question ID', 400);
    }
};

const requireQuestion = async (questionId) => {
    validateQuestionId(questionId);
    const question = await Question.findById(questionId);
    if (!question) {
        throw createAppError('Question not found', 404);
    }
    return question;
};

export const getAnswersByQuestionService = async (questionId) => {
    const question = await requireQuestion(questionId);
    return Answer.find({ questionId: question._id })
        .populate({ path: 'author', select: 'name' })
        .sort({ createdAt: -1 });
};

export const createAnswerService = async (questionId, { answerText, author }) => {
    const question = await requireQuestion(questionId);
    if (typeof answerText !== 'string' || !answerText.trim()) {
        throw createAppError('Answer text is required', 400);
    }

    const answer = await Answer.create({
        questionId: question._id,
        answerText: answerText.trim(),
        author,
    });
    return answer.populate({ path: 'author', select: 'name' });
};