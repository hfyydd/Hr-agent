import { invoke } from '@tauri-apps/api/core';

// Detect if Tauri is available (running inside the desktop app frame)
export const isTauri = typeof window !== 'undefined' && (window as any).__TAURI_INTERNALS__ !== undefined;

export async function invokeApi<T>(cmd: string, args?: Record<string, any>): Promise<T> {
  if (isTauri) {
    return await invoke<T>(cmd, args);
  } else {
    // Web Mode: Request the local backend via fetch
    const response = await fetch(`/api/${cmd}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args || {}),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `API error: ${response.status}`);
    }

    return await response.json() as T;
  }
}
