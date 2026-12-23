import {
    createAnswerService,
    deleteAnswerService,
    getAnswersByQuestionService,
    updateAnswerService,
    voteAnswerService,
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

export const updateAnswer = async (req, res) => {
    const answer = await updateAnswerService(req.params.answerId, req.body, req.user);

    res.status(200).json({
        success: true,
        message: 'Answer updated successfully',
        data: answer,
    });
};

export const deleteAnswer = async (req, res) => {
    const answer = await deleteAnswerService(req.params.answerId, req.user);

    res.status(200).json({
        success: true,
        message: 'Answer deleted successfully',
        data: answer,
    });
};

export const upvoteAnswer = async (req, res) => {
    const answer = await voteAnswerService(req.params.answerId, req.user.id, 'upvote');

    res.status(200).json({
        success: true,
        message: 'Answer upvoted successfully',
        data: answer,
    });
};

export const downvoteAnswer = async (req, res) => {
    const answer = await voteAnswerService(req.params.answerId, req.user.id, 'downvote');

    res.status(200).json({
        success: true,
        message: 'Answer downvoted successfully',
        data: answer,
    });
};