import {
    createAnswerService,
    getAnswersByQuestionService,
} from '../services/answerService.js';

export const getAnswersByQuestion = async (req, res) => {
    const answers = await getAnswersByQuestionService(req.params.id);

    res.status(200).json({
        success: true,
        message: 'Answers fetched successfully',
        data: answers,
    });
};

export const createAnswer = async (req, res) => {
    const answer = await createAnswerService(req.params.id, {
        ...req.body,
        author: req.user.id,
    });

    res.status(201).json({
        success: true,
        message: 'Answer created successfully',
        data: answer,
    });
};