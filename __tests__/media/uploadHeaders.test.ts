import version from '../../version.json';
import { uploadMedia } from '../../src/media/http';

const SERVER_URL = 'http://host:3000/';
const SERVER_TOKEN = 'test-token-0123456789';
const MEDIA_REF = 'media:123e4567-e89b-12d3-a456-426614174000.png';

const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;

describe('uploadMedia version headers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as { fetch: typeof fetch }).fetch =
      fetchMock as jest.MockedFunction<typeof fetch>;
  });

  afterAll(() => {
    (globalThis as { fetch: typeof fetch }).fetch = originalFetch;
  });

  it('sends version headers and bearer authorization with upload requests', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ result: MEDIA_REF }),
    });

    const ref = await uploadMedia(SERVER_URL, SERVER_TOKEN, 7, {
      uri: 'file:///tmp/photo.png',
      mimeType: 'image/png',
      fileName: 'photo.png',
    });

    expect(ref).toBe(MEDIA_REF);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://host:3000/api/media/upload',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SERVER_TOKEN}`,
          'x-pennyspring-api-version': String(version.versionCode),
          'x-pennyspring-version': version.versionName,
        },
      }),
    );
  });
});
