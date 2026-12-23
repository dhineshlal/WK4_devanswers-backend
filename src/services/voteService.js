import mongoose from 'mongoose';
import { createAppError } from '../utils/createAppError.js';

export const handleVote = async (Model, id, userId, voteType, entityName = 'Question') => {
  if (!mongoose.isValidObjectId(id)) {
    throw createAppError(`Invalid ${entityName.toLowerCase()} ID`, 400);
  }
  if (voteType !== 'upvote' && voteType !== 'downvote') {
    throw createAppError('Invalid vote type', 400);
  }

  const document = await Model.findById(id);
  if (!document) {
    throw createAppError(`${entityName} not found`, 404);
  }

  const userIdString = String(userId);
  const hasUpvoted = document.upvotes.some((voterId) => String(voterId) === userIdString);
  const hasDownvoted = document.downvotes.some((voterId) => String(voterId) === userIdString);

  if (
    (voteType === 'upvote' && hasUpvoted) ||
    (voteType === 'downvote' && hasDownvoted)
  ) {
    return document;
  }

  if (hasUpvoted) {
    document.upvotes.pull(userId);
  }
  if (hasDownvoted) {
    document.downvotes.pull(userId);
  }

  if (voteType === 'upvote') {
    document.upvotes.push(userId);
  } else {
    document.downvotes.push(userId);
  }

  document.voteCount = document.upvotes.length - document.downvotes.length;

  await document.save();
  return document;
};
