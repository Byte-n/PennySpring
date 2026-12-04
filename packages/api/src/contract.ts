import version from '../../../version.json';

export const API_BASE = '/api';

export const RELEASE_VERSION = version.versionName;
export const API_VERSION = version.versionCode;
export const MIN_API_VERSION = version.minApiVersion;

export const CLIENT_VERSION_HEADER = 'x-pennyspring-version';
export const API_VERSION_HEADER = 'x-pennyspring-api-version';

export const API_VERSION_UNSUPPORTED_CODE = 'api_version_unsupported';
export const API_VERSION_INVALID_CODE = 'api_version_invalid';

export function buildVersionHeaders(): Record<string, string> {
  return {
    [CLIENT_VERSION_HEADER]: String(RELEASE_VERSION),
    [API_VERSION_HEADER]: String(API_VERSION),
  };
}

export function buildPath(group: string, method: string): string {
  return `${API_BASE}/${group}/${method}`;
}

export interface ServerError {
  error: string;
}
