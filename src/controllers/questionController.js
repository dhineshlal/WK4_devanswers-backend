import {
    createQuestionService,
    getAllQuestionsService,
    getQuestionByIdService,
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