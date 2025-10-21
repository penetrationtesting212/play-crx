import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.middleware';
import {
  getTestRuns,
  getTestRun,
  startTestRun,
  stopTestRun,
  getActiveTestRuns
} from '../controllers/testRun.controller';

const router = Router();

// Get all test runs for a user
router.get('/', authMiddleware, getTestRuns);

// Get a specific test run
router.get('/:id', authMiddleware, getTestRun);

// Start a new test run
router.post('/start', authMiddleware, startTestRun);

// Stop a test run
router.post('/:id/stop', authMiddleware, stopTestRun);

// Get active test runs
router.get('/active', authMiddleware, getActiveTestRuns);

export default router;