import express from 'express';
import {
    createQuestion,
    getAllQuestions,
    getQuestionById,
} from '../controllers/questionController.js';
import authenticate from '../middleware/authHandler.js';

const router = express.Router();

router.get('/', getAllQuestions);
router.get('/:id', getQuestionById);
router.post('/', authenticate, createQuestion);

export default router;
