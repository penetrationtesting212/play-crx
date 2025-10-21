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

import * as React from 'react';
import { testExecutor, TestRun, ExecutionProgress } from './testExecutor';
import { ddtService } from './ddtService';

interface TestExecutorPanelProps {
  scriptId: string;
  onDataDrivenExecution?: (testRunId: string) => void;
}

export const TestExecutorPanel: React.FC<TestExecutorPanelProps> = ({ scriptId, onDataDrivenExecution }) => {
  const [testRuns, setTestRuns] = React.useState<TestRun[]>([]);
  const [selectedDataFile, setSelectedDataFile] = React.useState<string>('');
  const [dataFiles, setDataFiles] = React.useState<any[]>([]);
  const [isExecuting, setIsExecuting] = React.useState<boolean>(false);
  const [progress, setProgress] = React.useState<ExecutionProgress | null>(null);
  const [logs, setLogs] = React.useState<string[]>([]);
  const [activeTestRunId, setActiveTestRunId] = React.useState<string | null>(null);

  // Load data files on component mount
  React.useEffect(() => {
    loaddataFiles();
  }, []);

  const loaddataFiles = async () => {
    try {
      const files = await ddtService.getDataFiles();
      setDataFiles(files);
    } catch (error) {
      console.error('Error loading data files:', error);
    }
  };

  const handleExecute = async () => {
    if (isExecuting) return;
    
    setIsExecuting(true);
    setProgress(null);
    setLogs([]);
    
    try {
      const testRun = await testExecutor.executeTest(scriptId);
      setActiveTestRunId(testRun.id);
      
      // Add progress callback
      testExecutor.addProgressCallback(testRun.id, (progress) => {
        setProgress(progress);
      });
      
      // Add log callback
      testExecutor.addLogCallback(testRun.id, (log) => {
        setLogs(prev => [...prev, log]);
      });
      
      // Add to test runs
      setTestRuns(prev => [testRun, ...prev]);
    } catch (error) {
      console.error('Error executing test:', error);
      setProgress({
        status: 'failed',
        error: error.message
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleDataDrivenExecute = async () => {
    if (isExecuting || !selectedDataFile) return;
    
    setIsExecuting(true);
    setProgress(null);
    setLogs([]);
    
    try {
      const testRun = await testExecutor.executeDataDrivenTest(scriptId, selectedDataFile);
      setActiveTestRunId(testRun.id);
      
      // Add progress callback
      testExecutor.addProgressCallback(testRun.id, (progress) => {
        setProgress(progress);
      });
      
      // Add log callback
      testExecutor.addLogCallback(testRun.id, (log) => {
        setLogs(prev => [...prev, log]);
      });
      
      // Add to test runs
      setTestRuns(prev => [testRun, ...prev]);
      
      // Notify parent
      if (onDataDrivenExecution) {
        onDataDrivenExecution(testRun.id);
      }
    } catch (error) {
      console.error('Error executing data-driven test:', error);
      setProgress({
        status: 'failed',
        error: error.message
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const handleCancel = async () => {
    if (!activeTestRunId) return;
    
    try {
      await testExecutor.cancelTestRun(activeTestRunId);
    } catch (error) {
      console.error('Error cancelling test run:', error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'passed': return 'green';
      case 'failed': return 'red';
      case 'running': return 'blue';
      default: return 'gray';
    }
  };

  return (
    <div className="test-executor-panel">
      <div className="executor-header">
        <h3>Test Execution</h3>
      </div>
      
      <div className="execution-controls">
        <button 
          onClick={handleExecute}
          disabled={isExecuting}
          className="execute-btn"
        >
          {isExecuting ? 'Executing...' : 'Execute Test'}
        </button>
        
        <div className="data-driven-controls">
          <select 
            value={selectedDataFile}
            onChange={(e) => setSelectedDataFile(e.target.value)}
            disabled={isExecuting}
          >
            <option value="">Select data file for DDT</option>
            {dataFiles.map(file => (
              <option key={file.id} value={file.id}>
                {file.name} ({file.rowCount} rows)
              </option>
            ))}
          </select>
          <button 
            onClick={handleDataDrivenExecute}
            disabled={isExecuting || !selectedDataFile}
            className="ddt-execute-btn"
          >
            {isExecuting ? 'Executing...' : 'Execute with Data'}
          </button>
        </div>
        
        {activeTestRunId && (
          <button 
            onClick={handleCancel}
            disabled={!isExecuting}
            className="cancel-btn"
          >
            Cancel
          </button>
        )}
      </div>
      
      {progress && (
        <div className="execution-progress">
          <div className="progress-status">
            Status: <span style={{ color: progress.status === 'completed' ? 'green' : progress.status === 'failed' ? 'red' : 'blue' }}>
              {progress.status}
            </span>
          </div>
          {progress.message && (
            <div className="progress-message">
              {progress.message}
            </div>
          )}
          {progress.error && (
            <div className="progress-error">
              Error: {progress.error}
            </div>
          )}
        </div>
      )}
      
      {logs.length > 0 && (
        <div className="execution-logs">
          <h4>Execution Logs</h4>
          <div className="logs-container">
            {logs.map((log, index) => (
              <div key={index} className="log-entry">
                {log}
              </div>
            ))}
          </div>
        </div>
      )}
      
      {testRuns.length > 0 && (
        <div className="execution-history">
          <h4>Execution History</h4>
          <div className="history-list">
            {testRuns.map(run => (
              <div key={run.id} className="history-item">
                <div className="run-info">
                  <span className="run-id">#{run.id.substring(0, 6)}</span>
                  <span className="run-status" style={{ color: getStatusColor(run.status) }}>
                    {run.status}
                  </span>
                  <span className="run-time">
                    {run.startTime.toLocaleTimeString()}
                  </span>
                </div>
                {run.logs.length > 0 && (
                  <div className="run-logs-preview">
                    {run.logs.slice(-2).join('\n')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};