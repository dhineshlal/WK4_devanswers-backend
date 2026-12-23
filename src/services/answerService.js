import mongoose from 'mongoose';
import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import { handleVote } from './voteService.js';
import { createAppError } from '../utils/createAppError.js';

const answerPopulation = { path: 'author', select: 'name' };

const validateAnswerId = (answerId) => {
    if (!mongoose.isValidObjectId(answerId)) {
        throw createAppError('Invalid answer ID', 400);
    }
};

const getAnswer = async (answerId) => {
    validateAnswerId(answerId);
    const answer = await Answer.findById(answerId);
    if (!answer) {
        throw createAppError('Answer not found', 404);
    }
    return answer;
};

const requireOwnerOrAdmin = (answer, requester, action) => {
    if (!requester.isAdmin && String(answer.author) !== String(requester.id)) {
        throw createAppError(`You are not allowed to ${action} this answer`, 403);
    }
};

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
        .populate(answerPopulation)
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
    return answer.populate(answerPopulation);
};

export const updateAnswerService = async (answerId, updates, requester) => {
    const answer = await getAnswer(answerId);
    requireOwnerOrAdmin(answer, requester, 'update');

    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        throw createAppError('Answer updates must be an object', 400);
    }
    if (Object.keys(updates).some((field) => field !== 'answerText')) {
        throw createAppError('Only answerText can be updated', 400);
    }
    if (!Object.hasOwn(updates, 'answerText')) {
        throw createAppError('Answer text is required', 400);
    }
    if (typeof updates.answerText !== 'string' || !updates.answerText.trim()) {
        throw createAppError('Answer text must be a non-empty string', 400);
    }

    answer.answerText = updates.answerText.trim();
    await answer.save();
    return answer.populate(answerPopulation);
};

export const deleteAnswerService = async (answerId, requester) => {
    const answer = await getAnswer(answerId);
    requireOwnerOrAdmin(answer, requester, 'delete');

    const populatedAnswer = await answer.populate(answerPopulation);
    await answer.deleteOne();
    return populatedAnswer;
};

export const voteAnswerService = async (answerId, userId, voteType) => {
    validateAnswerId(answerId);
    const answer = await handleVote(Answer, answerId, userId, voteType, 'Answer');
    return answer.populate(answerPopulation);
};