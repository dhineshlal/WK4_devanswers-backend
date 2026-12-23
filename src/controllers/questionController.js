import {
    createQuestionService,
    deleteQuestionService,
    getAllQuestionsService,
    getQuestionByIdService,
    updateQuestionService,
    voteQuestionService,
} from '../services/questionService.js';

export const getAllQuestions = async (req, res) => {
    const questions = await getAllQuestionsService();

    res.status(200).json({
        success: true,
        message: 'Questions fetched successfully',
        data: questions,
    });
};

export const getQuestionById = async (req, res) => {
    const question = await getQuestionByIdService(req.params.id);

    res.status(200).json({
        success: true,
        message: 'Question fetched successfully',
        data: question,
    });
};

export const createQuestion = async (req, res) => {
    const question = await createQuestionService({
        ...req.body,
        author: req.user.id,
    });

    res.status(201).json({
        success: true,
        message: 'Question created successfully',
        data: question,
    });
};

export const updateQuestion = async (req, res) => {
    const question = await updateQuestionService(req.params.id, req.body, req.user);

    res.status(200).json({
        success: true,
        message: 'Question updated successfully',
        data: question,
    });
};

export const deleteQuestion = async (req, res) => {
    const question = await deleteQuestionService(req.params.id, req.user);

    res.status(200).json({
        success: true,
        message: 'Question deleted successfully',
        data: question,
    });
};

export const upvoteQuestion = async (req, res) => {
    const question = await voteQuestionService(req.params.id, req.user.id, 'upvote');

    res.status(200).json({
        success: true,
        message: 'Question upvoted successfully',
        data: question,
    });
};

export const downvoteQuestion = async (req, res) => {
    const question = await voteQuestionService(req.params.id, req.user.id, 'downvote');

    res.status(200).json({
        success: true,
        message: 'Question downvoted successfully',
        data: question,
    });
};