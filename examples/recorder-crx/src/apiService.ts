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

// Configuration
const API_BASE_URL = 'http://localhost:3000/api';
const WS_URL = 'ws://localhost:3000/ws';

export interface ApiConfig {
  baseUrl: string;
  wsUrl: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Script {
  id: string;
  name: string;
  description?: string;
  language: string;
  code: string;
  browserType?: string;
  viewport?: { width: number; height: number };
  testIdAttribute?: string;
  selfHealingEnabled?: boolean;
  createdAt: Date;
  updatedAt: Date;
  projectId?: string;
  project?: { name: string };
}

export interface TestRun {
  id: string;
  scriptId: string;
  status: string;
  duration?: number;
  errorMsg?: string;
  startedAt: Date;
  completedAt?: Date;
  script?: {
    name: string;
  };
  steps?: TestStep[];
}

export interface TestStep {
  id: string;
  stepNumber: number;
  action: string;
  selector?: string;
  value?: string;
  status: string;
  duration?: number;
  errorMsg?: string;
  timestamp: Date;
}

export class ApiService {
  private config: ApiConfig;
  private tokens: AuthTokens | null = null;
  private websocket: WebSocket | null = null;
  private messageHandlers: Map<string, (data: any) => void> = new Map();

  constructor(config?: Partial<ApiConfig>) {
    this.config = {
      baseUrl: config?.baseUrl || API_BASE_URL,
      wsUrl: config?.wsUrl || WS_URL
    };
  }

  /**
   * Set authentication tokens
   */
  setTokens(accessToken: string, refreshToken: string): void {
    this.tokens = { accessToken, refreshToken };
    
    // Save to storage for persistence
    chrome.storage.local.set({ 
      auth_tokens: { accessToken, refreshToken } 
    }).catch(() => {});
  }

  /**
   * Load tokens from storage
   */
  async loadTokens(): Promise<void> {
    try {
      const result = await chrome.storage.local.get(['auth_tokens']);
      if (result.auth_tokens) {
        this.tokens = result.auth_tokens;
      }
    } catch (error) {
      console.error('Error loading tokens:', error);
    }
  }

  /**
   * Clear authentication tokens
   */
  clearTokens(): void {
    this.tokens = null;
    chrome.storage.local.remove(['auth_tokens']).catch(() => {});
  }

  /**
   * Make an API request
   */
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.config.baseUrl}${endpoint}`;
    
    // Add authentication header if available
    const headers = new Headers(options.headers || {});
    if (this.tokens) {
      headers.set('Authorization', `Bearer ${this.tokens.accessToken}`);
    }
    headers.set('Content-Type', 'application/json');
    
    const config: RequestInit = {
      ...options,
      headers
    };
    
    const response = await fetch(url, config);
    
    if (!response.ok) {
      if (response.status === 401) {
        // Token might be expired, try to refresh
        throw new Error('Unauthorized');
      }
      throw new Error(`API request failed: ${response.statusText}`);
    }
    
    return response.json();
  }

  /**
   * User registration
   */
  async register(email: string, password: string, name: string): Promise<{ user: User; tokens: AuthTokens }> {
    const response = await this.request<{ user: User; tokens: AuthTokens }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name })
    });
    
    this.setTokens(response.tokens.accessToken, response.tokens.refreshToken);
    return response;
  }

  /**
   * User login
   */
  async login(email: string, password: string): Promise<{ user: User; tokens: AuthTokens }> {
    const response = await this.request<{ user: User; tokens: AuthTokens }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    this.setTokens(response.tokens.accessToken, response.tokens.refreshToken);
    return response;
  }

  /**
   * Refresh access token
   */
  async refreshToken(): Promise<AuthTokens> {
    if (!this.tokens) {
      throw new Error('No refresh token available');
    }
    
    const response = await this.request<{ tokens: AuthTokens }>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: this.tokens.refreshToken })
    });
    
    this.setTokens(response.tokens.accessToken, response.tokens.refreshToken);
    return response.tokens;
  }

  /**
   * User logout
   */
  async logout(): Promise<void> {
    if (this.tokens) {
      try {
        await this.request('/auth/logout', {
          method: 'POST',
          body: JSON.stringify({ refreshToken: this.tokens.refreshToken })
        });
      } catch (error) {
        console.error('Error during logout:', error);
      }
    }
    
    this.clearTokens();
  }

  /**
   * Get user profile
   */
  async getProfile(): Promise<User> {
    return this.request<User>('/users/profile');
  }

  /**
   * Get all scripts
   */
  async getScripts(): Promise<Script[]> {
    return this.request<Script[]>('/scripts');
  }

  /**
   * Get a specific script
   */
  async getScript(id: string): Promise<Script> {
    return this.request<Script>(`/scripts/${id}`);
  }

  /**
   * Create a new script
   */
  async createScript(name: string, code: string, language: string, description?: string): Promise<Script> {
    return this.request<Script>('/scripts', {
      method: 'POST',
      body: JSON.stringify({ name, code, language, description })
    });
  }

  /**
   * Update a script
   */
  async updateScript(id: string, name: string, code: string, language: string, description?: string): Promise<Script> {
    return this.request<Script>(`/scripts/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, code, language, description })
    });
  }

  /**
   * Delete a script
   */
  async deleteScript(id: string): Promise<void> {
    await this.request(`/scripts/${id}`, {
      method: 'DELETE'
    });
  }

  /**
   * Start a new test run
   */
  async startTestRun(scriptId: string, dataFileId?: string, environment?: string, browser?: string): Promise<TestRun> {
    return this.request<TestRun>('/test-runs/start', {
      method: 'POST',
      body: JSON.stringify({ scriptId, dataFileId, environment, browser })
    });
  }

  /**
   * Stop a test run
   */
  async stopTestRun(testRunId: string): Promise<TestRun> {
    return this.request<TestRun>(`/test-runs/${testRunId}/stop`, {
      method: 'POST'
    });
  }

  /**
   * Get all test runs
   */
  async getTestRuns(): Promise<TestRun[]> {
    return this.request<TestRun[]>('/test-runs');
  }

  /**
   * Get a specific test run
   */
  async getTestRun(id: string): Promise<TestRun> {
    return this.request<TestRun>(`/test-runs/${id}`);
  }

  /**
   * Get active test runs
   */
  async getActiveTestRuns(): Promise<TestRun[]> {
    return this.request<TestRun[]>('/test-runs/active');
  }

  /**
   * Connect to WebSocket
   */
  connectWebSocket(): void {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      return;
    }
    
    this.websocket = new WebSocket(this.config.wsUrl);
    
    this.websocket.onopen = () => {
      console.log('WebSocket connected');
      this.sendMessage('auth', { token: this.tokens?.accessToken });
    };
    
    this.websocket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        const handler = this.messageHandlers.get(message.type);
        if (handler) {
          handler(message.data);
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };
    
    this.websocket.onclose = () => {
      console.log('WebSocket disconnected');
    };
    
    this.websocket.onerror = (error) => {
      console.error('WebSocket error:', error);
    };
  }

  /**
   * Send message through WebSocket
   */
  sendMessage(type: string, data: any): void {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(JSON.stringify({ type, data }));
    }
  }

  /**
   * Add WebSocket message handler
   */
  addMessageHandler(type: string, handler: (data: any) => void): void {
    this.messageHandlers.set(type, handler);
  }

  /**
   * Remove WebSocket message handler
   */
  removeMessageHandler(type: string): void {
    this.messageHandlers.delete(type);
  }

  /**
   * Disconnect WebSocket
   */
  disconnectWebSocket(): void {
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
  }
}

// Export singleton instance
export const apiService = new ApiService();