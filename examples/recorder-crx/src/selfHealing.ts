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

export interface LocatorInfo {
  locator: string;
  type: 'id' | 'css' | 'xpath' | 'testid' | 'name';
  elementTag?: string;
  elementText?: string;
}

export interface HealingSuggestion {
  id: string;
  brokenLocator: string;
  validLocator: string;
  confidence: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: Date;
}

export class SelfHealingService {
  private suggestions: Map<string, HealingSuggestion[]> = new Map();
  private locatorStrategies: string[] = ['id', 'testid', 'css', 'xpath', 'name'];
  
  /**
   * Record a locator failure and suggest alternatives
   */
  async recordFailure(brokenLocator: LocatorInfo, validLocator?: LocatorInfo): Promise<HealingSuggestion | null> {
    try {
      // In a browser extension, we'll store suggestions in chrome.storage
      const scriptId = 'current-script'; // This would be dynamic in a real implementation
      const suggestions = this.suggestions.get(scriptId) || [];
      
      if (validLocator) {
        // Check if this combination already exists
        const existing = suggestions.find(s => 
          s.brokenLocator === brokenLocator.locator && 
          s.validLocator === validLocator.locator
        );
        
        if (existing) {
          // Update usage count (simplified for browser extension)
          return existing;
        }
        
        // Create new self-healing suggestion
        const suggestion: HealingSuggestion = {
          id: Math.random().toString(36).substr(2, 9),
          brokenLocator: brokenLocator.locator,
          validLocator: validLocator.locator,
          confidence: 0.5, // Start with medium confidence
          status: 'pending',
          createdAt: new Date()
        };
        
        suggestions.push(suggestion);
        this.suggestions.set(scriptId, suggestions);
        
        // Store in chrome.storage for persistence
        await chrome.storage.local.set({ 
          [`healing_suggestions_${scriptId}`]: suggestions 
        });
        
        return suggestion;
      }
      
      return null;
    } catch (error) {
      console.error('Error recording locator failure:', error);
      return null;
    }
  }
  
  /**
   * Get self-healing suggestions for a script
   */
  async getSuggestions(): Promise<HealingSuggestion[]> {
    try {
      const scriptId = 'current-script'; // This would be dynamic in a real implementation
      const result = await chrome.storage.local.get([`healing_suggestions_${scriptId}`]);
      return result[`healing_suggestions_${scriptId}`] || [];
    } catch (error) {
      console.error('Error getting suggestions:', error);
      return [];
    }
  }
  
  /**
   * Approve a self-healing suggestion
   */
  async approveSuggestion(id: string): Promise<boolean> {
    try {
      const scriptId = 'current-script'; // This would be dynamic in a real implementation
      const suggestions = await this.getSuggestions();
      const suggestion = suggestions.find(s => s.id === id);
      
      if (suggestion) {
        suggestion.status = 'approved';
        suggestion.confidence = Math.min(1.0, suggestion.confidence + 0.1);
        
        await chrome.storage.local.set({ 
          [`healing_suggestions_${scriptId}`]: suggestions 
        });
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error approving suggestion:', error);
      return false;
    }
  }
  
  /**
   * Reject a self-healing suggestion
   */
  async rejectSuggestion(id: string): Promise<boolean> {
    try {
      const scriptId = 'current-script'; // This would be dynamic in a real implementation
      const suggestions = await this.getSuggestions();
      const suggestion = suggestions.find(s => s.id === id);
      
      if (suggestion) {
        suggestion.status = 'rejected';
        
        await chrome.storage.local.set({ 
          [`healing_suggestions_${scriptId}`]: suggestions 
        });
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error rejecting suggestion:', error);
      return false;
    }
  }
  
  /**
   * Try to find element using alternative locators
   */
  findAlternativeLocator(
    element: { tag: string; id?: string; className?: string; attributes: Record<string, string> }
  ): LocatorInfo | null {
    for (const strategy of this.locatorStrategies) {
      switch (strategy) {
        case 'id':
          if (element.id) {
            return { locator: `#${element.id}`, type: 'id' };
          }
          break;
        
        case 'testid':
          const testId = element.attributes['data-testid'] || element.attributes['data-test'];
          if (testId) {
            return { locator: `[data-testid="${testId}"]`, type: 'testid' };
          }
          break;
        
        case 'css':
          if (element.className) {
            return { locator: `.${element.className.split(' ')[0]}`, type: 'css' };
          }
          break;
        
        case 'name':
          if (element.attributes.name) {
            return { locator: `[name="${element.attributes.name}"]`, type: 'name' };
          }
          break;
        
        case 'xpath':
          // Generate basic XPath
          return { locator: `//${element.tag}`, type: 'xpath' };
      }
    }
    
    return null;
  }
  
  /**
   * Update locator strategy priority
   */
  async updateStrategyPriority(strategies: string[]): Promise<void> {
    this.locatorStrategies = strategies;
    await chrome.storage.local.set({ locator_strategies: strategies });
  }
  
  /**
   * Load saved strategies from storage
   */
  async loadStrategies(): Promise<void> {
    try {
      const result = await chrome.storage.local.get(['locator_strategies']);
      if (result.locator_strategies) {
        this.locatorStrategies = result.locator_strategies;
      }
    } catch (error) {
      console.error('Error loading strategies:', error);
    }
  }
}

// Export singleton instance
export const selfHealingService = new SelfHealingService();