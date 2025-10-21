import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AppError } from '../middleware/errorHandler';

const prisma = new PrismaClient();

/**
 * Get all test runs for a user
 */
export const getTestRuns = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    
    const testRuns = await prisma.testRun.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      include: {
        script: {
          select: {
            name: true
          }
        },
        steps: {
          orderBy: {
            stepNumber: 'asc'
          }
        }
      }
    });

    res.status(200).json({
      success: true,
      data: testRuns
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get test runs'
    });
  }
};

/**
 * Get a specific test run
 */
export const getTestRun = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { id } = req.params;

    const testRun = await prisma.testRun.findFirst({
      where: {
        id,
        userId
      },
      include: {
        script: {
          select: {
            name: true,
            language: true
          }
        },
        steps: {
          orderBy: {
            stepNumber: 'asc'
          }
        }
      }
    });

    if (!testRun) {
      throw new AppError('Test run not found', 404);
    }

    res.status(200).json({
      success: true,
      data: testRun
    });
  } catch (error: any) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get test run'
      });
    }
  }
};

/**
 * Start a new test run
 */
export const startTestRun = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { scriptId, dataFileId: _dataFileId, environment, browser } = req.body;

    // Validate required fields
    if (!scriptId) {
      throw new AppError('Script ID is required', 400);
    }

    // Check if script exists and belongs to user
    const script = await prisma.script.findFirst({
      where: {
        id: scriptId,
        userId
      }
    });

    if (!script) {
      throw new AppError('Script not found', 404);
    }

    // Create test run record
    const testRun = await prisma.testRun.create({
      data: {
        scriptId,
        userId,
        status: 'queued',
        environment: environment || 'development',
        browser: browser || 'chromium'
      },
      include: {
        script: true
      }
    });

    res.status(201).json({
      success: true,
      data: testRun
    });
  } catch (error: any) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to start test run'
      });
    }
  }
};

/**
 * Stop a test run
 */
export const stopTestRun = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    const { id } = req.params;

    // Check if test run exists and belongs to user
    const testRun = await prisma.testRun.findFirst({
      where: {
        id,
        userId
      }
    });

    if (!testRun) {
      throw new AppError('Test run not found', 404);
    }

    // Update test run status
    const updatedTestRun = await prisma.testRun.update({
      where: { id },
      data: {
        status: 'cancelled',
        completedAt: new Date()
      }
    });

    res.status(200).json({
      success: true,
      data: updatedTestRun
    });
  } catch (error: any) {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message
      });
    } else {
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to stop test run'
      });
    }
  }
};

/**
 * Get active test runs
 */
export const getActiveTestRuns = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.userId;
    
    // Since we don't have a proper active test runs tracking mechanism,
    // we'll return an empty array for now
    // In a real implementation, this would query active test runs
    
    const activeRuns = await prisma.testRun.findMany({
      where: { 
        userId,
        status: {
          in: ['running', 'queued']
        }
      },
      orderBy: { startedAt: 'desc' },
      include: {
        script: {
          select: {
            name: true
          }
        }
      }
    });

    res.status(200).json({
      success: true,
      data: activeRuns
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to get active test runs'
    });
  }
};