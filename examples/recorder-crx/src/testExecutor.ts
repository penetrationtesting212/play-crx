/**
 * Copyright (c) Rui Figueira.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { apiService } from './apiService';

export interface TestRun {
  id: string;
  scriptId: string;
  status: 'pending' | 'running' | 'passed' | 'failed';
  startTime: Date;
  endTime?: Date;
  logs: string[];
}

export interface ExecutionProgress {
  status: 'starting' | 'running' | 'completed' | 'failed';
  currentStep?: number;
  totalSteps?: number;
  message?: string;
  error?: string;
}

export class TestExecutor {
  private activeRuns: Map<string, TestRun> = new Map();
  private progressCallbacks: Map<string, (progress: ExecutionProgress) => void> = new Map();
  private logCallbacks: Map<string, (log: string) => void> = new Map();

  constructor() {
    // Set up WebSocket handlers for real-time updates
    apiService.addMessageHandler('testRunProgress', (data) => {
      this.handleTestRunProgress(data);
    });
    
    apiService.addMessageHandler('testRunLog', (data) => {
      this.handleTestRunLog(data);
    });
    
    apiService.addMessageHandler('testRunComplete', (data) => {
      this.handleTestRunComplete(data);
    });
  }

  /**
   * Execute a test script
   */
  async executeTest(scriptId: string): Promise<TestRun> {
    // Create a new test run
    const testRun: TestRun = {
      id: Math.random().toString(36).substr(2, 9),
      scriptId,
      status: 'pending',
      startTime: new Date(),
      logs: []
    };
    
    this.activeRuns.set(testRun.id, testRun);
    
    try {
      // Notify that execution is starting
      this.notifyProgress(testRun.id, {
        status: 'starting',
        message: 'Starting test execution...'
      });
      
      // Connect to WebSocket if not already connected
      apiService.connectWebSocket();
      
      // Send execution request through WebSocket
      apiService.sendMessage('executeTest', {
        testRunId: testRun.id,
        scriptId
      });
      
      // Update status to running
      testRun.status = 'running';
      this.activeRuns.set(testRun.id, testRun);
      
      return testRun;
    } catch (error) {
      console.error('Error executing test:', error);
      
      // Update status to failed
      testRun.status = 'failed';
      testRun.endTime = new Date();
      this.activeRuns.set(testRun.id, testRun);
      
      this.notifyProgress(testRun.id, {
        status: 'failed',
        error: error.message
      });
      
      throw error;
    }
  }

  /**
   * Execute a test with data-driven approach
   */
  async executeDataDrivenTest(scriptId: string, dataFileId: string): Promise<TestRun> {
    // Create a new test run
    const testRun: TestRun = {
      id: Math.random().toString(36).substr(2, 9),
      scriptId,
      status: 'pending',
      startTime: new Date(),
      logs: []
    };
    
    this.activeRuns.set(testRun.id, testRun);
    
    try {
      // Notify that execution is starting
      this.notifyProgress(testRun.id, {
        status: 'starting',
        message: 'Starting data-driven test execution...'
      });
      
      // Connect to WebSocket if not already connected
      apiService.connectWebSocket();
      
      // Send execution request through WebSocket
      apiService.sendMessage('executeDataDrivenTest', {
        testRunId: testRun.id,
        scriptId,
        dataFileId
      });
      
      // Update status to running
      testRun.status = 'running';
      this.activeRuns.set(testRun.id, testRun);
      
      return testRun;
    } catch (error) {
      console.error('Error executing data-driven test:', error);
      
      // Update status to failed
      testRun.status = 'failed';
      testRun.endTime = new Date();
      this.activeRuns.set(testRun.id, testRun);
      
      this.notifyProgress(testRun.id, {
        status: 'failed',
        error: error.message
      });
      
      throw error;
    }
  }

  /**
   * Get test run status
   */
  getTestRun(testRunId: string): TestRun | undefined {
    return this.activeRuns.get(testRunId);
  }

  /**
   * Cancel a test run
   */
  async cancelTestRun(testRunId: string): Promise<void> {
    const testRun = this.activeRuns.get(testRunId);
    if (!testRun) {
      throw new Error('Test run not found');
    }
    
    try {
      // Send cancel request through WebSocket
      apiService.sendMessage('cancelTestRun', {
        testRunId
      });
      
      // Update status to failed (cancelled)
      testRun.status = 'failed';
      testRun.endTime = new Date();
      this.activeRuns.set(testRunId, testRun);
      
      this.notifyProgress(testRunId, {
        status: 'failed',
        message: 'Test execution cancelled'
      });
    } catch (error) {
      console.error('Error cancelling test run:', error);
      throw error;
    }
  }

  /**
   * Add progress callback
   */
  addProgressCallback(testRunId: string, callback: (progress: ExecutionProgress) => void): void {
    this.progressCallbacks.set(testRunId, callback);
  }

  /**
   * Remove progress callback
   */
  removeProgressCallback(testRunId: string): void {
    this.progressCallbacks.delete(testRunId);
  }

  /**
   * Add log callback
   */
  addLogCallback(testRunId: string, callback: (log: string) => void): void {
    this.logCallbacks.set(testRunId, callback);
  }

  /**
   * Remove log callback
   */
  removeLogCallback(testRunId: string): void {
    this.logCallbacks.delete(testRunId);
  }

  /**
   * Handle test run progress updates from WebSocket
   */
  private handleTestRunProgress(data: any): void {
    const { testRunId, progress } = data;
    
    const testRun = this.activeRuns.get(testRunId);
    if (testRun) {
      // Update test run with progress info
      if (progress.currentStep !== undefined) {
        // We could store step information if needed
      }
      
      // Notify progress callback
      this.notifyProgress(testRunId, progress);
    }
  }

  /**
   * Handle test run logs from WebSocket
   */
  private handleTestRunLog(data: any): void {
    const { testRunId, log } = data;
    
    const testRun = this.activeRuns.get(testRunId);
    if (testRun) {
      // Add log to test run
      testRun.logs.push(log);
      
      // Notify log callback
      const logCallback = this.logCallbacks.get(testRunId);
      if (logCallback) {
        logCallback(log);
      }
    }
  }

  /**
   * Handle test run completion from WebSocket
   */
  private handleTestRunComplete(data: any): void {
    const { testRunId, status, error } = data;
    
    const testRun = this.activeRuns.get(testRunId);
    if (testRun) {
      // Update test run status
      testRun.status = status;
      testRun.endTime = new Date();
      
      this.activeRuns.set(testRunId, testRun);
      
      // Notify completion
      this.notifyProgress(testRunId, {
        status: status === 'passed' ? 'completed' : 'failed',
        message: status === 'passed' ? 'Test execution completed successfully' : 'Test execution failed',
        error
      });
    }
  }

  /**
   * Notify progress callback
   */
  private notifyProgress(testRunId: string, progress: ExecutionProgress): void {
    const callback = this.progressCallbacks.get(testRunId);
    if (callback) {
      callback(progress);
    }
  }

  /**
   * Get execution history
   */
  getExecutionHistory(): TestRun[] {
    return Array.from(this.activeRuns.values());
  }
}

// Export singleton instance
export const testExecutor = new TestExecutor();