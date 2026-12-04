import version from '../version.json';
import { createRemoteApi } from '../packages/api/src/remote';

const SERVER_URL = 'http://example.com';
const SERVER_TOKEN = 'test-token-0123456789';
const originalFetch = global.fetch;

function getRequestHeaders(): Record<string, string> | undefined {
  return jest.mocked(global.fetch).mock.calls[0]?.[1]?.headers as
    Record<string, string> | undefined;
}

describe('createRemoteApi version headers', () => {
  beforeEach(() => {
    global.fetch = jest.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        ({
          ok: true,
          json: async () => ({ result: [] }),
        }) as Response,
    ) as jest.MockedFunction<typeof fetch>;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('sends api and release version headers with RPC requests', async () => {
    await createRemoteApi(SERVER_URL, { token: SERVER_TOKEN }).book.getAll();

    const headers = getRequestHeaders();

    expect(headers?.['x-pennyspring-api-version']).toBe(
      String(version.versionCode),
    );
    expect(headers?.['x-pennyspring-version']).toBe(version.versionName);
    expect(headers?.authorization).toBe(`Bearer ${SERVER_TOKEN}`);
  });
});
